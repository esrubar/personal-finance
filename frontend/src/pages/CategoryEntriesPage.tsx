import React, { useMemo } from 'react';
import { Table, Typography, Button, Card, Row, Col } from 'antd';
import { ArrowLeftOutlined, WalletOutlined } from '@ant-design/icons';
import { Column } from '@ant-design/plots';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { useIsMobile } from '../hooks/useIsMobile';
import type { Expense } from '../models/expense';
import { useExpensesByCategory } from '../hooks/useExpenses';
import { AmountStatistic } from '../components/AmountStatistic';
import { formatAmount, roundTo2 } from '../utils/numberUtils';
import { formatApiDay, fromApiDay } from '../utils/calendarDay.ts';

const { Title, Text } = Typography;

export const CategoryEntriesPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const { expenses = [], loading } = useExpensesByCategory(id!);

  const totalAmount = expenses?.reduce((acc, exp) => acc + (exp.realAmount || 0), 0);

  const monthlyChartData = useMemo(() => {
    if (!expenses || expenses.length === 0) return [];

    const grouped = expenses.reduce(
      (acc, exp) => {
        if (!exp.transactionDate) return acc;
        const monthKey = fromApiDay(exp.transactionDate).format('YYYY-MM');
        acc[monthKey] = (acc[monthKey] || 0) + (exp.realAmount || 0);
        return acc;
      },
      {} as Record<string, number>
    );

    return Object.entries(grouped)
      .map(([month, total]) => ({
        month: dayjs(month, 'YYYY-MM').format('MMM YYYY'),
        value: roundTo2(total),
        type: 'Gasto',
        rawDate: month,
      }))
      .filter((item) => item.value > 0)
      .sort((a, b) => (a.rawDate > b.rawDate ? 1 : -1));
  }, [expenses]);

  const chartConfig = {
    data: monthlyChartData,
    xField: 'month',
    yField: 'value',
    color: '#ff4d4f',
    columnStyle: {
      radius: [4, 4, 0, 0],
    },
    // Sin esto, el tooltip muestra el nombre del campo ("value")
    tooltip: {
      items: [
        (d: { type: string; value: number }) => ({
          name: d.type,
          value: formatAmount(d.value),
        }),
      ],
    },
    emptyText: 'Sin datos para el gráfico',
  };

  const columns = [
    {
      title: 'Fecha',
      dataIndex: 'transactionDate',
      key: 'transactionDate',
      width: isMobile ? 104 : 150,
      render: (date: string) => formatApiDay(date),
      sorter: (a: Expense, b: Expense) =>
        dayjs(a.transactionDate).unix() - dayjs(b.transactionDate).unix(),
    },
    {
      title: 'Descripción',
      dataIndex: 'description',
      key: 'description',
      render: (text: string) => (
        <Text style={styles.descriptionText}>
          {text || <Text type="secondary">Sin descripción</Text>}
        </Text>
      ),
    },
    {
      title: 'Importe',
      dataIndex: 'realAmount',
      key: 'realAmount',
      align: 'right' as const,
      width: isMobile ? 112 : 150,
      render: (amount: number) => (
        <Text strong style={styles.amountValue}>
          -{formatAmount(amount)}
        </Text>
      ),
      sorter: (a: Expense, b: Expense) => (a.realAmount ?? 0) - (b.realAmount ?? 0),
    },
  ];

  return (
    <div style={styles.pageContainer}>
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        onClick={() => navigate(-1)}
        style={styles.backButton}
      >
        Volver a categorías
      </Button>

      {/* Cabecera y Resumen */}
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Title level={2} style={styles.title}>
            Historial de gastos
          </Title>
          <Text type="secondary">Todos los gastos de esta categoría</Text>
        </Col>
        <Col>
          <Card variant="borderless" style={styles.summaryCard}>
            <AmountStatistic
              title="Total gastado"
              value={totalAmount}
              prefix={<WalletOutlined style={{ color: '#ff4d4f' }} />}
              styles={{ content: styles.totalValue }}
            />
          </Card>
        </Col>
      </Row>

      {/* Gráfico de Evolución Mensual */}
      <Card title="Evolución mensual de los gastos" variant="borderless" style={styles.chartCard}>
        {/*
          Renderizado condicional crítico:
          No intentamos montar el componente <Column /> hasta que loading sea false 
          y existan datos en monthlyChartData.
        */}
        {!loading && monthlyChartData.length > 0 ? (
          <Column {...chartConfig} height={300} />
        ) : (
          <div
            style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text type="secondary">
              {loading ? 'Cargando gráfico...' : 'Esta categoría no tiene gastos'}
            </Text>
          </div>
        )}
      </Card>

      {/* Tabla de transacciones */}
      <Card variant="borderless" style={styles.tableCard}>
        <Table
          dataSource={expenses}
          columns={columns}
          // En el móvil sigue siendo una tabla, para poder ordenar: solo tiene tres columnas
          size={isMobile ? 'small' : undefined}
          rowKey="_id"
          loading={loading}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: 'Esta categoría no tiene gastos' }}
        />
      </Card>
    </div>
  );
};

const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  backButton: {
    paddingLeft: 0,
    marginBottom: 16,
    color: '#8c8c8c',
  },
  headerRow: {
    marginBottom: 24,
  },
  title: {
    margin: 0,
  },
  summaryCard: {
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
    borderRadius: '8px',
    minWidth: '200px',
  },
  totalValue: {
    color: '#ff4d4f',
    fontWeight: 700,
  },
  chartCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
    marginBottom: 24,
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
  },
  descriptionText: {
    color: '#1f1f1f',
  },
  amountValue: {
    color: '#ff4d4f',
  },
};
