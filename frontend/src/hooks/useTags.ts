import { useCallback } from 'react';
import * as tagDataSource from '../data/tagDataSource';
import type { Tag, TagSummary } from '../models/tag';
import { useQuery } from './useQuery';

/** Todos los tags del usuario, también los desactivados. */
export function useTags(refreshKey?: number) {
  const {
    data: tags,
    loading,
    error,
  } = useQuery<Tag[]>(tagDataSource.getTags, { initialData: [], refreshKey });
  return { tags, loading, error };
}

/** Totales y movimientos de un tag, de todas las fechas. */
export function useTagSummary(id: string) {
  const fetchSummary = useCallback(() => tagDataSource.getTagSummary(id), [id]);
  const {
    data: summary,
    loading,
    error,
  } = useQuery<TagSummary | null>(fetchSummary, { initialData: null, enabled: !!id });
  return { summary, loading, error };
}
