import { toAntdPagination } from './tablePagination';

describe('toAntdPagination', () => {
  it('usa page y limit de la URL y el total de la respuesta', () => {
    const setPagination = vi.fn();

    const config = toAntdPagination(
      { page: 2, limit: 20, total: 45, totalPages: 3 },
      2,
      20,
      setPagination
    );

    expect(config).toMatchObject({ current: 2, pageSize: 20, total: 45, showSizeChanger: true });
    config.onChange?.(3, 20);
    expect(setPagination).toHaveBeenCalledWith(3, 20);
  });

  it('sin respuesta todavía, total 0', () => {
    expect(toAntdPagination(undefined, 1, 10, vi.fn()).total).toBe(0);
  });
});
