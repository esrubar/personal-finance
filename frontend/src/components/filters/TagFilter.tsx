import React from 'react';
import { Select, Tag as AntTag } from 'antd';
import type { MinimalTag } from '../../models/tag.ts';

interface TagFilterProps {
  tags: MinimalTag[];
  /** Ids de los tags seleccionados: se muestran los movimientos que tengan alguno. */
  value: string[];
  onChange: (value: string[]) => void;
}

/** Selector múltiple de tags, con su color. */
export const TagFilter: React.FC<TagFilterProps> = ({ tags, value, onChange }) => {
  const tagById = new Map<unknown, MinimalTag>(tags.map((tag) => [tag._id, tag]));

  return (
    <Select
      mode="multiple"
      aria-label="Tags"
      placeholder="Todos los tags"
      allowClear
      maxTagCount={2}
      value={value}
      onChange={onChange}
      showSearch={{ optionFilterProp: 'label' }}
      options={tags.map((tag) => ({ value: tag._id, label: tag.name }))}
      tagRender={({ value: id, label, closable, onClose }) => (
        <AntTag
          color={tagById.get(id)?.color}
          closable={closable}
          onClose={onClose}
          style={{ marginInlineEnd: 4 }}
        >
          {tagById.get(id)?.name ?? label}
        </AntTag>
      )}
      style={{ minWidth: 180, maxWidth: 360 }}
    />
  );
};
