import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import SavingProjectForm from './SavingProjectForm';
import {
  useCreateSavingProject,
  useUpdateSavingProject,
} from '../../hooks/useSavingProjectMutations';
import type { SavingProject } from '../../models/savingProject';

vi.mock('../../hooks/useSavingProjectMutations');

const createSavingProject = vi.fn();
const updateSavingProject = vi.fn();

const legacyProject = {
  _id: 'p1',
  name: 'Antiguo',
  amount: 500,
  status: 'active',
} as SavingProject;

describe('SavingProjectForm: tipo de proyecto', () => {
  beforeEach(() => {
    vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    createSavingProject.mockReset().mockResolvedValue({});
    updateSavingProject.mockReset().mockResolvedValue({});
    vi.mocked(useCreateSavingProject).mockReturnValue({
      createSavingProject,
      loading: false,
      error: null,
    });
    vi.mocked(useUpdateSavingProject).mockReturnValue({
      updateSavingProject,
      loading: false,
      error: null,
    });
  });

  it('crea el proyecto como ahorro por defecto', async () => {
    render(<SavingProjectForm />);

    await userEvent.type(screen.getByPlaceholderText('¿Para qué es el dinero?'), 'Viaje');
    await userEvent.click(screen.getByRole('button', { name: /añadir proyecto/i }));

    await waitFor(() => expect(createSavingProject).toHaveBeenCalled());
    expect(createSavingProject.mock.calls[0][0]).toMatchObject({ name: 'Viaje', kind: 'saving' });
  });

  it('crea un fondo para gastos al elegir "Fondo para gastos"', async () => {
    render(<SavingProjectForm />);

    await userEvent.type(screen.getByPlaceholderText('¿Para qué es el dinero?'), 'Fijos piso');
    await userEvent.click(screen.getByText('Fondo para gastos'));
    await userEvent.click(screen.getByRole('button', { name: /añadir proyecto/i }));

    await waitFor(() => expect(createSavingProject).toHaveBeenCalled());
    expect(createSavingProject.mock.calls[0][0]).toMatchObject({ kind: 'provision' });
  });

  it('al editar un proyecto sin tipo guardado lo envía como ahorro', async () => {
    render(<SavingProjectForm initialData={legacyProject} />);

    await userEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => expect(updateSavingProject).toHaveBeenCalled());
    expect(updateSavingProject.mock.calls[0]).toEqual([
      'p1',
      expect.objectContaining({ name: 'Antiguo', kind: 'saving' }),
    ]);
  });
});
