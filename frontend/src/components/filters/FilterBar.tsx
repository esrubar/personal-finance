import React from 'react';
import { Button, Card, Space } from 'antd';
import { ClearOutlined } from '@ant-design/icons';

interface FilterBarProps {
  children: React.ReactNode;
  onClear: () => void;
  /** Si es false, el botón de limpiar se deshabilita. */
  hasActiveFilters: boolean;
}

/** Contenedor de la barra de filtros de una tabla. Las piezas de filtro van como hijos. */
export const FilterBar: React.FC<FilterBarProps> = ({ children, onClear, hasActiveFilters }) => (
  <Card variant="borderless" style={styles.card} styles={{ body: styles.body }}>
    <Space wrap size={[12, 12]} style={styles.filters}>
      {children}
    </Space>
    <Button icon={<ClearOutlined />} onClick={onClear} disabled={!hasActiveFilters}>
      Limpiar filtros
    </Button>
  </Card>
);

const styles = {
  card: {
    marginBottom: '16px',
    borderRadius: '8px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
  },
  body: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    flexWrap: 'wrap' as const,
    padding: '12px 16px',
  },
  filters: {
    flex: 1,
  },
};
