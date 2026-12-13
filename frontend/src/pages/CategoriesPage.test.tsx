import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { CategoriesPage } from './CategoriesPage';
import { useCategories } from '../hooks/useCategories';
import { useDeleteCategory } from '../hooks/useCategoryMutations';
import type { Category } from '../models/category';
import { answerConfirm, clickDelete } from '../test/confirmDelete';

vi.mock('../hooks/useCategories');
vi.mock('../hooks/useCategoryMutations');
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/CategoryForm', () => ({ default: () => null }));

vi.mock('../components/forms/ConvertCategoryForm', () => ({
  ConvertCategoryForm: ({ category, onSuccess }: { category: Category; onSuccess: () => void }) => (
    <button onClick={onSuccess}>Convertir {category.name}</button>
  ),
}));

const categories: Category[] = [
  { _id: 'c1', name: 'Nómina', type: 'income', isCalculable: true, isEnabled: true },
  { _id: 'c2', name: 'Comida', type: 'expense', isCalculable: true, isEnabled: true },
  { _id: 'c3', name: 'Traspasos', type: 'expense', isCalculable: false, isEnabled: false },
  { _id: 'c4', name: 'Viajes', isCalculable: true, isEnabled: true },
];

const mockCategories = (list: Category[]) =>
  vi.mocked(useCategories).mockReturnValue({ categories: list, loading: false, error: null });

const LocationProbe = () => <div data-testid="location">{useLocation().search}</div>;

const renderPage = (url = '/categories') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <CategoriesPage />
      <LocationProbe />
    </MemoryRouter>
  );

const visibleNames = () =>
  [...document.querySelectorAll('tr.ant-table-row td:first-child')].map((td) => td.textContent);

describe('CategoriesPage', () => {
  beforeEach(() => {
    mockCategories(categories);
    vi.mocked(useDeleteCategory).mockReturnValue({
      deleteCategory: vi.fn(),
      loading: false,
    } as unknown as ReturnType<typeof useDeleteCategory>);
  });

  it('sin filtros muestra todas, también las que no tienen tipo', () => {
    renderPage();

    expect(visibleNames()).toEqual(['Nómina', 'Comida', 'Viajes', 'Traspasos']);
  });

  it.each([
    ['q=nomina', ['Nómina']],
    ['type=income', ['Nómina', 'Viajes']],
    ['type=expense', ['Comida', 'Viajes', 'Traspasos']],
    ['calculable=no', ['Traspasos']],
    ['status=enabled', ['Nómina', 'Comida', 'Viajes']],
    ['status=disabled', ['Traspasos']],
    ['type=expense&calculable=yes&q=com', ['Comida']],
    ['type=otro', ['Nómina', 'Comida', 'Viajes', 'Traspasos']],
  ])('aplica los filtros de la URL: %s', (search, expected) => {
    renderPage(`/categories?${search}`);

    expect(visibleNames()).toEqual(expected);
  });

  it('muestra el tipo y si entra en los cálculos en castellano', () => {
    renderPage('/categories?q=traspasos');

    const tags = [...document.querySelectorAll('tr.ant-table-row .ant-tag')];
    expect(tags.map((tag) => tag.textContent)).toEqual(['GASTO', 'NO']);
  });

  it('muestra las desactivadas al final, también al paginar', () => {
    mockCategories([
      { _id: 'd1', name: 'Antigua', type: 'expense', isEnabled: false },
      ...Array.from({ length: 10 }, (_, i) => ({
        _id: `c${i}`,
        name: `Categoría ${i}`,
        type: 'expense' as const,
        isEnabled: true,
      })),
      { _id: 'd2', name: 'Vieja', type: 'expense', isEnabled: false },
    ]);

    renderPage('/categories?page=2');

    expect(visibleNames()).toEqual(['Antigua', 'Vieja']);
  });

  it('cambiar un filtro actualiza la tabla y la URL, y vuelve a la página 1', () => {
    renderPage('/categories?page=2');

    fireEvent.click(screen.getByText('Desactivadas'));

    expect(visibleNames()).toEqual(['Traspasos']);
    expect(screen.getByTestId('location').textContent).toBe('?status=disabled');
  });

  it('limpiar quita los filtros', () => {
    renderPage('/categories?type=income&q=nom');

    fireEvent.click(screen.getByRole('button', { name: /limpiar filtros/i }));

    expect(visibleNames()).toHaveLength(4);
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('pagina las categorías filtradas según la URL', () => {
    mockCategories(
      Array.from({ length: 12 }, (_, i) => ({
        _id: `c${i}`,
        name: `Categoría ${i + 1}`,
        type: 'expense' as const,
        isEnabled: true,
      }))
    );

    renderPage('/categories?page=2&type=expense');

    expect(visibleNames()).toEqual(['Categoría 11', 'Categoría 12']);
  });

  it('convierte una categoría en tag y vuelve a pedir la lista', async () => {
    renderPage();

    fireEvent.click(screen.getByLabelText('Convertir Viajes en tag'));
    fireEvent.click(await screen.findByText('Convertir Viajes'));

    await waitFor(() => expect(useCategories).toHaveBeenLastCalledWith(1));
  });

  describe('borrado', () => {
    const deleteCategory = vi.fn();

    beforeEach(() => {
      deleteCategory.mockReset().mockResolvedValue(undefined);
      vi.mocked(useDeleteCategory).mockReturnValue({
        deleteCategory,
        loading: false,
        error: null,
      });
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      renderPage();

      clickDelete('Comida');
      await answerConfirm('Sí');

      await waitFor(() => expect(useCategories).toHaveBeenLastCalledWith(1));
      expect(deleteCategory).toHaveBeenCalledWith('c2');
      expect(success).toHaveBeenCalledWith('Categoría borrada');
    });

    it('si tiene movimientos muestra el mensaje del backend y no vuelve a pedir la lista', async () => {
      const reason = 'La categoría tiene 3 gastos; desactívala en lugar de borrarla';
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      deleteCategory.mockRejectedValue(new Error(reason));
      renderPage();

      clickDelete('Comida');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith(reason));
      expect(success).not.toHaveBeenCalled();
      expect(useCategories).toHaveBeenLastCalledWith(0);
    });

    it('si el error no trae mensaje muestra uno genérico', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteCategory.mockRejectedValue('fallo');
      renderPage();

      clickDelete('Comida');
      await answerConfirm('Sí');

      await waitFor(() =>
        expect(error).toHaveBeenCalledWith('No se ha podido borrar la categoría')
      );
    });
  });
});
