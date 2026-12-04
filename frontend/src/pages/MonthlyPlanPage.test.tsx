import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import dayjs from 'dayjs';
import { MonthlyPlanPage } from './MonthlyPlanPage';
import { useEnabledCategories } from '../hooks/useCategories';
import { useSavingProjects } from '../hooks/useSavingProjects';
import { useCreateCategoryBudget } from '../hooks/useCategoryBudgetMutations';
import { useCreateSavingEntry } from '../hooks/useSavingEntriesMutation.ts';
import { usePreviousPlanning } from '../hooks/useMonthlyPlan.ts';

vi.mock('../hooks/useCategories');
vi.mock('../hooks/useSavingProjects');
vi.mock('../hooks/useCategoryBudgetMutations');
vi.mock('../hooks/useSavingEntriesMutation.ts');
vi.mock('../hooks/useMonthlyPlan.ts');

const idle = { loading: false, error: null };

/**
 * Copia el plan del mes anterior y lo guarda, aceptando la confirmación. Busca por texto porque
 * `getByRole` tarda varios segundos en esta página.
 */
const savePlan = async () => {
  render(<MonthlyPlanPage />);
  fireEvent.click(screen.getByText('Copy Last Month'));
  fireEvent.click(screen.getByText('Finalize Planning'));
  fireEvent.click(await screen.findByText('OK'));
};

describe('MonthlyPlanPage', () => {
  const createCategoryBudget = vi.fn();
  const createSavingEntry = vi.fn();
  const success = vi.spyOn(message, 'success');
  const error = vi.spyOn(message, 'error');

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    success.mockReset().mockReturnValue(undefined as never);
    error.mockReset().mockReturnValue(undefined as never);
    createCategoryBudget.mockReset().mockResolvedValue([]);
    createSavingEntry.mockReset().mockResolvedValue({});

    vi.mocked(useEnabledCategories).mockReturnValue({
      categories: [{ _id: 'c1', name: 'Comida', type: 'expense', isEnabled: true }],
      ...idle,
    } as unknown as ReturnType<typeof useEnabledCategories>);
    vi.mocked(useSavingProjects).mockReturnValue({
      savingProjects: [{ _id: 'p1', name: 'Japón' }],
      ...idle,
    } as unknown as ReturnType<typeof useSavingProjects>);
    vi.mocked(useCreateCategoryBudget).mockReturnValue({ createCategoryBudget, ...idle });
    vi.mocked(useCreateSavingEntry).mockReturnValue({ createSavingEntry, ...idle });
    vi.mocked(usePreviousPlanning).mockReturnValue({
      previousPlanning: [
        { categoryId: 'c1', amount: 300 },
        { projectId: 'p1', amount: 100 },
      ],
      ...idle,
    });
  });

  it('guarda los presupuestos y las aportaciones del plan', async () => {
    await savePlan();

    await waitFor(() => expect(success).toHaveBeenCalled());
    expect(createCategoryBudget).toHaveBeenCalledWith({
      categoryId: 'c1',
      budgetAmount: 300,
      month: dayjs().month() + 1,
      year: dayjs().year(),
    });
    expect(createSavingEntry).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 'p1', amount: 100 })
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('si falla muestra el mensaje del error', async () => {
    createSavingEntry.mockRejectedValue(new Error('El proyecto de ahorro no existe'));

    await savePlan();

    await waitFor(() => expect(error).toHaveBeenCalledWith('El proyecto de ahorro no existe'));
    expect(success).not.toHaveBeenCalled();
  });
});
