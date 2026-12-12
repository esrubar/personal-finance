import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { message } from 'antd';
import { SavingProjectsPage } from './SavingProjectsPage';
import { useSavingProjects } from '../hooks/useSavingProjects';
import { useDeleteSavingProject } from '../hooks/useSavingProjectMutations';
import type { SavingProject } from '../models/savingProject';
import { answerConfirm, clickDelete } from '../test/confirmDelete';

vi.mock('../hooks/useSavingProjects');
vi.mock('../hooks/useSavingProjectMutations');
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/SavingProjectForm', () => ({ default: () => null }));

const project = (
  _id: string,
  name: string,
  status: SavingProject['status'] = 'active',
  extra: Partial<SavingProject> = {}
): SavingProject => ({ _id, name, status, amount: 100, goal: 1000, ...extra }) as SavingProject;

const mockProjects = (savingProjects: SavingProject[]) =>
  vi.mocked(useSavingProjects).mockReturnValue({ savingProjects, loading: false, error: null });

const LocationProbe = () => <div data-testid="location">{useLocation().search}</div>;

const renderPage = (url = '/saving-plans') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <SavingProjectsPage />
      <LocationProbe />
    </MemoryRouter>
  );

const visibleNames = () =>
  [...document.querySelectorAll('tr.ant-table-row td:first-child')].map((td) => td.textContent);

describe('SavingProjectsPage', () => {
  beforeEach(() => {
    mockProjects([
      project('p1', 'Japón'),
      project('p2', 'Coche', 'completed'),
      project('p3', 'Reforma', 'paused'),
    ]);
    vi.mocked(useDeleteSavingProject).mockReturnValue({
      deleteSavingProject: vi.fn(),
      loading: false,
      error: null,
    });
  });

  it.each([
    ['', ['Japón', 'Reforma', 'Coche']],
    ['?q=japon', ['Japón']],
    ['?status=active', ['Japón']],
    ['?status=completed', ['Coche']],
    ['?status=paused', ['Reforma']],
    ['?status=paused&q=coche', []],
    ['?status=otro', ['Japón', 'Reforma', 'Coche']],
  ])('aplica los filtros de la URL: "%s"', (search, expected) => {
    renderPage(`/saving-plans${search}`);

    expect(visibleNames()).toEqual(expected);
  });

  describe('tipo de proyecto', () => {
    beforeEach(() => {
      mockProjects([
        project('p1', 'Japón', 'active', { kind: 'saving' }),
        project('p2', 'Fijos piso', 'active', { kind: 'provision', amount: -40, goal: undefined }),
        // Sin tipo guardado: cuenta como ahorro
        project('p3', 'Antiguo'),
      ]);
    });

    it.each([
      ['?kind=saving', ['Japón', 'Antiguo']],
      ['?kind=provision', ['Fijos piso']],
      ['?kind=otro', ['Japón', 'Fijos piso', 'Antiguo']],
    ])('filtra por tipo: "%s"', (search, expected) => {
      renderPage(`/saving-plans${search}`);

      expect(visibleNames()).toEqual(expected);
    });

    it('cambiar el tipo actualiza la tabla y la URL', () => {
      renderPage();

      fireEvent.click(screen.getByText('Fondo para gastos'));

      expect(visibleNames()).toEqual(['Fijos piso']);
      expect(screen.getByTestId('location').textContent).toBe('?kind=provision');
    });

    it('muestra el tipo, sin progreso para los fondos y con el saldo negativo en rojo', () => {
      renderPage('/saving-plans?kind=provision');

      const row = screen.getByText('Fijos piso').closest('tr')!;
      expect(row).toHaveTextContent('FONDO PARA GASTOS');
      expect(row).toHaveTextContent('Fondo para gastos: sin objetivo');
      expect(screen.getByText('-40,00 €')).toHaveStyle({ color: '#f5222d' });
    });

    it('muestra la etiqueta de ahorro en los proyectos sin tipo', () => {
      renderPage('/saving-plans?kind=saving');

      const row = screen.getByText('Antiguo').closest('tr')!;
      expect(row).toHaveTextContent('AHORRO');
    });
  });

  it('ordena por estado (activos, pausados, completados) y atenúa los que no están activos', () => {
    mockProjects([
      project('p1', 'A', 'completed'),
      project('p2', 'B', 'paused'),
      project('p3', 'C'),
      project('p4', 'D', 'paused'),
      project('p5', 'E'),
    ]);

    renderPage();

    expect(visibleNames()).toEqual(['C', 'E', 'B', 'D', 'A']);
    const opacities = [...document.querySelectorAll<HTMLElement>('tr.ant-table-row')].map(
      (row) => row.style.opacity
    );
    expect(opacities).toEqual(['', '', '0.6', '0.6', '0.6']);
  });

  it('cambiar el estado actualiza la tabla y la URL, y vuelve a la página 1', () => {
    renderPage('/saving-plans?page=2');

    fireEvent.click(screen.getByText('Pausados'));

    expect(visibleNames()).toEqual(['Reforma']);
    expect(screen.getByTestId('location').textContent).toBe('?status=paused');
  });

  it('limpiar quita los filtros', () => {
    renderPage('/saving-plans?status=completed&q=coche');

    fireEvent.click(screen.getByRole('button', { name: /limpiar filtros/i }));

    expect(visibleNames()).toHaveLength(3);
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('pagina los proyectos filtrados según la URL', () => {
    mockProjects(Array.from({ length: 12 }, (_, i) => project(`p${i}`, `Plan ${i + 1}`)));

    renderPage('/saving-plans?page=2&status=active');

    expect(visibleNames()).toEqual(['Plan 11', 'Plan 12']);
  });

  describe('borrado', () => {
    const deleteSavingProject = vi.fn();

    beforeEach(() => {
      deleteSavingProject.mockReset().mockResolvedValue(undefined);
      vi.mocked(useDeleteSavingProject).mockReturnValue({
        deleteSavingProject,
        loading: false,
        error: null,
      });
    });

    it('no borra si no se confirma', async () => {
      renderPage();

      clickDelete('Coche');
      expect(await screen.findByText('¿Borrar el proyecto?')).toBeInTheDocument();
      await answerConfirm('No');

      expect(deleteSavingProject).not.toHaveBeenCalled();
    });

    it('borra al confirmar y vuelve a pedir la lista', async () => {
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      renderPage();

      clickDelete('Coche');
      await answerConfirm('Sí');

      await waitFor(() => expect(useSavingProjects).toHaveBeenLastCalledWith(1));
      expect(deleteSavingProject).toHaveBeenCalledWith('p2');
      expect(success).toHaveBeenCalled();
    });

    it('si tiene movimientos muestra el mensaje del backend y no vuelve a pedir la lista', async () => {
      const reason =
        'El proyecto de ahorro tiene 2 aportaciones; márcalo como completado o pausado en lugar de borrarlo';
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
      deleteSavingProject.mockRejectedValue(new Error(reason));
      renderPage();

      clickDelete('Coche');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith(reason));
      expect(success).not.toHaveBeenCalled();
      expect(useSavingProjects).toHaveBeenLastCalledWith(0);
    });

    it('si el error no trae mensaje muestra uno genérico', async () => {
      const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
      deleteSavingProject.mockRejectedValue('fallo');
      renderPage();

      clickDelete('Coche');
      await answerConfirm('Sí');

      await waitFor(() => expect(error).toHaveBeenCalledWith('No se ha podido borrar el proyecto'));
    });
  });
});
