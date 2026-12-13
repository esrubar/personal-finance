import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { TagForm } from './TagForm';
import { useCreateTag, useUpdateTag } from '../../hooks/useTagMutations';

vi.mock('../../hooks/useTagMutations');

const createTag = vi.fn();
const updateTag = vi.fn();

const typeName = (name: string) =>
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: name } });
const submit = (text: string) => fireEvent.click(screen.getByText(text));

describe('TagForm', () => {
  beforeEach(() => {
    createTag.mockReset().mockResolvedValue({});
    updateTag.mockReset().mockResolvedValue({});
    vi.mocked(useCreateTag).mockReturnValue({ createTag, loading: false, error: null });
    vi.mocked(useUpdateTag).mockReturnValue({ updateTag, loading: false, error: null });
    vi.spyOn(message, 'success').mockReturnValue(undefined as never);
  });

  it('crea un tag activo y azul si solo se escribe el nombre', async () => {
    const onSuccess = vi.fn();
    render(<TagForm onSuccess={onSuccess} />);

    typeName('Oporto');
    submit('Añadir tag');

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(createTag).toHaveBeenCalledWith({ name: 'Oporto', color: 'blue', isEnabled: true });
  });

  it('no envía un nombre en blanco', async () => {
    render(<TagForm />);

    typeName('   ');
    submit('Añadir tag');

    expect(await screen.findByText('Introduce el nombre del tag')).toBeInTheDocument();
    expect(createTag).not.toHaveBeenCalled();
  });

  it('al editar parte de los datos del tag y envía solo sus campos', async () => {
    render(
      <TagForm initialData={{ _id: 't1', name: 'Oporto', color: 'green', isEnabled: true }} />
    );

    typeName('Lisboa');
    fireEvent.click(screen.getByRole('switch'));
    submit('Guardar cambios');

    await waitFor(() =>
      expect(updateTag).toHaveBeenCalledWith('t1', {
        name: 'Lisboa',
        color: 'green',
        isEnabled: false,
      })
    );
    expect(createTag).not.toHaveBeenCalled();
  });

  it('si el nombre está repetido muestra el mensaje del backend y no cierra', async () => {
    const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    const onSuccess = vi.fn();
    createTag.mockRejectedValue(new Error('Ya existe un tag con ese nombre'));
    render(<TagForm onSuccess={onSuccess} />);

    typeName('Oporto');
    submit('Añadir tag');

    await waitFor(() => expect(error).toHaveBeenCalledWith('Ya existe un tag con ese nombre'));
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
