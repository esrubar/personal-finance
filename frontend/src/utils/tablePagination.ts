import type { TablePaginationConfig } from 'antd';
import type { ListMeta } from '../models/listResponse.ts';

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/**
 * Props de `pagination` para una `Table` de antd con la página en la URL.
 * `page`/`limit` vienen de `useUrlFilters` (lo que pide la URL) y `meta` de la respuesta. Si la
 * lista se filtra en el navegador, basta con `{ total: filtrados.length }` y antd corta la página.
 */
export const toAntdPagination = (
  meta: (Pick<ListMeta, 'total'> & Partial<ListMeta>) | undefined,
  page: number,
  limit: number,
  setPagination: (page: number, limit: number) => void
): TablePaginationConfig => ({
  current: page,
  pageSize: limit,
  total: meta?.total ?? 0,
  showSizeChanger: true,
  pageSizeOptions: PAGE_SIZE_OPTIONS,
  onChange: setPagination,
});
