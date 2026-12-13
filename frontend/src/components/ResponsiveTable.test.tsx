import { fireEvent, render, screen } from '@testing-library/react';
import type { ColumnType } from 'antd/es/table';
import { ResponsiveTable, type MobileLayout } from './ResponsiveTable';
import { mockMobileViewport } from '../test/mobileViewport';

interface Row {
  _id: string;
  name: string;
  amount: number;
  project?: { name: string };
}

const rows: Row[] = [
  { _id: '1', name: 'Hotel', amount: 80, project: { name: 'Viaje' } },
  { _id: '2', name: 'Cena', amount: 25 },
];

const onDelete = vi.fn();

const columns: ColumnType<Row>[] = [
  { title: 'Nombre', dataIndex: 'name', key: 'name' },
  // Sin `key`: se identifica por su `dataIndex`
  { title: 'Importe', dataIndex: 'amount', render: (amount: number) => `${amount} €` },
  {
    title: 'Proyecto',
    dataIndex: ['project', 'name'],
    key: 'project',
    render: (name?: string) => name ?? 'sin proyecto',
  },
  {
    title: 'Acciones',
    key: 'actions',
    render: (_, row) => <button onClick={() => onDelete(row._id)}>Borrar {row.name}</button>,
  },
];

const layout: MobileLayout<Row> = {
  title: 'name',
  value: 'amount',
  meta: [{ key: 'project', withLabel: true, when: (row) => !!row.project }],
  actions: 'actions',
};

const renderTable = (props: Partial<React.ComponentProps<typeof ResponsiveTable<Row>>> = {}) =>
  render(
    <ResponsiveTable<Row>
      rowKey="_id"
      dataSource={rows}
      columns={columns}
      mobile={layout}
      {...props}
    />
  );

describe('ResponsiveTable', () => {
  it('en escritorio es una tabla con todas sus columnas', () => {
    renderTable();

    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Nombre',
      'Importe',
      'Proyecto',
      'Acciones',
    ]);
    expect(screen.getByText('sin proyecto')).toBeInTheDocument();
  });

  describe('en el móvil', () => {
    let restore: () => void;
    beforeEach(() => {
      onDelete.mockReset();
      restore = mockMobileViewport();
    });
    afterEach(() => restore());

    it('muestra cada fila como una ficha, sin cabecera y con las celdas de la tabla', () => {
      renderTable();

      expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
      expect(screen.getByText('Hotel')).toBeInTheDocument();
      expect(screen.getByText('80 €')).toBeInTheDocument();
      expect(screen.getByText('Proyecto:')).toBeInTheDocument();
      expect(screen.getByText('Viaje')).toBeInTheDocument();
    });

    it('no muestra los datos cuya condición no se cumple', () => {
      renderTable();
      expect(screen.queryByText('sin proyecto')).not.toBeInTheDocument();
    });

    it('mantiene las acciones de cada fila', () => {
      renderTable();
      fireEvent.click(screen.getByRole('button', { name: 'Borrar Cena' }));
      expect(onDelete).toHaveBeenCalledWith('2');
    });

    it('mantiene el clic en la fila', () => {
      const onClick = vi.fn();
      renderTable({ onRow: (row) => ({ onClick: () => onClick(row._id) }) });
      fireEvent.click(screen.getByText('Hotel'));
      expect(onClick).toHaveBeenCalledWith('1');
    });

    it('mantiene la selección, con la casilla para marcar todas', () => {
      const onChange = vi.fn();
      renderTable({
        mobile: { ...layout, selectionTitle: 'Marcar todos' },
        rowSelection: { selectedRowKeys: [], onChange: (keys) => onChange(keys) },
      });

      expect(screen.getByText('Marcar todos')).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole('checkbox')[0]);
      expect(onChange).toHaveBeenCalledWith(['1', '2']);
    });

    it('mantiene la paginación', () => {
      renderTable({ pagination: { pageSize: 1 } });
      expect(screen.queryByText('Cena')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
      expect(screen.getByText('Cena')).toBeInTheDocument();
    });

    it('muestra los campos con su título y el detalle al final', () => {
      renderTable({
        mobile: {
          title: 'name',
          fields: [{ key: 'amount' }, { key: 'project', hideLabel: true }],
          details: (row) => <p>Detalle de {row.name}</p>,
        },
      });

      expect(screen.getAllByText('Importe')).toHaveLength(2);
      expect(screen.queryByText('Proyecto')).not.toBeInTheDocument();
      expect(screen.getByText('Detalle de Hotel')).toBeInTheDocument();
    });
  });
});
