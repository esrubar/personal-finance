import { PipelineStage, Types } from 'mongoose';
import { idList } from '../utils/list/listQuery';
import { TagColor } from './tag';
import { TagModel } from './tagModel';

/** Tag tal como se devuelve dentro de un movimiento. */
export interface MinimalTag {
  _id: Types.ObjectId;
  name: string;
  color: TagColor;
}

/** Filtro `?tag=` de los listados: uno o varios ids (`?tag=a&tag=b`). */
export const tagFilter = idList('El tag');

/** Movimientos que tienen alguno de los tags; sin tags no filtra. */
export const tagConditions = (tagIds: Types.ObjectId[]): Record<string, unknown>[] =>
  tagIds.length > 0 ? [{ tagIds: { $in: tagIds } }] : [];

/**
 * Cambia `tagIds` por `tags` (`MinimalTag[]`, por orden alfabético). Los movimientos anteriores a
 * los tags no tienen `tagIds` y quedan con la lista vacía.
 */
export const tagsLookupStages: PipelineStage.FacetPipelineStage[] = [
  {
    $lookup: {
      from: TagModel.collection.name,
      localField: 'tagIds',
      foreignField: '_id',
      as: 'tags',
      pipeline: [{ $sort: { nameKey: 1 } }, { $project: { name: 1, color: 1 } }],
    },
  },
  { $project: { tagIds: 0 } },
];
