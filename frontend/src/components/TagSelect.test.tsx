import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TagSelect } from './TagSelect';
import type { Tag } from '../models/tag';

const tags: Tag[] = [
  { _id: 't1', name: 'Boda Lucía', color: 'magenta', isEnabled: true },
  { _id: 't2', name: 'Lisboa', color: 'green', isEnabled: false },
  { _id: 't3', name: 'Oporto', color: 'blue', isEnabled: true },
];

const onCreate = vi.fn();
const onChange = vi.fn();

const Wrapper = ({ initial }: { initial: string[] }) => {
  const [value, setValue] = useState(initial);
  return (
    <TagSelect
      aria-label="Tags"
      tags={tags}
      onCreate={onCreate}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
};

const renderSelect = (initial: string[] = []) => {
  render(<Wrapper initial={initial} />);
  return screen.getByRole('combobox');
};
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const pressEnter = (input: HTMLElement) => fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
const options = () =>
  [...document.querySelectorAll('.ant-select-item-option')].map((option) => option.textContent);

describe('TagSelect', () => {
  beforeEach(() => {
    onChange.mockReset();
    onCreate.mockReset();
  });

  it('ofrece los activos, y los desactivados solo si ya están elegidos', () => {
    fireEvent.mouseDown(renderSelect());
    expect(options()).toEqual(['Boda Lucía', 'Oporto']);
  });

  it('mantiene un desactivado que ya estaba elegido', () => {
    fireEvent.mouseDown(renderSelect(['t2']));
    expect(options()).toEqual(['Boda Lucía', 'Lisboa', 'Oporto']);
  });

  it('busca sin acentos y no ofrece crear un tag que ya existe', () => {
    const input = renderSelect();
    type(input, 'boda lucia');
    expect(options()).toEqual(['Boda Lucía']);

    pressEnter(input);
    expect(onChange).toHaveBeenCalledWith(['t1']);
  });

  it('crea el tag escrito y lo añade a los elegidos', async () => {
    onCreate.mockResolvedValue({ _id: 't9', name: 'Roma', color: 'blue' });
    const input = renderSelect(['t3']);

    type(input, ' Roma ');
    expect(options()).toEqual(['Crear «Roma»']);
    pressEnter(input);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(['t3', 't9']));
    expect(onCreate).toHaveBeenCalledWith('Roma');
  });

  it('si no se puede crear deja la selección como estaba', async () => {
    onCreate.mockResolvedValue(null);
    const input = renderSelect(['t3']);

    type(input, 'Roma');
    pressEnter(input);

    await waitFor(() => expect(input).toBeEnabled());
    expect(onCreate).toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('si el nombre es el de un tag desactivado lo explica en vez de ofrecer crearlo', () => {
    type(renderSelect(), 'lisboa');

    expect(options()).toEqual([]);
    expect(screen.getByText(/«Lisboa» está desactivado/)).toBeInTheDocument();
  });

  it('muestra los tags que ya tenía el movimiento mientras se carga la lista', () => {
    render(
      <TagSelect
        tags={[]}
        onCreate={onCreate}
        value={['t3']}
        initialTags={[{ _id: 't3', name: 'Oporto', color: 'blue' }]}
      />
    );

    expect(screen.getByText('Oporto')).toBeInTheDocument();
  });
});
