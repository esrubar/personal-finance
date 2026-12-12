import React from 'react';
import { Select, Tag } from 'antd';
import type { MinimalCategory } from '../../models/category.ts';
import { getColorForCategory } from '../../utils/getCategoryColors.ts';

interface CategoryFilterProps {
  categories: MinimalCategory[];
  /** Ids de las categorías seleccionadas. */
  value: string[];
  onChange: (value: string[]) => void;
}

/** Selector múltiple de categorías con las mismas etiquetas de color que la tabla. */
export const CategoryFilter: React.FC<CategoryFilterProps> = ({ categories, value, onChange }) => {
  const nameById = new Map(categories.map((c) => [c._id, c.name]));

  return (
    <Select
      mode="multiple"
      aria-label="Categorías"
      placeholder="Todas las categorías"
      allowClear
      maxTagCount={2}
      value={value}
      onChange={onChange}
      showSearch={{ optionFilterProp: 'label' }}
      options={categories.map((c) => ({ value: c._id, label: c.name }))}
      tagRender={({ value: id, closable, onClose }) => {
        const name = nameById.get(id as string) ?? String(id);
        return (
          <Tag
            color={getColorForCategory(name)}
            closable={closable}
            onClose={onClose}
            style={{ marginInlineEnd: 4 }}
          >
            {name}
          </Tag>
        );
      }}
      style={{ minWidth: 220, maxWidth: 360 }}
    />
  );
};
