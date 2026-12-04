import { act, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';

// Los demás tests simulan `message.*`. Este comprueba que se pinta de verdad con la versión de
// React instalada: antd 5 no lo hacía con React 19.
describe('message de antd', () => {
  // Se espera a que desaparezca: si no, React podría seguir pintándolo al cerrar el entorno
  afterEach(async () => {
    act(() => message.destroy());
    await waitFor(() => expect(screen.queryByText('Acceso denegado')).not.toBeInTheDocument());
  });

  it('message.error se pinta en la página', async () => {
    act(() => void message.error('Acceso denegado'));

    expect(await screen.findByText('Acceso denegado')).toBeInTheDocument();
  });
});
