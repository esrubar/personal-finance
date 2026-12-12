import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AmountInput } from './AmountInput';

const input = () => screen.getByRole('spinbutton');

describe('AmountInput', () => {
  it.each([
    ['12,50', 12.5, '12,50'],
    ['12.5', 12.5, '12,50'],
    ['0,05', 0.05, '0,05'],
    ['1093', 1093, '1093,00'],
  ])('al escribir "%s" el importe es %d', async (text, amount, shown) => {
    const onChange = vi.fn();
    render(<AmountInput onChange={onChange} />);

    await userEvent.type(input(), text);
    await userEvent.tab();

    expect(onChange).toHaveBeenLastCalledWith(amount);
    expect(input()).toHaveValue(shown);
  });

  it.each([
    ['1.093,50', 1093.5],
    ['1.093', 1093],
    ['1.234.567,89', 1234567.89],
    ['1.093,50 €', 1093.5],
    ['-45,30', -45.3],
  ])('al pegar "%s" el importe es %d', (text, amount) => {
    const onChange = vi.fn();
    render(<AmountInput onChange={onChange} />);

    fireEvent.change(input(), { target: { value: text } });

    expect(onChange).toHaveBeenLastCalledWith(amount);
  });

  it('muestra un importe ya guardado con coma y dos decimales', () => {
    render(<AmountInput value={1093.5} />);

    expect(input()).toHaveValue('1093,50');
  });
});
