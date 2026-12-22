import { ownedBy, updateAuditable, isOwnedBy } from '../auditable/auditableService';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors/errors';
import { isDuplicateKeyError } from '../errors/mongoErrors';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { describeCounts } from '../utils/countSummary';
import { TagDocument, toTagNameKey } from './tag';
import { TagModel } from './tagModel';
import { CreateTagInput, UpdateTagInput } from './tagSchema';
import { CurrentUser } from '../user/user';

/** Traduce el error del índice único (usuario, nombre) a un 409 en español. */
const toTagConflict = (err: unknown): unknown =>
  isDuplicateKeyError(err) ? new ConflictError('Ya existe un tag con ese nombre') : err;

/**
 * Crea un tag con los campos ya validados por `createTagSchema`. Si el usuario ya tiene uno con el
 * mismo nombre (sin distinguir mayúsculas ni acentos), lanza `ConflictError` (409).
 */
export const createTag = async (data: CreateTagInput, user: CurrentUser): Promise<TagDocument> => {
  try {
    return await TagModel.create({
      ...data,
      nameKey: toTagNameKey(data.name),
      ...ownedBy(user),
    });
  } catch (err) {
    throw toTagConflict(err);
  }
};

/** Todos los tags del usuario por orden alfabético, también los desactivados. */
export const getTags = async (user: CurrentUser): Promise<TagDocument[]> =>
  TagModel.find({ userId: user._id }).sort({ nameKey: 1 });

/** Busca un tag y comprueba que sea del usuario. */
const findOwnTag = async (id: string, user: CurrentUser): Promise<TagDocument> => {
  const tag = await TagModel.findById(id);
  if (!tag) throw new NotFoundError('El tag no existe');
  if (!isOwnedBy(tag, user)) {
    throw new ForbiddenError('No tienes permiso para acceder a este tag');
  }
  return tag;
};

export const getTagById = async (id: string, user: CurrentUser): Promise<TagDocument> =>
  findOwnTag(id, user);

/**
 * Actualiza un tag propio con los campos ya validados por `updateTagSchema`, que descarta los de
 * control (`_id`, `auditable`...). Lanza `ConflictError` (409) si el nombre nuevo ya está en uso.
 */
export const updateTag = async (
  id: string,
  data: UpdateTagInput,
  user: CurrentUser,
): Promise<TagDocument> => {
  const tag = await findOwnTag(id, user);

  tag.set(data);
  tag.nameKey = toTagNameKey(tag.name);
  Object.assign(tag.auditable, updateAuditable(tag.auditable, user.name));

  try {
    await tag.save();
  } catch (err) {
    throw toTagConflict(err);
  }
  return tag;
};

/**
 * Borra un tag propio. Si algún gasto o ingreso del usuario lo tiene, no lo borra y responde 409:
 * se perdería la agrupación. En su lugar hay que desactivarlo.
 */
export const deleteTag = async (id: string, user: CurrentUser): Promise<void> => {
  const tag = await findOwnTag(id, user);

  const filter = { userId: user._id, tagIds: tag._id };
  const [expenses, incomes] = await Promise.all([
    ExpenseModel.countDocuments(filter),
    IncomeModel.countDocuments(filter),
  ]);
  const usage = describeCounts([
    { count: expenses, singular: 'gasto', plural: 'gastos' },
    { count: incomes, singular: 'ingreso', plural: 'ingresos' },
  ]);
  if (usage) {
    throw new ConflictError(`El tag tiene ${usage}; desactívalo en lugar de borrarlo`);
  }

  await tag.deleteOne();
};
