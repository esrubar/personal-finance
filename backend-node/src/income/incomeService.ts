import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { IncomeModel } from './incomeModel';
import { IncomeDTO } from './incomeDTO';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeGroupedByLinkedExpense } from './income';
import mongoose, { ClientSession, Types } from 'mongoose';
import { isObjectId } from '../utils/objectIdValidator';
import { CategoryModel } from '../category/categoryModel';
import { oneOf, parseListQuery } from '../utils/list/listQuery';
import { buildListMatch } from '../utils/list/listMatch';
import { paginatedAggregate } from '../utils/list/paginatedAggregate';
import { ListResponse } from '../utils/list/listResponse';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/errors';
import { syncExpenseBalance } from '../expense/expenseBalance';
import { Income } from './income';
import {
  assertOwnCategories,
  assertOwnCategory,
  readCategoryId,
} from '../category/categoryOwnership';

type IncomeInput = Partial<Pick<Income, 'amount' | 'transactionDate' | 'description'>>;

/**
 * Campos simples de un ingreso que puede enviar el cliente (lista blanca). El resto (`_id`,
 * `auditable`...) los pone el servidor; la categoría y el gasto vinculado se leen y validan aparte.
 */
const pickIncomeFields = (data: any): IncomeInput => {
  const fields: IncomeInput = {};
  if (data.amount !== undefined) fields.amount = data.amount;
  if (data.transactionDate !== undefined) fields.transactionDate = data.transactionDate;
  if (data.description !== undefined) fields.description = data.description;
  return fields;
};

/**
 * Gasto vinculado que llega en el cuerpo de la petición: `undefined` si no se menciona (no cambia) y
 * `null` si se quita. Falla si no es un id válido; que sea del usuario lo comprueba
 * `syncLinkedExpense`.
 */
const readLinkedExpenseId = (data: any): string | null | undefined => {
  const { linkedExpenseId } = data;
  if (linkedExpenseId === undefined) return undefined;
  if (!linkedExpenseId) return null;
  if (linkedExpenseId instanceof Types.ObjectId) return linkedExpenseId.toString();
  if (typeof linkedExpenseId !== 'string' || !isObjectId(linkedExpenseId)) {
    throw new BadRequestError('El gasto vinculado no existe');
  }
  return linkedExpenseId;
};

/** Aplica al gasto (y a su proyecto) un ingreso recién vinculado; falla si el gasto no es válido. */
const syncLinkedExpense = async (
  expenseId: Types.ObjectId | string,
  userName: string,
  session: ClientSession,
) => {
  if (!(await syncExpenseBalance(expenseId, userName, session))) {
    throw new BadRequestError('El gasto vinculado no existe');
  }
};

/** Busca un ingreso (dentro de la transacción, si la hay) y comprueba que sea del usuario. */
const findOwnIncome = async (
  id: string,
  userName: string,
  session: ClientSession | null = null,
) => {
  const income = await IncomeModel.findById(id).session(session);
  if (!income) throw new NotFoundError('El ingreso no existe');
  if (income.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a este ingreso');
  }
  return income;
};

/** Crea un ingreso y, si está vinculado a un gasto, ajusta el gasto y su proyecto de ahorro. */
export const createIncome = async (data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const category = await assertOwnCategory(readCategoryId(data), userName, session);
    const [income] = await IncomeModel.create(
      [
        {
          ...pickIncomeFields(data),
          category,
          linkedExpenseId: readLinkedExpenseId(data) ?? null,
          auditable: createAuditable(userName),
        },
      ],
      { session },
    );

    if (income.linkedExpenseId) await syncLinkedExpense(income.linkedExpenseId, userName, session);
    return income;
  });

