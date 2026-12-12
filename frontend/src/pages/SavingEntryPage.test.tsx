import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SavingEntryPage } from './SavingEntryPage';
import { useSavingProjectDetails } from '../hooks/useSavingProjects.ts';
import type { SavingProjectWithEntries } from '../models/savingProject.ts';

vi.mock('../hooks/useSavingProjects.ts');

const project: SavingProjectWithEntries = {
  _id: 'p1',
  name: 'Vacaciones',
  amount: 180,
  savingEntries: [
    {
      _id: 'e1',
      projectId: 'p1',
      amount: -120,
      date: '2026-02-01T00:00:00.000Z',
      note: 'Hotel',
      category: { _id: 'c1', name: 'Viajes' },
    },
    {
      _id: 'e2',
      projectId: 'p1',
      amount: 300,
      date: '2026-01-01T00:00:00.000Z',
      note: 'Monthly Plan 12/2026',
    },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/saving-projects/p1']}>
      <Routes>
        <Route path="/saving-projects/:id" element={<SavingEntryPage />} />
      </Routes>
    </MemoryRouter>
  );

describe('SavingEntryPage', () => {
  beforeEach(() => {
    vi.mocked(useSavingProjectDetails).mockReturnValue({
      savingProject: project,
      loading: false,
      error: null,
    });
  });

  it('muestra el tag de categoría en las líneas de gasto', () => {
    renderPage();

    const expenseRow = screen.getByText('Hotel').closest('tr')!;
    expect(within(expenseRow).getByText('Viajes')).toBeInTheDocument();
  });

  it('no muestra tag de categoría en las aportaciones', () => {
    renderPage();

    const contributionRow = screen.getByText('Plan mensual 12/2026').closest('tr')!;
    expect(within(contributionRow).queryByText('Viajes')).not.toBeInTheDocument();
    expect(within(contributionRow).getByText('-')).toBeInTheDocument();
  });

  describe('tipo de proyecto', () => {
    it('en un proyecto de ahorro no muestra la etiqueta de fondo', () => {
      renderPage();

      expect(screen.queryByText('Fondo para gastos')).not.toBeInTheDocument();
      expect(screen.getByText('Total ahorrado')).toBeInTheDocument();
    });

    it('en un fondo para gastos muestra la etiqueta, el saldo del fondo y no el objetivo', () => {
      vi.mocked(useSavingProjectDetails).mockReturnValue({
        savingProject: { ...project, kind: 'provision', goal: 1000 },
        loading: false,
        error: null,
      });

      renderPage();

      expect(screen.getByText('Fondo para gastos')).toBeInTheDocument();
      expect(screen.getByText('Saldo del fondo')).toBeInTheDocument();
      expect(screen.queryByText('Objetivo')).not.toBeInTheDocument();
      expect(screen.queryByText('Progreso')).not.toBeInTheDocument();
    });
  });
});
