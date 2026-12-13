import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TagSummaryPage } from './TagSummaryPage';
import { useTagSummary } from '../hooks/useTags';
import type { TagSummary } from '../models/tag';

vi.mock('../hooks/useTags');

const travel = { _id: 'c1', name: 'Viajes' };
const summary: TagSummary = {
  tag: { _id: 't1', name: 'Oporto', color: 'blue', isEnabled: true },
  totals: { expenses: 150, incomes: 10, fromProjects: 60 },
  byCategory: [{ category: travel, expenses: 150, incomes: 10 }],
  movements: [
    {
      _id: 'm1',
      type: 'expense',
      amount: 150,
      description: 'Hotel',
      transactionDate: '2026-01-02T00:00:00.000Z',
      category: travel,
      savingProject: { _id: 'p1', name: 'Vacaciones' },
      isDiscounted: false,
    },
    {
      _id: 'm2',
      type: 'income',
      amount: 25,
      description: 'Bizum',
      transactionDate: '2026-01-01T00:00:00.000Z',
      category: null,
      savingProject: null,
      isDiscounted: true,
    },
  ],
};

const renderPage = (result: Partial<ReturnType<typeof useTagSummary>>) => {
  vi.mocked(useTagSummary).mockReturnValue({
    summary: null,
    loading: false,
    error: null,
    ...result,
  });
  render(
    <MemoryRouter initialEntries={['/tags/t1']}>
      <Routes>
        <Route path="/tags/:id" element={<TagSummaryPage />} />
      </Routes>
    </MemoryRouter>
  );
};

describe('TagSummaryPage', () => {
  it('muestra los totales y los movimientos del tag de la URL', () => {
    renderPage({ summary });

    expect(useTagSummary).toHaveBeenCalledWith('t1');
    expect(screen.getByRole('heading', { name: 'Oporto' })).toBeInTheDocument();
    expect(screen.getByText(/60,00.*de proyectos de ahorro/)).toBeInTheDocument();
    expect(screen.getByText('Hotel').closest('tr')).toHaveTextContent('-150,00');
    expect(screen.getByText('Pagado con «Vacaciones»')).toBeInTheDocument();
    const refund = screen.getByText('Bizum').closest('tr');
    expect(refund).toHaveTextContent('Ya descontado de su gasto');
    expect(refund).toHaveTextContent('Sin categoría');
  });

  it('si el tag no se puede cargar muestra el motivo', () => {
    renderPage({ error: new Error('El tag no existe') });

    expect(screen.getByText('El tag no existe')).toBeInTheDocument();
    expect(screen.queryByText('Movimientos')).not.toBeInTheDocument();
  });
});
