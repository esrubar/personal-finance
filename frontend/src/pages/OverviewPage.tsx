import React, { useState } from 'react';
import { Row, Col, Card, Typography, Space, DatePicker, Alert } from 'antd';
import { CalendarOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useMensualStats } from '../hooks/useOverview.ts';
import { useSavingProjects } from '../hooks/useSavingProjects.ts';
import { MonthlyEvolutionChart } from '../components/charts/MonthlyEvolutionChart';
import { AsyncContent } from '../components/AsyncContent';
import { OverviewStatCards } from '../components/overview/OverviewStatCards';
import { CategoryExpensesChart } from '../components/overview/CategoryExpensesChart';
import { BudgetControl } from '../components/overview/BudgetControl';
import { SavingsSummary } from '../components/overview/SavingsSummary';

const { Title, Text } = Typography;

// Alto del gráfico de evolución: ocupa todo el ancho de la página
const EVOLUTION_CHART_HEIGHT = 340;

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

  return (
    <div style={styles.pageContainer}>
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Financial Dashboard
            </Title>
            <Text type="secondary">Viewing data for {selectedDate.format('MMMM YYYY')}</Text>
          </Space>
        </Col>
        <Col>
          <Card size="small" variant="borderless" style={styles.headerCard}>
            <Space>
              <CalendarOutlined style={styles.calendarIcon} />
              <Text strong>Period:</Text>
              <DatePicker
                picker="month"
                value={selectedDate}
                onChange={(date) => date && setSelectedDate(date)}
                allowClear={false}
                format="MMMM YYYY"
                placeholder="Select month"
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
        spentFromSavingsDetail={overviewData.spentFromSavingsDetail ?? []}
        loading={overviewLoading}
        error={overviewError}
      />

      <Card title="Monthly Evolution" variant="borderless" style={styles.sectionRow}>
        <AsyncContent loading={overviewLoading} error={overviewError} rows={8}>
          <MonthlyEvolutionChart
            evolution={overviewData.evolution ?? []}
            year={year}
            selectedMonth={month}
            onSelectMonth={(m) => setSelectedDate(selectedDate.month(m - 1))}
            height={EVOLUTION_CHART_HEIGHT}
          />
        </AsyncContent>
      </Card>

      <Row gutter={[16, 16]} style={styles.sectionRow}>
        {/* Gasto del mes: el donut y el presupuesto se unirán en un único gráfico */}
        <Col xs={24} lg={14}>
          <Space orientation="vertical" size={16} style={styles.fullWidth}>
            <BudgetControl
              expenses={overviewData.stats.expenses}
              budget={overviewData.stats.budget}
              comparison={overviewData.monthlyComparison.comparison ?? []}
              loading={overviewLoading}
              error={overviewError}
            />
            <CategoryExpensesChart
              spentByNames={overviewData.monthlyComparison.spentByNames ?? []}
              loading={overviewLoading}
              error={overviewError}
            />
          </Space>
        </Col>
        <Col xs={24} lg={10}>
          <SavingsSummary
            savingProjects={savingProjects}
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
  fullWidth: {
    width: '100%',
  },
};
