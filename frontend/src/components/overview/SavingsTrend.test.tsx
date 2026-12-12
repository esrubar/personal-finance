import { render, screen } from '@testing-library/react';
import { SavingsTrend } from './SavingsTrend';
import type { SavingsBalancePoint } from '../../models/overview';
import { CHANGE_COLORS } from '../../utils/overviewColors';

const point = (month: string, monthNumber: number, balance: number): SavingsBalancePoint => ({
  month,
  monthNumber,
  year: 2026,
  balance,
});

describe('SavingsTrend', () => {
  it('dibuja un punto por mes con su mes y saldo como tooltip', () => {
    const { container } = render(
      <SavingsTrend history={[point('Ene', 1, 100), point('Feb', 2, 250), point('Mar', 3, 300)]} />
    );

    expect(screen.getByRole('img', { name: 'Saldo ahorrado al final de cada mes' })).toBeVisible();
    const titles = [...container.querySelectorAll('circle title')].map((t) =>
      t.textContent?.replace(/\u00a0/g, ' ')
    );
    expect(titles).toEqual(['Ene 2026: 100,00 €', 'Feb 2026: 250,00 €', 'Mar 2026: 300,00 €']);
  });

  it('muestra en verde lo que ha crecido el ahorro desde el primer mes', () => {
    render(<SavingsTrend history={[point('Ene', 1, 100), point('Feb', 2, 1300)]} />);

    expect(screen.getByText('+1.200,00 € desde Ene 2026')).toHaveStyle({
      color: CHANGE_COLORS.good,
    });
  });

  it('muestra en rojo lo que ha bajado', () => {
    render(<SavingsTrend history={[point('Ene', 1, 500), point('Feb', 2, 200)]} />);

    expect(screen.getByText('−300,00 € desde Ene 2026')).toHaveStyle({ color: CHANGE_COLORS.bad });
  });

  it('no dibuja nada con menos de dos meses', () => {
    const { container } = render(<SavingsTrend history={[point('Ene', 1, 100)]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('no falla si el saldo no ha cambiado en todo el periodo', () => {
    const { container } = render(
      <SavingsTrend history={[point('Ene', 1, 0), point('Feb', 2, 0)]} />
    );

    expect(container.querySelectorAll('circle')).toHaveLength(2);
    expect(screen.getByText('0,00 € desde Ene 2026')).toBeInTheDocument();
  });
});
