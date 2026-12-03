import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { SavingProjectsPage } from './SavingProjectsPage';
import { useSavingProjects } from '../hooks/useSavingProjects';
import { useDeleteSavingProject } from '../hooks/useSavingProjectMutations';
import type { SavingProject } from '../models/savingProject';

vi.mock('../hooks/useSavingProjects');
vi.mock('../hooks/useSavingProjectMutations');
// El formulario no se usa en estos tests y trae sus propias dependencias
vi.mock('../components/forms/SavingProjectForm', () => ({ default: () => null }));

const project = (
  _id: string,
  name: string,
  status: SavingProject['status'] = 'active'
): SavingProject => ({ _id, name, status, amount: 100, goal: 1000 }) as SavingProject;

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

    fireEvent.click(screen.getByText('Paused'));

    expect(visibleNames()).toEqual(['Reforma']);
    expect(screen.getByTestId('location').textContent).toBe('?status=paused');
  });

  it('limpiar quita los filtros', () => {
    renderPage('/saving-plans?status=completed&q=coche');

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));

    expect(visibleNames()).toHaveLength(3);
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('pagina los proyectos filtrados según la URL', () => {
    mockProjects(Array.from({ length: 12 }, (_, i) => project(`p${i}`, `Plan ${i + 1}`)));

    renderPage('/saving-plans?page=2&status=active');

    expect(visibleNames()).toEqual(['Plan 11', 'Plan 12']);
  });
});
