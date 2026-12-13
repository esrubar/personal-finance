import type { TagColor } from '../models/tag';

/** Nombre en castellano de cada color de tag, en el orden en que se ofrecen. */
export const tagColorLabels: Record<TagColor, string> = {
  blue: 'Azul',
  geekblue: 'Azul oscuro',
  cyan: 'Turquesa',
  green: 'Verde',
  lime: 'Lima',
  gold: 'Dorado',
  orange: 'Naranja',
  volcano: 'Teja',
  red: 'Rojo',
  magenta: 'Magenta',
  purple: 'Morado',
};

export const DEFAULT_TAG_COLOR: TagColor = 'blue';
