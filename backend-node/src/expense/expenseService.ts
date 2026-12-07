import dayjs from 'dayjs';
import { ExpenseModel } from './expenseModel';
import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { ExpenseDTO, MensualExpenseDTO, PaginatedExpense } from './expenseDTO';
import { mapToPaginatedExpense } from './expenseMapper';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import mongoose, { ClientSession, PipelineStage, Types } from 'mongoose';
import { ListRange, MAX_SEARCH_LENGTH, oneOf, parseListQuery } from '../utils/list/listQuery';
import { buildListMatch, escapeRegex } from '../utils/list/listMatch';
import { paginatedAggregate } from '../utils/list/paginatedAggregate';
import { ListResponse } from '../utils/list/listResponse';
import { getMonthRange } from '../utils/dateUtils';
import { excludeProjectExpenses } from '../utils/queryHelper';
import { CategoryModel } from '../category/categoryModel';
import { IncomeModel } from '../income/incomeModel';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/errors';
import { adjustProjectBalance } from '../savingProject/projectBalance';
import { calculateRealAmount } from './expenseBalance';
import { Expense } from './expense';
import {
  assertOwnCategories,
  assertOwnCategory,
  readCategoryId,
} from '../category/categoryOwnership';

type ExpenseInput = Partial<Pick<Expense, 'amount' | 'transactionDate' | 'description'>>;

/**
 * Campos simples de un gasto que puede enviar el cliente (lista blanca). El resto (`_id`,
 * `realAmount`, `auditable`...) los pone el servidor; la categoría y el proyecto se leen y validan
 * aparte (`readCategoryId`, `readProjectId`).
 */
const pickExpenseFields = (data: any): ExpenseInput => {
  const fields: ExpenseInput = {};
  if (data.amount !== undefined) fields.amount = data.amount;
  if (data.transactionDate !== undefined) fields.transactionDate = data.transactionDate;
  if (data.description !== undefined) fields.description = data.description;
  return fields;
};

/**
 * Proyecto de ahorro que llega en el cuerpo de la petición (`projectId` o `savingProject._id`):
 * `undefined` si no se menciona (no cambia) y `null` si se quita.
 */
const readProjectId = (data: any): string | null | undefined => {
  if (data.projectId !== undefined) return data.projectId || null;
  if (data.savingProject !== undefined) return data.savingProject?._id || null;
  return undefined;
};

/** Resta un gasto del saldo del proyecto al que se asigna; falla si el proyecto no es válido. */
const chargeProject = async (
  projectId: Types.ObjectId | string,
  realAmount: number,
  userName: string,
  session: ClientSession,
) => {
  if (!(await adjustProjectBalance(projectId, -realAmount, userName, session))) {
    throw new BadRequestError('El proyecto de ahorro no existe');
  }
};

/** Crea un gasto y, si va a un proyecto de ahorro, lo resta de su saldo. */
export const createExpense = async (data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const category = await assertOwnCategory(readCategoryId(data), userName, session);
    const projectId = readProjectId(data) ?? null;
    const [expense] = await ExpenseModel.create(
      [
        {
          ...pickExpenseFields(data),
          category,
          projectId,
          realAmount: data.amount,
          auditable: createAuditable(userName),
        },
      ],
      { session },
    );

    if (projectId) await chargeProject(projectId, expense.realAmount, userName, session);
    return expense;
  });

/**
 * Crea varios gastos y resta de su saldo los que van a un proyecto de ahorro. Si algún proyecto no
 * existe o es de otro usuario no se guarda ninguno.
 */
export const createExpenses = async (body: ExpenseDTO[], userName: string) => {
  const session = await mongoose.startSession();

  try {
    let insertedExpenses;

    await session.withTransaction(async () => {
      body.forEach((expense: any, index: number) => {
        if (!expense.category || !expense.category._id || expense.category._id === '') {
          throw new BadRequestError(
            `El gasto en la posición ${index} tiene un category._id vacío o inválido.`,
          );
        }
      });
      const categories = await assertOwnCategories(body.map(readCategoryId), userName, session);

      const expenses = body.map((expense: any, index: number) => {
        // `tempId` solo al importar: permite vincular después los ingresos a este gasto
        return {
          ...pickExpenseFields(expense),
          category: categories[index],
          tempId: expense.tempId,
          projectId: expense.savingProject?._id || null,
          realAmount: expense.amount,
          auditable: createAuditable(userName),
        };
      });

      const inserted = await ExpenseModel.insertMany(expenses, { session });
      insertedExpenses = inserted;

      // En serie: comparten sesión
      for (const { projectId, realAmount } of inserted) {
        if (projectId) await chargeProject(projectId, realAmount, userName, session);
      }
    });

    return insertedExpenses;
  } catch (error) {
    console.error('Error al crear los gastos masivos:', error);
    throw error;
  } finally {
    await session.endSession();
  }
};

