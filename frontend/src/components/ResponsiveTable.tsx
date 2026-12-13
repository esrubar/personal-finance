import React from 'react';
import { Table, Typography, type TableProps } from 'antd';
import type { ColumnType } from 'antd/es/table';
import { useIsMobile } from '../hooks/useIsMobile';

const { Text } = Typography;

/** Columna que se muestra en la ficha, por su `key` (o su `dataIndex`, si no tiene). */
interface MobileField<T> {
  key: string;
  /** Si devuelve `false`, la ficha no la muestra (p. ej. una columna que saldría con un guion). */
  when?: (record: T) => boolean;
}

interface MobileMeta<T> extends MobileField<T> {
  /** Con `true` lleva delante el título de la columna, si el dato solo no se entiende ("SÍ"). */
  withLabel?: boolean;
}

/** Cómo se reparten las columnas de la tabla en la ficha de cada fila. */
export interface MobileLayout<T> {
  /** Arriba a la izquierda: lo que identifica la fila. */
  title: string;
  /** Arriba a la derecha: normalmente, el importe. */
  value?: string;
  /** Datos secundarios, seguidos en una línea bajo el título. */
  meta?: (string | MobileMeta<T>)[];
  /** Datos que necesitan espacio (barras, campos editables), cada uno con su título. */
  fields?: (MobileField<T> & {
    /** Con `true` ocupa media ficha. */
    half?: boolean;
    /** Con `true` no se muestra el título de la columna. */
    hideLabel?: boolean;
  })[];
  /** Botones, abajo a la derecha. */
  actions?: string;
  /** Detalle al final de la ficha. Sustituye a la fila desplegable (`expandable`) de la tabla. */
  details?: (record: T) => React.ReactNode;
  /** Título junto a la casilla de marcar todas las filas. Solo con `rowSelection`. */
  selectionTitle?: string;
}

interface ResponsiveTableProps<T> extends Omit<TableProps<T>, 'columns'> {
  columns: ColumnType<T>[];
  mobile: MobileLayout<T>;
}

const columnKey = <T,>({ key, dataIndex }: ColumnType<T>) => String(key ?? dataIndex);

const valueAt = (record: unknown, dataIndex: unknown): unknown => {
  if (dataIndex === undefined) return undefined;
  const path: unknown[] = Array.isArray(dataIndex) ? dataIndex : [dataIndex];
  return path.reduce<unknown>(
    (value, name) => (value as Record<string, unknown> | null | undefined)?.[String(name)],
    record
  );
};

const toMeta = <T,>(field: string | MobileMeta<T>): MobileMeta<T> =>
  typeof field === 'string' ? { key: field } : field;

interface MobileCardProps<T> {
  record: T;
  index: number;
  columns: ColumnType<T>[];
  layout: MobileLayout<T>;
}

const MobileCard = <T,>({ record, index, columns, layout }: MobileCardProps<T>) => {
  const columnOf = (key: string) => columns.find((column) => columnKey(column) === key);
  const cell = (key: string): React.ReactNode => {
    const column = columnOf(key);
    if (!column) return null;
    const value = valueAt(record, column.dataIndex);
    return (column.render ? column.render(value, record, index) : value) as React.ReactNode;
  };
  const isVisible = ({ when }: MobileField<T>) => !when || when(record);

  const meta = (layout.meta ?? []).map(toMeta).filter(isVisible);
  const fields = (layout.fields ?? []).filter(isVisible);

  return (
    <div style={styles.card}>
      <div style={styles.line}>
        <div style={styles.main}>{cell(layout.title)}</div>
        {layout.value && <div style={styles.value}>{cell(layout.value)}</div>}
      </div>

      {fields.length > 0 && (
        <div style={styles.fields}>
          {fields.map(({ key, half, hideLabel }) => (
            <div key={key} style={half ? styles.halfField : styles.field}>
              {!hideLabel && (
                <Text type="secondary" style={styles.label}>
                  {columnOf(key)?.title as React.ReactNode}
                </Text>
              )}
              {cell(key)}
            </div>
          ))}
        </div>
      )}

      {(meta.length > 0 || layout.actions) && (
        <div style={styles.line}>
          <div style={styles.meta}>
            {meta.map(({ key, withLabel }) => (
              <span key={key}>
                {withLabel && (
                  <Text type="secondary">{columnOf(key)?.title as React.ReactNode}: </Text>
                )}
                {cell(key)}
              </span>
            ))}
          </div>
          {layout.actions && <div className="mobile-card-actions">{cell(layout.actions)}</div>}
        </div>
      )}

      {layout.details?.(record)}
    </div>
  );
};

/**
 * `Table` de antd que en el móvil muestra cada fila como una ficha, con las mismas celdas que la
 * tabla repartidas según `mobile`. Sigue siendo una `Table`, así que la paginación, la selección,
 * la carga y los clics en las filas funcionan igual. Sin cabecera no se puede ordenar: las tablas
 * con columnas ordenables tienen que seguir usando `Table`.
 */
export const ResponsiveTable = <T extends object>({
  columns,
  mobile,
  ...props
}: ResponsiveTableProps<T>) => {
  const isMobile = useIsMobile();
  if (!isMobile) return <Table<T> {...props} columns={columns} />;

  return (
    <Table<T>
      {...props}
      className="mobile-cards"
      scroll={undefined}
      expandable={undefined}
      showHeader={!!props.rowSelection}
      pagination={props.pagination && { ...props.pagination, size: 'small' }}
      columns={[
        {
          key: 'mobile-card',
          title: mobile.selectionTitle,
          render: (_, record, index) => (
            <MobileCard record={record} index={index} columns={columns} layout={mobile} />
          ),
        },
      ]}
    />
  );
};

const styles = {
  card: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
  },
  line: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '12px',
  },
  main: {
    flex: 1,
    minWidth: 0,
    overflowWrap: 'anywhere' as const,
  },
  value: {
    flexShrink: 0,
    textAlign: 'right' as const,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexWrap: 'wrap' as const,
    alignItems: 'center',
    gap: '4px 8px',
    // Alineado con los botones, que son más altos
    minHeight: '32px',
  },
  fields: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '12px',
  },
  field: {
    flex: '1 1 100%',
    minWidth: 0,
  },
  halfField: {
    flex: '1 1 calc(50% - 12px)',
    minWidth: 0,
  },
  label: {
    display: 'block',
    fontSize: '12px',
  },
};
