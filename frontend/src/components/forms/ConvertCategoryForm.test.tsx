import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { ConvertCategoryForm } from './ConvertCategoryForm';
import { useConvertCategoryToTag } from '../../hooks/useTagMutations';
import type { Category } from '../../models/category';

vi.mock('../../hooks/useTagMutations');

const convertCategory = vi.fn();
const onSuccess = vi.fn();

const wedding: Category = {
  _id: 'c1',
  name: 'Boda Marta',
  type: 'expense',
  isCalculable: true,
  isEnabled: true,
};
const categories: Category[] = [
  wedding,
  { _id: 'c2', name: 'Bodas', type: 'expense', isCalculable: true, isEnabled: true },
  { _id: 'c3', name: 'Bodas aparte', type: 'expense', isCalculable: false, isEnabled: true },
  { _id: 'c4', name: 'Nómina', type: 'income', isEnabled: true },
  { _id: 'c5', name: 'Antigua', type: 'expense', isEnabled: false },
];

const pickTarget = (name: string) => {
  const select = screen.getByLabelText('Pasar los movimientos a');
  fireEvent.change(select, { target: { value: name } });
  fireEvent.keyDown(select, { key: 'Enter', keyCode: 13 });
};
const submit = () => fireEvent.click(screen.getByText('Convertir en tag'));

describe('ConvertCategoryForm', () => {
  beforeEach(() => {
    onSuccess.mockReset();
    convertCategory.mockReset().mockResolvedValue({
      tag: { name: 'Boda Marta' },
      expenses: 3,
      incomes: 1,
      budgets: 0,
    });
    vi.mocked(useConvertCategoryToTag).mockReturnValue({
      convertCategory,
      loading: false,
      error: null,
    });
    render(
      <ConvertCategoryForm category={wedding} categories={categories} onSuccess={onSuccess} />
    );
  });

  it('propone el nombre de la categoría y la convierte', async () => {
    const success = vi.spyOn(message, 'success').mockReturnValue(undefined as never);

    pickTarget('Bodas');
    submit();

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(convertCategory).toHaveBeenCalledWith({
      categoryId: 'c1',
      targetCategoryId: 'c2',
      name: 'Boda Marta',
    });
    expect(success).toHaveBeenCalledWith('3 gastos y 1 ingreso con el tag «Boda Marta»');
  });

  it('solo ofrece otras categorías activas del mismo tipo', () => {
    fireEvent.mouseDown(screen.getByLabelText('Pasar los movimientos a'));

    const options = [...document.querySelectorAll('.ant-select-item-option')];
    expect(options.map((option) => option.textContent)).toEqual(['Bodas', 'Bodas aparte']);
  });

  it('no envía nada sin categoría de destino', async () => {
    submit();

    expect(await screen.findByText('Selecciona una categoría')).toBeInTheDocument();
    expect(convertCategory).not.toHaveBeenCalled();
  });

  it('avisa si el cambio altera los totales', async () => {
    expect(screen.queryByText(/cambiarán los totales/)).not.toBeInTheDocument();

    pickTarget('Bodas aparte');

    expect(await screen.findByText(/cambiarán los totales/)).toBeInTheDocument();
  });

  it('si falla muestra el motivo y no cierra', async () => {
    const error = vi.spyOn(message, 'error').mockReturnValue(undefined as never);
    convertCategory.mockRejectedValue(new Error('La categoría no existe'));

    pickTarget('Bodas');
    submit();

    await waitFor(() => expect(error).toHaveBeenCalledWith('La categoría no existe'));
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
