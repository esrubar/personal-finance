import { ownedBy, updateAuditable, isOwnedBy } from '../auditable/auditableService';
import { IncomeModel } from './incomeModel';
import { ExpenseModel } from '../expense/expenseModel';
import { Income, IncomeGroupedByLinkedExpense } from './income';
import mongoose, { ClientSession, Types } from 'mongoose';
import { isObjectId } from '../utils/objectIdValidator';
import { CategoryModel } from '../category/categoryModel';
import { oneOf, parseListQuery } from '../utils/list/listQuery';
import { buildListMatch } from '../utils/list/listMatch';
import { paginatedAggregate } from '../utils/list/paginatedAggregate';
import { ListResponse } from '../utils/list/listResponse';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/errors';
import { syncExpenseBalance } from '../expense/expenseBalance';
import { assertOwnCategories, assertOwnCategory } from '../category/categoryOwnership';
import { assertOwnTags } from '../tag/tagOwnership';
import { MinimalTag, tagConditions, tagFilter, tagsLookupStages } from '../tag/tagList';
import { CreateIncomeInput, CreateIncomesInput, UpdateIncomeInput } from './incomeSchema';
import { CurrentUser } from '../user/user';

/** Aplica al gasto (y a su proyecto) un ingreso recién vinculado; falla si el gasto no es válido. */
const syncLinkedExpense = async (
  expenseId: Types.ObjectId | string,
  user: CurrentUser,
  session: ClientSession,
) => {
  if (!(await syncExpenseBalance(expenseId, user, session))) {
    throw new BadRequestError('El gasto vinculado no existe');
  }
};

/** Busca un ingreso (dentro de la transacción, si la hay) y comprueba que sea del usuario. */
const findOwnIncome = async (
  id: string,
  user: CurrentUser,
  session: ClientSession | null = null,
) => {
  const income = await IncomeModel.findById(id).session(session);
  if (!income) throw new NotFoundError('El ingreso no existe');
  if (!isOwnedBy(income, user)) {
    throw new ForbiddenError('No tienes permiso para acceder a este ingreso');
  }
  return income;
};

/** Crea un ingreso y, si está vinculado a un gasto, ajusta el gasto y su proyecto de ahorro. */
export const createIncome = async (data: CreateIncomeInput, user: CurrentUser) =>
  mongoose.connection.transaction(async (session) => {
    const { category: categoryId, linkedExpenseId = null, ...fields } = data;
    const category = await assertOwnCategory(categoryId, user, session);
    await assertOwnTags(fields.tagIds ?? [], user, session);
    const [income] = await IncomeModel.create(
      [
        {
          ...fields,
          description: fields.description ?? undefined,
          category,
          linkedExpenseId,
          ...ownedBy(user),
        },
      ],
      { session },
    );

    if (income.linkedExpenseId) await syncLinkedExpense(income.linkedExpenseId, user, session);
    return income;
  });

/**
 * Crea varios ingresos (al importar) y ajusta cada gasto vinculado y el saldo de su proyecto. El
 * gasto se indica por su `_id` o, si se acaba de importar, por su `tempId`.
 */
export const createIncomes = async (data: CreateIncomesInput, user: CurrentUser) =>
  mongoose.connection.transaction(async (session) => {
    const objectIds: Types.ObjectId[] = [];
    const uuidSet = new Set<string>();

    data.forEach(({ linkedExpenseId: id }) => {
      if (!id) return;
      if (isObjectId(id)) {
        objectIds.push(new Types.ObjectId(id));
      } else {
        uuidSet.add(id);
      }
    });

    const expensesFound = await ExpenseModel.find({
      userId: user._id,
      $or: [{ tempId: { $in: Array.from(uuidSet) } }, { _id: { $in: objectIds } }],
    })
      .select('_id tempId realAmount')
      .session(session)
      .lean<ExpenseDoc[]>();

    const expenseLookup = new Map<string, string>();
    expensesFound.forEach((doc) => {
      const idStr = doc._id.toString();
      if (doc.tempId && uuidSet.has(doc.tempId)) expenseLookup.set(doc.tempId, idStr);
      expenseLookup.set(idStr, idStr);
    });

    const categories = await assertOwnCategories(
      data.map((income) => income.category),
      user,
      session,
    );

    await assertOwnTags(
      data.flatMap((income) => income.tagIds ?? []),
      user,
      session,
    );

    const incomes = data.map(({ category: _category, linkedExpenseId, ...fields }, index) => {
      // Un gasto que no es del usuario (o no existe) no está en el lookup: el ingreso queda sin
      // vincular, como al importar un ingreso cuyo gasto no se ha guardado
      const finalExpenseId = linkedExpenseId ? expenseLookup.get(linkedExpenseId) || null : null;

      return {
        ...fields,
        description: fields.description ?? undefined,
        category: categories[index],
        linkedExpenseId: finalExpenseId,
        ...ownedBy(user),
      };
    });

    const inserted = await IncomeModel.insertMany(incomes, { session });

    // Ajusta cada gasto vinculado y el saldo de su proyecto (en serie: comparten sesión)
    const linkedIds = new Set(
      incomes.map((inc) => inc.linkedExpenseId).filter((id) => id !== null),
    );
    for (const expenseId of linkedIds) {
      await syncExpenseBalance(expenseId, user, session);
    }

    return inserted;
  });

