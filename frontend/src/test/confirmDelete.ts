// Se busca por texto y etiqueta: `getByRole` es muy lento en páginas completas de antd
import { fireEvent, screen, within } from '@testing-library/react';

/** Pulsa el botón de borrar de la fila que contiene `text`; abre la confirmación. */
export const clickDelete = (text: string) => {
  const row = screen.getByText(text).closest('tr') as HTMLElement;
  fireEvent.click(within(row).getByLabelText('delete'));
};

/** Responde a la confirmación de borrado abierta. */
export const answerConfirm = async (answer: 'Yes' | 'No') =>
  fireEvent.click(await screen.findByText(answer));
