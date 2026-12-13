import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { message } from 'antd';
import { TagsPage } from './TagsPage';
import { useTags } from '../hooks/useTags';
import { useDeleteTag } from '../hooks/useTagMutations';
import type { Tag } from '../models/tag';
import { answerConfirm, clickDelete } from '../test/confirmDelete';

vi.mock('../hooks/useTags');
vi.mock('../hooks/useTagMutations');
// Se prueba aparte; aquí basta con saber qué tag recibe y poder simular que se ha guardado
vi.mock('../components/forms/TagForm', () => ({
  TagForm: ({ initialData, onSuccess }: { initialData?: Tag; onSuccess: () => void }) => (
    <button onClick={onSuccess}>Guardar {initialData?.name ?? 'nuevo'}</button>
  ),
}));

const tags: Tag[] = [
  { _id: 't1', name: 'Boda Lucía', color: 'magenta', isEnabled: true },
  { _id: 't2', name: 'Lisboa', color: 'green', isEnabled: false },
  { _id: 't3', name: 'Oporto', color: 'blue', isEnabled: true },
];

const deleteTag = vi.fn();

const renderPage = (url = '/tags') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TagsPage />
    </MemoryRouter>
  );

const visibleNames = () =>
  [...document.querySelectorAll('tr.ant-table-row td:first-child')].map((td) => td.textContent);

describe('TagsPage', () => {
  beforeEach(() => {
    deleteTag.mockReset().mockResolvedValue(undefined);
    vi.mocked(useTags).mockReturnValue({ tags, loading: false, error: null });
    vi.mocked(useDeleteTag).mockReturnValue({ deleteTag, loading: false, error: null });
  });

  it.each([
    ['', ['Boda Lucía', 'Oporto', 'Lisboa']],
    ['?q=lucia', ['Boda Lucía']],
    ['?status=enabled', ['Boda Lucía', 'Oporto']],
    ['?status=disabled', ['Lisboa']],
  ])('muestra los tags según la URL "%s", con los desactivados al final', (search, expected) => {
    renderPage(`/tags${search}`);

    expect(visibleNames()).toEqual(expected);
  });

  it.each([
    ['Añadir tag', 'Guardar nuevo'],
    ['Editar Oporto', 'Guardar Oporto'],
  ])('"%s" abre el formulario y al guardar vuelve a pedir la lista', async (label, save) => {
    renderPage();

    const trigger = screen.queryByLabelText(label) ?? screen.getByText(label);
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByText(save));

    await waitFor(() => expect(useTags).toHaveBeenLastCalledWith(1));
  });

  it('muestra el error si no se pueden cargar', () => {
    vi.mocked(useTags).mockReturnValue({ tags: [], loading: false, error: new Error('Sin red') });
    renderPage();

    expect(screen.getByText('No se han podido cargar los tags')).toBeInTheDocument();
    expect(screen.getByText('Sin red')).toBeInTheDocument();
  });

  it('borra al confirmar y vuelve a pedir la lista', async () => {
    const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);
    renderPage();

    clickDelete('Oporto');
    await answerConfirm('Sí');

    await waitFor(() => expect(useTags).toHaveBeenLastCalledWith(1));
    expect(deleteTag).toHaveBeenCalledWith('t3');
    expect(success).toHaveBeenCalledWith('Tag borrado');
  });

  it('si está en uso muestra el mensaje del backend y no vuelve a pedir la lista', async () => {
    const reason = 'El tag tiene 3 gastos; desactívalo en lugar de borrarlo';
    const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    deleteTag.mockRejectedValue(new Error(reason));
    renderPage();

    clickDelete('Oporto');
    await answerConfirm('Sí');

    await waitFor(() => expect(error).toHaveBeenCalledWith(reason));
    expect(useTags).toHaveBeenLastCalledWith(0);
  });
});
