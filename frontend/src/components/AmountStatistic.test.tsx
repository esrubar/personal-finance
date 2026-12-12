import { render, screen } from '@testing-library/react';
import { AmountStatistic } from './AmountStatistic';

describe('AmountStatistic', () => {
  it('muestra el importe en euros', () => {
    render(<AmountStatistic title="Total" value={1093.5} />);

    expect(screen.getByText('1.093,50 €')).toBeInTheDocument();
  });

  it('muestra un guion si el importe no está disponible', () => {
    render(<AmountStatistic title="Total" value={0} unavailable />);

    expect(screen.getByText('–')).toBeInTheDocument();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
  });
});