export const createIncomes = async (data: IncomeDTO[], userName: string) => {
  // 1. Iniciar la sesión
  const session = await mongoose.startSession();

  try {
    let insertedIncomes;

    // 2. Ejecutar todo dentro de la transacción
    await session.withTransaction(async () => {
      const objectIds: Types.ObjectId[] = [];
      const uuidSet = new Set<string>();

      // --- Tu lógica actual de procesamiento de IDs ---
      data.forEach((item: any) => {
        const id = item.linkedExpenseId;
        if (typeof id !== 'string' || !id) return;
        if (isObjectId(id)) {
          objectIds.push(new Types.ObjectId(id));
        } else {
          uuidSet.add(id);
        }
      });

      const expensesFound = await ExpenseModel.find({
        'auditable.createdBy': userName,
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

      // --- Mapeo de ingresos ---
      data.forEach((income: any, index: number) => {
        if (!income.category || !income.category._id || income.category._id === '') {
          throw new BadRequestError(
            `El ingreso en la posición ${index} tiene un category._id vacío.`,
          );
        }
      });
      const categories = await assertOwnCategories(data.map(readCategoryId), userName, session);

      const incomes = data.map((income: any, index: number) => {
        // Un gasto que no es del usuario (o no existe) no está en el lookup: el ingreso queda sin
        // vincular, como al importar un ingreso cuyo gasto no se ha guardado
        const linkedId = income.linkedExpenseId;
        const finalExpenseId =
          typeof linkedId === 'string' ? expenseLookup.get(linkedId) || null : null;

        return {
          ...pickIncomeFields(income),
          category: categories[index],
          linkedExpenseId: finalExpenseId,
          auditable: createAuditable(userName),
        };
      });

      // 3. Insertar ingresos dentro de la sesión
      insertedIncomes = await IncomeModel.insertMany(incomes, { session });

      // 4. Ajustar cada gasto vinculado y el saldo de su proyecto (en serie: comparten sesión)
      const linkedIds = new Set(
        incomes.map((inc) => inc.linkedExpenseId).filter((id) => id !== null),
      );
      for (const expenseId of linkedIds) {
        await syncExpenseBalance(expenseId, userName, session);
      }
    });

    // Si llegamos aquí, withTransaction ya hizo el commit automáticamente
    return insertedIncomes;
  } catch (error) {
    // Si hay error, withTransaction hace el abort automáticamente
    console.error('Error en la transacción de ingresos:', error);
    throw error;
  } finally {
    // 5. Siempre cerrar la sesión
    await session.endSession();
  }
};

const linkedFilter = oneOf(['all', 'only', 'exclude'] as const, 'all');

const linkedConditions = {
  all: [],
  only: [{ linkedExpenseId: { $ne: null } }],
  exclude: [{ $or: [{ linkedExpenseId: { $exists: false } }, { linkedExpenseId: null }] }],
};

export type IncomeListSummary = {
  /** Total ingresado en el periodo, sin filtros de categoría/texto/vinculación. */
  periodTotal: number;
  /** Total de los ingresos que cumplen los filtros. */
  filteredTotal: number;
};

/**
 * Listado paginado de ingresos con filtros (`page`, `limit`, `from`, `to`, `category`, `q`,
 * `linked=all|only|exclude`: vinculados o no a un gasto). Lanza `BadRequestError` si la query no
 * es válida.
 */
export const getIncomes = async (
  rawQuery: Record<string, unknown>,
  userName: string,
): Promise<ListResponse<unknown, IncomeListSummary>> => {
  const query = parseListQuery(rawQuery, { linked: linkedFilter });

  const [list, [period]] = await Promise.all([
    paginatedAggregate<unknown, 'filteredTotal'>(IncomeModel, {
      match: buildListMatch(query, {
        userName,
        extraConditions: linkedConditions[query.linked],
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
      ],
      sort: { transactionDate: -1 },
      summary: { filteredTotal: { $sum: '$amount' } },
      page: query.page,
      limit: query.limit,
      skip: query.skip,
    }),
    IncomeModel.aggregate<{ total: number }>([
      { $match: buildListMatch({ range: query.range, categories: [] }, { userName }) },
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

export const getIncomesById = async (id: string, userName: string) => findOwnIncome(id, userName);

/**
 * Actualiza un ingreso y ajusta el gasto vinculado y su proyecto; si cambia de gasto, los dos.
 * `linkedExpenseId`: si no se envía no cambia; `null` quita el vínculo.
 */
export const updateIncome = async (id: string, data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const income = await findOwnIncome(id, userName, session);
    const oldExpenseId = income.linkedExpenseId?.toString();

    // Solo los campos permitidos: los de control no se aceptan del cliente
    income.set(pickIncomeFields(data));
    const category = readCategoryId(data);
    if (category !== undefined) {
      income.category = await assertOwnCategory(category, userName, session);
    }
    const linkedExpenseId = readLinkedExpenseId(data);
    if (linkedExpenseId !== undefined) income.set('linkedExpenseId', linkedExpenseId);
    Object.assign(income.auditable, updateAuditable(income.auditable, userName));
    await income.save({ session });

    const newExpenseId = income.linkedExpenseId?.toString();
    // El gasto anterior puede haberse borrado: en ese caso no hay nada que ajustar
    if (oldExpenseId) await syncExpenseBalance(oldExpenseId, userName, session);
    if (newExpenseId && newExpenseId !== oldExpenseId) {
      await syncLinkedExpense(newExpenseId, userName, session);
    }
    return income;
  });

/** Borra un ingreso; su gasto vinculado recupera el importe y el saldo del proyecto se ajusta. */
export const deleteIncome = async (id: string, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const income = await findOwnIncome(id, userName, session);
    await income.deleteOne({ session });

    if (income.linkedExpenseId) {
      await syncExpenseBalance(income.linkedExpenseId, userName, session);
    }
    return income;
  });

interface ExpenseDoc {
  _id: Types.ObjectId;
  tempId?: string | null;
  realAmount: number;
}

export const reconcileUserFinances = async (userName: string) => {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      // 1. Agrupar y sumar los ingresos vinculados de este usuario
      const incomeTotals = await IncomeModel.aggregate([
        {
          $match: {
            'auditable.createdBy': userName,
            linkedExpenseId: { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: '$linkedExpenseId',
            totalIncome: { $sum: '$amount' },
          },
        },
      ]).session(session);

      // Pasamos los totales a un Map para buscarlos en O(1)
      const incomeMap = new Map<string, number>();
      incomeTotals.forEach((item) => {
        incomeMap.set(item._id.toString(), item.totalIncome);
      });

      // 2. Traer todos los gastos del usuario
      const expenses = await ExpenseModel.find({ 'auditable.createdBy': userName })
        .select('_id amount realAmount')
        .session(session)
        .lean();

      // 3. Construir las operaciones de actualización masiva
      const bulkOps = expenses.map((expense) => {
        const totalIncome = incomeMap.get(expense._id.toString()) || 0;
        const calculatedRealAmount = expense.amount - totalIncome;

        return {
          updateOne: {
            filter: { _id: expense._id },
            update: {
              $set: {
                realAmount: calculatedRealAmount,
                'auditable.updatedAt': new Date(),
                'auditable.updatedBy': userName,
              },
            },
          },
        };
      });

      // 4. Ejecutar la actualización en bloque si existen gastos
      if (bulkOps.length > 0) {
        await ExpenseModel.bulkWrite(bulkOps, { session });
      }

      result = {
        processedExpenses: expenses.length,
        linkedIncomesFound: incomeTotals.length,
      };
    });

    return result;
  } catch (error) {
    console.error(`Error en la reconciliación de ${userName}:`, error);
    throw error;
  } finally {
    await session.endSession();
  }
};
