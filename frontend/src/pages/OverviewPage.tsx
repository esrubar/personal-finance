import React, { useState } from 'react';
import { Row, Col, Card, Typography, Space, DatePicker, Alert } from 'antd';
import { CalendarOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useMensualStats } from '../hooks/useOverview.ts';
import { useSavingProjects } from '../hooks/useSavingProjects.ts';
import { AsyncContent } from '../components/AsyncContent';
import { OverviewStatCards } from '../components/overview/OverviewStatCards';
import { CategoryBudgetChart } from '../components/overview/CategoryBudgetChart';
import { SavingsSummary } from '../components/overview/SavingsSummary';
import type { MonthTotals } from '../models/overview';
import { preloadComponent } from '../utils/preloadComponent';

const { Title, Text } = Typography;

// Sin cifras del mes anterior (p. ej. un backend que aún no las envía) no se muestra variación
const NO_PREVIOUS_STATS: MonthTotals = { income: 0, expenses: 0, savings: 0, provisions: 0 };

// Alto del gráfico de evolución: ocupa todo el ancho de la página
const EVOLUTION_CHART_HEIGHT = 340;

// La librería de gráficos pesa mucho más que la página: se descarga aparte, a la vez que se piden
// los datos, para que las cifras no la esperen
const useMonthlyEvolutionChart = preloadComponent(() =>
  import('../components/charts/MonthlyEvolutionChart').then((m) => m.MonthlyEvolutionChart)
);

export const OverviewPage: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<Dayjs>(dayjs());

  const month = selectedDate.month() + 1;
  const year = selectedDate.year();

  const {
    overviewData,
    loading: overviewLoading,
    error: overviewError,
  } = useMensualStats(month, year);
  const {
    savingProjects = [],
    loading: savingProjectsLoading,
    error: savingProjectsError,
  } = useSavingProjects();
  const { Component: MonthlyEvolutionChart, loading: chartLoading } = useMonthlyEvolutionChart();

  return (
    <div style={styles.pageContainer}>
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Resumen financiero
            </Title>
            <Text type="secondary">Datos de {selectedDate.format('MMMM [de] YYYY')}</Text>
          </Space>
        </Col>
        <Col>
          <Card size="small" variant="borderless" style={styles.headerCard}>
            <Space>
              <CalendarOutlined style={styles.calendarIcon} />
              <Text strong>Periodo:</Text>
              <DatePicker
                picker="month"
                value={selectedDate}
                onChange={(date) => date && setSelectedDate(date)}
                allowClear={false}
                format="MMMM YYYY"
                placeholder="Selecciona un mes"
              />
            </Space>
          </Card>
        </Col>
      </Row>

      {overviewError && (
        <Alert
          type="error"
          showIcon
          style={styles.alert}
          title="No se pudo cargar el resumen del mes."
        />
      )}
      {savingProjectsError && (
        <Alert
          type="error"
          showIcon
          style={styles.alert}
          title="No se pudieron cargar los proyectos de ahorro."
        />
      )}

      <OverviewStatCards
        stats={overviewData.stats}
        previousStats={overviewData.previousStats ?? NO_PREVIOUS_STATS}
        previousLabel={selectedDate.subtract(1, 'month').format('MMMM')}
        spentFromSavingsDetail={overviewData.spentFromSavingsDetail ?? []}
        loading={overviewLoading}
        error={overviewError}
      />

      <Card title="Evolución mensual" variant="borderless" style={styles.sectionRow}>
        <AsyncContent
          // Si han fallado los datos no hace falta esperar al gráfico para decirlo
          loading={overviewLoading || (chartLoading && !overviewError)}
          error={overviewError}
          rows={8}
        >
          {MonthlyEvolutionChart ? (
            <MonthlyEvolutionChart
              evolution={overviewData.evolution ?? []}
              year={year}
              selectedMonth={month}
              onSelectMonth={(m) => setSelectedDate(selectedDate.month(m - 1))}
              height={EVOLUTION_CHART_HEIGHT}
            />
          ) : (
            <Alert
              type="error"
              showIcon
              title="No se pudo cargar el gráfico. Recarga la página para intentarlo de nuevo."
            />
          )}
        </AsyncContent>
      </Card>

      <Row gutter={[16, 16]} style={styles.sectionRow}>
        <Col xs={24} lg={14}>
          <CategoryBudgetChart
            expenses={overviewData.stats.expenses}
            budget={overviewData.stats.budget}
            comparison={overviewData.monthlyComparison.comparison ?? []}
            loading={overviewLoading}
            error={overviewError}
          />
        </Col>
        <Col xs={24} lg={10}>
          <SavingsSummary
            savingProjects={savingProjects}
            savingsHistory={
              overviewLoading || overviewError ? [] : (overviewData.savingsHistory ?? [])
            }
            loading={savingProjectsLoading}
            error={savingProjectsError}
          />
        </Col>
      </Row>
    </div>
  );
};

const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  headerRow: {
    marginBottom: 24,
  },
  alert: {
    marginBottom: 16,
  },
  title: {
    margin: 0,
  },
  headerCard: {
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  calendarIcon: {
    color: '#1890ff',
  },
  sectionRow: {
    marginTop: 24,
  },
};
