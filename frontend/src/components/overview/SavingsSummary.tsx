import React from 'react';
import { Card, Progress, Space, Statistic, Typography } from 'antd';
import { HomeOutlined, SafetyOutlined, WalletOutlined } from '@ant-design/icons';
import type { SavingsBalancePoint } from '../../models/overview';
import type { SavingProject } from '../../models/savingProject';
import { formatAmount, roundTo2 } from '../../utils/numberUtils';
import { OVERVIEW_COLORS } from '../../utils/overviewColors';
import { isProvision } from '../../utils/savingProjectKind';
import { AsyncContent } from '../AsyncContent';
import { SavingsTrend } from './SavingsTrend';

const { Text } = Typography;

// Barra de progreso hacia el objetivo de un proyecto
const GOAL_COLOR = '#52c41a';

interface SavingsSummaryProps {
  savingProjects: SavingProject[];
  // Saldo ahorrado al final de cada mes; vacío mientras carga o si no se pudo cargar
  savingsHistory: SavingsBalancePoint[];
  loading: boolean;
  error: Error | null;
}

/** Total ahorrado, proyectos de ahorro con saldo y fondos para gastos. */
export const SavingsSummary: React.FC<SavingsSummaryProps> = ({
  savingProjects,
  savingsHistory,
  loading,
  error,
}) => {
  // Los fondos para gastos no son ahorro: van aparte y no suman al total ahorrado
  const savingsOnlyProjects = savingProjects.filter((proj) => !isProvision(proj));
  const billsFunds = savingProjects.filter(
    (proj) => isProvision(proj) && proj.status !== 'completed'
  );
  const totalHistoricalSavings = savingsOnlyProjects.reduce(
    (acc, proj) => acc + (proj.amount || 0),
    0
  );
  const activeSavingProjects = savingsOnlyProjects.filter((proj) => proj.amount > 0);

  return (
    <Card title="Savings Funds & Projects" variant="borderless" style={styles.fullHeight}>
      <AsyncContent loading={loading} error={error} rows={6}>
        <div style={styles.historicalSavingsBanner}>
          <Statistic
            title={
              <Text strong style={styles.historicalSavingsTitle}>
                Total Saved (Historical)
              </Text>
            }
            value={roundTo2(totalHistoricalSavings)}
            prefix={<WalletOutlined style={styles.walletIcon} />}
            suffix="€"
            styles={{ content: styles.historicalSavingsValue }}
          />
          <SavingsTrend history={savingsHistory} />
        </div>

        <Text type="secondary" strong style={styles.sectionTitle}>
          Active Savings Buckets
        </Text>

        {activeSavingProjects.length === 0 && (
          <div style={styles.emptyList}>No active savings projects with positive balance</div>
        )}
        <ul style={styles.list}>
          {activeSavingProjects.map((proj, index) => {
            const hasGoal = !!proj.goal;
            const percent = hasGoal ? Math.round((proj.amount / proj.goal!) * 100) : 0;

            return (
              <li key={proj._id} style={index > 0 ? styles.separatedListItem : styles.listItem}>
                <div style={{ ...styles.projectRow, marginBottom: hasGoal ? 6 : 0 }}>
                  <Space size={8}>
                    <SafetyOutlined
                      style={{ color: hasGoal ? GOAL_COLOR : OVERVIEW_COLORS.saving }}
                    />
                    <Text strong>{proj.name}</Text>
                    {!hasGoal && (
                      <Text type="secondary" style={styles.freeBadge}>
                        No goal set
                      </Text>
                    )}
                  </Space>
                  <Text strong style={styles.projectAmount}>
                    {formatAmount(proj.amount)}€
                  </Text>
                </div>

                {hasGoal && (
                  <div style={styles.goalProgressRow}>
                    <Progress
                      percent={percent}
                      strokeColor={GOAL_COLOR}
                      size="small"
                      showInfo={false}
                      style={styles.progressFlex}
                    />
                    <Text type="secondary" style={styles.goalText}>
                      {percent}% of {formatAmount(proj.goal)}€
                    </Text>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {billsFunds.length > 0 && (
          <>
            <Text type="secondary" strong style={styles.billsFundsTitle}>
              Bills Funds
            </Text>
            <ul style={styles.list}>
              {billsFunds.map((fund, index) => (
                <li key={fund._id} style={index > 0 ? styles.separatedListItem : styles.listItem}>
                  <div style={styles.projectRow}>
                    <Space size={8}>
                      <HomeOutlined style={styles.billsFundIcon} />
                      <Text strong>{fund.name}</Text>
                    </Space>
                    <Text
                      strong
                      style={{
                        ...styles.projectAmount,
                        // Saldo negativo: se está apartando menos de lo que se gasta
                        color: fund.amount < 0 ? OVERVIEW_COLORS.negative : undefined,
                      }}
                    >
                      {formatAmount(fund.amount)}€
                    </Text>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </AsyncContent>
    </Card>
  );
};

const styles = {
  fullHeight: {
    height: '100%',
  },
  historicalSavingsBanner: {
    background: '#e6f7ff',
    padding: '16px',
    borderRadius: '8px',
    marginBottom: 20,
  },
  historicalSavingsTitle: {
    color: '#0050b3',
  },
  walletIcon: {
    color: OVERVIEW_COLORS.saving,
  },
  historicalSavingsValue: {
    color: '#0050b3',
    fontWeight: 700,
  },
  sectionTitle: {
    display: 'block',
    marginBottom: 8,
  },
  billsFundsTitle: {
    display: 'block',
    marginTop: 16,
    marginBottom: 8,
  },
  billsFundIcon: {
    color: OVERVIEW_COLORS.billsFund,
  },
  emptyList: {
    padding: 16,
    textAlign: 'center' as const,
    color: 'rgba(0, 0, 0, 0.25)',
  },
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  listItem: {
    padding: '12px 0',
  },
  separatedListItem: {
    padding: '12px 0',
    borderTop: '1px solid rgba(5, 5, 5, 0.06)',
  },
  projectRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  freeBadge: {
    fontSize: '11px',
    background: '#f0f0f0',
    padding: '2px 6px',
    borderRadius: '4px',
  },
  projectAmount: {
    fontSize: '15px',
    color: '#262626',
  },
  goalProgressRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  progressFlex: {
    flex: 1,
    margin: 0,
  },
  goalText: {
    fontSize: '12px',
    minWidth: '85px',
    textAlign: 'right' as const,
  },
};
