import { HydratedDocument, Types } from 'mongoose';

/** Colores que admite un tag: los predefinidos de las etiquetas de Ant Design. */
export const TAG_COLORS = [
  'magenta',
  'red',
  'volcano',
  'orange',
  'gold',
  'lime',
  'green',
  'cyan',
  'blue',
  'geekblue',
  'purple',
] as const;

export type TagColor = (typeof TAG_COLORS)[number];

export const DEFAULT_TAG_COLOR: TagColor = 'blue';

/** Agrupa gastos e ingresos por contexto (un viaje, una boda...), aparte de su categoría. */
export interface Tag {
  name: string;
  /** `name` normalizado con `toTagNameKey`, para detectar repetidos. No sale en la API. */
  nameKey: string;
  color: TagColor;
  isEnabled: boolean;
  /** Dueño del documento. */
  userId: Types.ObjectId;
  auditable: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export type TagDocument = HydratedDocument<Tag>;

/**
 * Clave para comparar nombres: sin mayúsculas, acentos ni espacios repetidos ("Boda  Lucía" y
 * "boda lucia" son el mismo tag). La "ñ" se mantiene porque es otra letra.
 */
export const toTagNameKey = (name: string): string =>
  name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^ñ]/g, (char) => char.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/\s+/g, ' ')
    .trim();
