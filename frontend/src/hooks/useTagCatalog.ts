import { useMemo, useState } from 'react';
import { message } from 'antd';
import type { Tag } from '../models/tag';
import { getErrorMessage } from '../utils/toError';
import { useCreateTag } from './useTagMutations';
import { useTags } from './useTags';

/**
 * Tags para uno o varios `TagSelect` de una pantalla, con la opción de crear uno al vuelo.
 * `addTag` devuelve `null` si no se ha podido crear (ya ha mostrado el motivo).
 */
export function useTagCatalog() {
  const { tags: loaded } = useTags();
  const { createTag } = useCreateTag();
  const [created, setCreated] = useState<Tag[]>([]);

  const tags = useMemo(() => {
    const loadedIds = new Set(loaded.map((tag) => tag._id));
    return [...loaded, ...created.filter((tag) => !loadedIds.has(tag._id))];
  }, [loaded, created]);

  const addTag = async (name: string): Promise<Tag | null> => {
    try {
      const tag = await createTag({ name });
      setCreated((prev) => [...prev, tag]);
      return tag;
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido crear el tag'));
      return null;
    }
  };

  return { tags, addTag };
}
