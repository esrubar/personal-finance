import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SavingEntryPage } from './SavingEntryPage';
import { useSavingProjectDetails } from '../hooks/useSavingProjects.ts';
import type { SavingProjectWithEntries } from '../models/savingProject.ts';

vi.mock('../hooks/useSavingProjects.ts');

const minimalProject = { _id: 'p1', name: 'Vacaciones', amount: 180 };

const project: SavingProjectWithEntries = {
  ...minimalProject,
  savingEntries: [
    {
      _id: 'e1',
      projectId: minimalProject,
      amount: -120,
      date: new Date('2026-02-01'),
      note: 'Hotel',
      category: { _id: 'c1', name: 'Viajes' },
    },
    {
      _id: 'e2',
      projectId: minimalProject,
      amount: 300,
      date: new Date('2026-01-01'),
      note: 'Aportación',
    },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/saving-projects/p1']}>
      <Routes>
        <Route path="/saving-projects/:id" element={<SavingEntryPage />} />
      </Routes>
    </MemoryRouter>,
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

    const contributionRow = screen.getByText('Aportación').closest('tr')!;
    expect(within(contributionRow).queryByText('Viajes')).not.toBeInTheDocument();
    expect(within(contributionRow).getByText('-')).toBeInTheDocument();
  });
});
