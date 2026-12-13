import React, { useState } from 'react';
import { Select, Tag as AntTag } from 'antd';
import type { MinimalTag, Tag } from '../models/tag';
import { isSameTagName } from '../utils/tagName';
import { matchesText } from '../utils/textSearch';

/** Valor de la opción "Crear «...»"; no puede coincidir con un id. */
const CREATE_OPTION = '__create__';

interface TagSelectProps {
  /** Todos los tags del usuario; los desactivados solo se ven si ya están elegidos. */
  tags: Tag[];
  /** Crea un tag y lo devuelve, o `null` si no se ha podido (ver `useTagCatalog`). */
  onCreate: (name: string) => Promise<MinimalTag | null>;
  /** Tags que ya tenía el movimiento, para mostrar su nombre mientras se carga `tags`. */
  initialTags?: MinimalTag[];
  /** `Form.Item` pasa `id`, `value` y `onChange`. */
  id?: string;
  value?: string[];
  onChange?: (value: string[]) => void;
  size?: 'large' | 'middle';
  placeholder?: string;
  'aria-label'?: string;
}

/** Selector múltiple de tags que permite crear uno nuevo escribiendo su nombre. */
export const TagSelect: React.FC<TagSelectProps> = ({
  tags,
  onCreate,
  initialTags = [],
  value = [],
  onChange,
  ...selectProps
}) => {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);

  const tagById = new Map<unknown, MinimalTag>(
    [...initialTags, ...tags].map((tag) => [tag._id, tag])
  );
  const name = search.trim();
  const sameName = name ? tags.find((tag) => isSameTagName(tag.name, name)) : undefined;

  const options = tags
    .filter((tag) => (tag.isEnabled || value.includes(tag._id)) && matchesText(tag.name, search))
    .map((tag) => ({ value: tag._id, label: tag.name }));
  if (name && !sameName) options.push({ value: CREATE_OPTION, label: `Crear «${name}»` });

  const handleChange = async (next: string[]) => {
    setSearch('');
    if (!next.includes(CREATE_OPTION)) {
      onChange?.(next);
      return;
    }
    setCreating(true);
    const tag = await onCreate(name);
    setCreating(false);
    if (tag) onChange?.([...value, tag._id]);
  };

  return (
    <Select
      {...selectProps}
      mode="multiple"
      allowClear
      value={value}
      onChange={handleChange}
      // Mientras se crea no se puede cambiar la selección, que se perdería al añadir el nuevo
      disabled={creating}
      loading={creating}
      showSearch={{ searchValue: search, onSearch: setSearch, filterOption: false }}
      options={options}
      notFoundContent={
        sameName && !sameName.isEnabled
          ? `«${sameName.name}» está desactivado: actívalo en la página de Tags`
          : 'Escribe un nombre para crear un tag'
      }
      tagRender={({ value: id, closable, onClose }) => (
        <AntTag
          color={tagById.get(id)?.color}
          closable={closable}
          onClose={onClose}
          style={styles.tag}
        >
          {tagById.get(id)?.name ?? '…'}
        </AntTag>
      )}
      style={styles.select}
    />
  );
};

const styles = {
  select: {
    width: '100%',
  },
  tag: {
    marginInlineEnd: 4,
  },
};