const projectFilter = oneOf(['all', 'only', 'exclude'] as const, 'all');

/** Gastos pagados con un proyecto de ahorro (`projectId` informado). */
const withProject = { projectId: { $ne: null } };

/** `$lookup` de los ingresos vinculados y `realAmount` = importe - ingresos vinculados. */
const incomesLookupStages: PipelineStage[] = [
  {
    $lookup: {
      from: IncomeModel.collection.name,
      localField: '_id',
      foreignField: 'linkedExpenseId',
      as: 'incomes',
      pipeline: [{ $project: { amount: 1, description: 1, linkedExpenseId: 1 } }],
    },
  },
  { $addFields: { realAmount: { $subtract: ['$amount', { $sum: '$incomes.amount' }] } } },
];

/** Nombres de categoría y proyecto, solo para la página que se devuelve. */
const displayLookupStages: PipelineStage.FacetPipelineStage[] = [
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
  {
    $lookup: {
      from: SavingProjectModel.collection.name,
      localField: 'projectId',
      foreignField: '_id',
      as: 'projectId',
      pipeline: [{ $project: { name: 1, amount: 1 } }],
    },
  },
  { $unwind: { path: '$projectId', preserveNullAndEmptyArrays: true } },
];

export type ExpenseListSummary = {
  /** Gasto real del periodo, sin filtros de categoría/texto/proyecto y sin gastos de proyecto. */
  periodTotal: number;
  /** Gasto real que cumple los filtros, sin gastos de proyecto. */
  filteredTotal: number;
  /** Gasto real de los gastos de proyecto que cumplen los filtros. */
  projectTotal: number;
};

/**
 * Listado paginado de gastos con filtros (`page`, `limit`, `from`, `to`, `category`, `q`,
 * `project=all|only|exclude`). Lanza `BadRequestError` si la query no es válida.
 */
export const getFilteredExpenses = async (
  rawQuery: Record<string, unknown>,
  userName: string,
): Promise<ListResponse<PaginatedExpense, ExpenseListSummary>> => {
  const query = parseListQuery(rawQuery, { project: projectFilter });

  const projectConditions = {
    all: [],
    only: [withProject],
    exclude: [excludeProjectExpenses()],
  }[query.project];

  const isProjectExpense = { $ifNull: ['$projectId', false] };

  const [list, periodTotal] = await Promise.all([
    paginatedAggregate<any, 'filteredTotal' | 'projectTotal'>(ExpenseModel, {
      match: buildListMatch(query, { userName, extraConditions: projectConditions }),
      prePipeline: incomesLookupStages,
      dataPipeline: displayLookupStages,
      sort: { transactionDate: -1 },
      summary: {
        filteredTotal: { $sum: { $cond: [isProjectExpense, 0, '$realAmount'] } },
        projectTotal: { $sum: { $cond: [isProjectExpense, '$realAmount', 0] } },
      },
      page: query.page,
      limit: query.limit,
      skip: query.skip,
    }),
    getPeriodTotal(query.range, userName),
  ]);

  return {
    data: list.data.map(mapToPaginatedExpense),
    meta: list.meta,
    summary: { periodTotal, ...list.summary },
    range: query.range.label,
  };
};

/** Gasto real de todo el periodo (sin filtros salvo fechas), excluyendo gastos de proyecto. */
const getPeriodTotal = async (range: ListRange, userName: string): Promise<number> => {
  const [result] = await ExpenseModel.aggregate<{ total: number }>([
    {
      $match: buildListMatch(
        { range, categories: [] },
        { userName, extraConditions: [excludeProjectExpenses()] },
      ),
    },
    ...incomesLookupStages,
    { $group: { _id: null, total: { $sum: '$realAmount' } } },
  ]);
  return result?.total ?? 0;
};

/** Busca un gasto (dentro de la transacción, si la hay) y comprueba que sea del usuario. */
const findOwnExpense = async (
  id: string,
  userName: string,
  session: ClientSession | null = null,
) => {
  const expense = await ExpenseModel.findById(id).session(session);
  if (!expense) throw new NotFoundError('El gasto no existe');
  if (expense.auditable.createdBy !== userName) {
    throw new ForbiddenError('No tienes permiso para acceder a este gasto');
  }
  return expense;
};

export const getExpenseById = async (id: string, userName: string) => findOwnExpense(id, userName);

/**
 * Actualiza un gasto. `realAmount` se recalcula aquí (importe menos ingresos vinculados) y el
 * saldo del proyecto se corrige: se devuelve lo que restaba el gasto y se resta el valor nuevo.
 */
