import dayjs from 'dayjs';
import { ExpenseModel } from './expenseModel';
import { createAuditable, updateAuditable } from '../auditable/auditableService';
import { ExpenseDTO, MensualExpenseDTO, PaginatedExpense } from './expenseDTO';
import { mapToPaginatedExpense } from './expenseMapper';
import { SavingProjectModel } from '../savingProject/savingsProjectModel';
import mongoose, { PipelineStage } from 'mongoose';
import { ListRange, oneOf, parseListQuery } from '../utils/list/listQuery';
import { buildListMatch } from '../utils/list/listMatch';
import { paginatedAggregate } from '../utils/list/paginatedAggregate';
import { ListResponse } from '../utils/list/listResponse';
import { excludeProjectExpenses } from '../utils/queryHelper';
import { CategoryModel } from '../category/categoryModel';
import { IncomeModel } from '../income/incomeModel';

export const createExpense = async (data: any, userName: string) => {
  const expenseData = {
    ...data,
    realAmount: data.amount,
    auditable: createAuditable(userName),
  };
  return await ExpenseModel.create(expenseData);
};

export const createExpenses = async (body: ExpenseDTO[], userName: string) => {
  const session = await mongoose.startSession();

  try {
    let insertedExpenses;

    await session.withTransaction(async () => {
      const projectUpdates: any[] = [];

      const expenses = body.map((expense: any, index: number) => {
        if (!expense.category || !expense.category._id || expense.category._id === '') {
          throw new Error(
            `El gasto en la posición ${index} tiene un category._id vacío o inválido.`,
          );
        }

        const { _id, ...cleanExpense } = expense;
        const hasValidId = _id && _id !== '';

        const projectId = expense.savingProject?._id;

        if (projectId) {
          projectUpdates.push({
            updateOne: {
              filter: { _id: projectId },
              update: {
                $inc: { amount: -expense.amount },
              },
            },
          });
        }

        return {
          ...(hasValidId ? { _id } : {}),
          ...cleanExpense,
          projectId: projectId || null,
          realAmount: expense.amount,
          auditable: createAuditable(userName),
        };
      });

      insertedExpenses = await ExpenseModel.insertMany(expenses, { session });

      if (projectUpdates.length > 0) {
        await SavingProjectModel.bulkWrite(projectUpdates, { session });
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
 * `project=all|only|exclude`). Lanza `HttpError(400)` si la query no es válida.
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

export const getExpenseById = async (id: string, userName: string) => {
  const expense = await ExpenseModel.findById(id);
  if (expense?.auditable.createdBy !== userName)
    throw new Error('User is not allow to see the expense.');
};

export const updateExpense = async (id: string, data: any, userName: string) => {
  const expense = await ExpenseModel.findById(id);

  if (!expense) {
    throw new Error(`Expense with id ${id} not found`);
  }

  Object.assign(expense, data);

  const updateFields = updateAuditable(expense.auditable, userName);
  expense.auditable.updatedAt = updateFields.updatedAt;
  expense.auditable.updatedBy = updateFields.updatedBy;

  await expense.save();
  return expense;
};

export const deleteExpense = async (id: string, userName: string) => {
  const expense = await ExpenseModel.findByIdAndDelete(id);
  if (!expense) {
    throw Error(`Expense with id ${id} not found`);
  }
  if (expense.auditable.createdBy != userName) {
    throw new Error('You dont have permission to delete this expense');
  }
};

export async function getMensualExpenses(
  selectedMonth: number,
  selectedYear: number,
  userName: string,
): Promise<MensualExpenseDTO[]> {
  const now = new Date();

  const year = selectedYear || now.getFullYear();
  const month = selectedMonth - 1 || now.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0, 23, 59, 59, 999);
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
  const query: any = { 'auditable.createdBy': userName };

  if (description) {
    query.description = { $regex: description, $options: 'i' };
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
