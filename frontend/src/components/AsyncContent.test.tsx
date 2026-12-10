import { render, screen } from '@testing-library/react';
import { AsyncContent } from './AsyncContent';

describe('AsyncContent', () => {
  it('muestra un esqueleto y no el contenido mientras carga', () => {
    const { container } = render(
      <AsyncContent loading error={null}>
        <span>0€</span>
      </AsyncContent>
    );

    expect(container.querySelector('.ant-skeleton')).not.toBeNull();
    expect(screen.queryByText('0€')).not.toBeInTheDocument();
  });

  it('muestra "No disponible" y no el contenido si ha fallado', () => {
    render(
      <AsyncContent loading={false} error={new Error('boom')}>
        <span>0€</span>
      </AsyncContent>
    );

    expect(screen.getByText('No disponible')).toBeInTheDocument();
    expect(screen.queryByText('0€')).not.toBeInTheDocument();
  });

  it('muestra el contenido cuando ya ha cargado', () => {
    const { container } = render(
      <AsyncContent loading={false} error={null}>
        <span>1.500€</span>
      </AsyncContent>
    );

    expect(screen.getByText('1.500€')).toBeInTheDocument();
    expect(container.querySelector('.ant-skeleton')).toBeNull();
  });
});