const linkedFilter = oneOf(['all', 'only', 'exclude'] as const, 'all');

const linkedConditions = {
  all: [],
  only: [{ linkedExpenseId: { $ne: null } }],
  exclude: [{ $or: [{ linkedExpenseId: { $exists: false } }, { linkedExpenseId: null }] }],
};

/** Ingreso del listado, con su categoría (`_id` y `name`) y sus tags. */
export interface IncomeListRow extends Omit<Income, 'category' | 'tagIds'> {
  tags: MinimalTag[];
  _id: Types.ObjectId;
  category: { _id: Types.ObjectId; name: string };
}

export type IncomeListSummary = {
  /** Total ingresado en el periodo, sin filtros de categoría/texto/vinculación/tag. */
  periodTotal: number;
  /** Total de los ingresos que cumplen los filtros. */
  filteredTotal: number;
};

/**
 * Listado paginado de ingresos con filtros (`page`, `limit`, `from`, `to`, `category`, `q`,
 * `linked=all|only|exclude`: vinculados o no a un gasto, `tag`). Lanza `BadRequestError` si la query no
 * es válida.
 */
export const getIncomes = async (
  rawQuery: Record<string, unknown>,
  user: CurrentUser,
): Promise<ListResponse<IncomeListRow, IncomeListSummary>> => {
  const query = parseListQuery(rawQuery, { linked: linkedFilter, tag: tagFilter });

  const [list, [period]] = await Promise.all([
    paginatedAggregate<IncomeListRow, 'filteredTotal'>(IncomeModel, {
      match: buildListMatch(query, {
        user,
        extraConditions: [...linkedConditions[query.linked], ...tagConditions(query.tag)],
      }),
      dataPipeline: [
        {
          $lookup: {
            from: CategoryModel.collection.name,
            localField: 'category',
            foreignField: '_id',
            as: 'category',
            pipeline: [{ $project: { name: 1 } }],
          },
        },
        { $unwind: '$category' },
        ...tagsLookupStages,
      ],
      sort: { transactionDate: -1 },
      summary: { filteredTotal: { $sum: '$amount' } },
      page: query.page,
      limit: query.limit,
      skip: query.skip,
    }),
    IncomeModel.aggregate<{ total: number }>([
      { $match: buildListMatch({ range: query.range, categories: [] }, { user }) },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  return {
    data: list.data,
    meta: list.meta,
    summary: { periodTotal: period?.total ?? 0, ...list.summary },
    range: query.range.label,
  };
};

export const getIncomesByLinkedExpense = async (
  expenseIds: Types.ObjectId[],
): Promise<IncomeGroupedByLinkedExpense[]> => {
  return IncomeModel.aggregate<IncomeGroupedByLinkedExpense>([
    {
      $match: {
        linkedExpenseId: { $in: expenseIds },
      },
    },
    {
      $project: {
        _id: { $toString: '$_id' },
        linkedExpenseId: { $toString: '$linkedExpenseId' },
        amount: 1,
        description: 1,
      },
    },
    {
      $group: {
        _id: '$linkedExpenseId',
        incomes: {
          $push: {
            _id: '$_id',
            description: '$description',
            amount: '$amount',
            linkedExpenseId: '$linkedExpenseId',
          },
        },
      },
    },
  ]);
};

export const getIncomesById = async (id: string, user: CurrentUser) => findOwnIncome(id, user);

/**
 * Actualiza un ingreso y ajusta el gasto vinculado y su proyecto; si cambia de gasto, los dos.
 * `linkedExpenseId`: si no se envía no cambia; `null` quita el vínculo.
 */
export const updateIncome = async (id: string, data: UpdateIncomeInput, user: CurrentUser) =>
  mongoose.connection.transaction(async (session) => {
    const income = await findOwnIncome(id, user, session);
    const oldExpenseId = income.linkedExpenseId?.toString();

    const { category, linkedExpenseId, ...fields } = data;
    await assertOwnTags(fields.tagIds ?? [], user, session);
    income.set(fields);
    if (category !== undefined) {
      income.category = await assertOwnCategory(category, user, session);
    }
    if (linkedExpenseId !== undefined) income.set('linkedExpenseId', linkedExpenseId);
    Object.assign(income.auditable, updateAuditable(income.auditable, user.name));
    await income.save({ session });

    const newExpenseId = income.linkedExpenseId?.toString();
    // El gasto anterior puede haberse borrado: en ese caso no hay nada que ajustar
    if (oldExpenseId) await syncExpenseBalance(oldExpenseId, user, session);
    if (newExpenseId && newExpenseId !== oldExpenseId) {
      await syncLinkedExpense(newExpenseId, user, session);
    }
    return income;
  });

/** Borra un ingreso; su gasto vinculado recupera el importe y el saldo del proyecto se ajusta. */
export const deleteIncome = async (id: string, user: CurrentUser) =>
  mongoose.connection.transaction(async (session) => {
    const income = await findOwnIncome(id, user, session);
    await income.deleteOne({ session });

    if (income.linkedExpenseId) {
      await syncExpenseBalance(income.linkedExpenseId, user, session);
    }
    return income;
  });

interface ExpenseDoc {
  _id: Types.ObjectId;
  tempId?: string | null;
  realAmount: number;
}