export const updateExpense = async (id: string, data: any, userName: string) =>
  mongoose.connection.transaction(async (session) => {
    const expense = await findOwnExpense(id, userName, session);
    const oldProjectId = expense.projectId;
    const oldRealAmount = expense.realAmount;

    // Solo los campos permitidos: los calculados y de control no se aceptan del cliente
    expense.set(pickExpenseFields(data));
    const category = readCategoryId(data);
    if (category !== undefined) {
      expense.category = await assertOwnCategory(category, userName, session);
    }

    const newProjectId = readProjectId(data);
    if (newProjectId !== undefined) expense.set('projectId', newProjectId);

    expense.realAmount = await calculateRealAmount(expense, session);

    Object.assign(expense.auditable, updateAuditable(expense.auditable, userName));
    await expense.save({ session });

    const sameProject = oldProjectId?.toString() === expense.projectId?.toString();
    if (sameProject) {
      const delta = oldRealAmount - expense.realAmount;
      // Si el proyecto ya se borró no hay saldo que ajustar, pero el gasto se puede editar
      if (oldProjectId && delta !== 0) {
        await adjustProjectBalance(oldProjectId, delta, userName, session);
      }
    } else {
      if (oldProjectId) await adjustProjectBalance(oldProjectId, oldRealAmount, userName, session);
      if (expense.projectId) {
        await chargeProject(expense.projectId, expense.realAmount, userName, session);
      }
    }
    return expense;
  });

/** Borra un gasto y devuelve a su proyecto de ahorro lo que restaba. */
export const deleteExpense = async (id: string, userName: string) => {
  await mongoose.connection.transaction(async (session) => {
    const expense = await findOwnExpense(id, userName, session);
    await expense.deleteOne({ session });

    if (expense.projectId) {
      await adjustProjectBalance(expense.projectId, expense.realAmount, userName, session);
    }
  });
};

export async function getMensualExpenses(
  selectedMonth: number,
  selectedYear: number,
  userName: string,
): Promise<MensualExpenseDTO[]> {
  const { firstDay, lastDay } = getMonthRange(selectedYear, selectedMonth);
  return ExpenseModel.aggregate([
    // 1. Filtra los gastos creados por "system" y en el rango de fechas indicado
    {
      $match: {
        'auditable.createdBy': userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
      },
    },
    // 2. Hace un "join" con la colección 'categories' para obtener los datos de la categoría
    {
      $lookup: {
        from: CategoryModel.collection.name,
        localField: 'category',
        foreignField: '_id',
        as: 'category',
      },
    },
    // 3. Convierte el array 'category' en un objeto para facilitar el acceso a sus campos
    {
      $unwind: '$category',
    },
    // 4. Agrupa por categoría y suma los montos
    {
      $group: {
        _id: '$category._id',
        categoryName: { $first: '$category.name' },
        totalAmount: { $sum: '$realAmount' },
      },
    },
    // 5. Da formato al resultado final
    {
      $project: {
        _id: 0,
        categoryId: '$_id',
        categoryName: 1,
        totalAmount: 1,
      },
    },
    // 6. Ordena por categoryName ascendente
    {
      $sort: { categoryName: 1 },
    },
  ]);
}

export const getTotalAmountForMonth = async (year: number, month: number) => {
  const currentYear = dayjs().year();
  const currentMonth = dayjs().month() + 1;

  const usedYear = year ?? currentYear;
  const usedMonth = month ?? currentMonth;

  const startDate = dayjs(`${usedYear}-${usedMonth}-01`).startOf('month').toDate();
  const endDate = dayjs(startDate).endOf('month').toDate();

  const dateFilter = { $gte: startDate, $lte: endDate };

  const fullQuery: Record<string, any> = {
    transactionDate: dateFilter,
  };

  const totalAmountResult = await ExpenseModel.aggregate([
    { $match: fullQuery },
    { $group: { _id: null, totalAmount: { $sum: '$realAmount' } } },
  ]);

  return +(totalAmountResult[0]?.totalAmount ?? 0).toFixed(2);
};

export const getExpensesByDescription = async (description: string, userName: string) => {
  const text = description.trim();
  if (text.length > MAX_SEARCH_LENGTH) {
    throw new BadRequestError(`La búsqueda no puede superar ${MAX_SEARCH_LENGTH} caracteres`);
  }

  const query: Record<string, unknown> = { 'auditable.createdBy': userName };

  // El texto se busca de forma literal: sin escapar, el usuario podría mandar una regex costosa.
  if (text) {
    query.description = { $regex: escapeRegex(text), $options: 'i' };
  }

  return ExpenseModel.find(query).populate('category', 'name').sort({ transactionDate: -1 }).lean();
};

export const getExpensesByCategory = async (categoryId: string, userName: string) => {
  return ExpenseModel.find({
    'auditable.createdBy': userName,
    category: categoryId,
  })
    .populate('category', 'name')
    .sort({ transactionDate: -1 })
    .lean();
};
