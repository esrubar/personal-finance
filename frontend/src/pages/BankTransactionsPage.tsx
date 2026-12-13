import React, { useState } from 'react';
import {
  Alert,
  Card,
  Typography,
  Upload,
  Button,
  Row,
  Col,
  Space,
  message,
  type UploadProps,
} from 'antd';
import { UploadOutlined, CheckCircleOutlined } from '@ant-design/icons';
import type { BankTransaction } from '../models/bankTransaction';
import { TransactionTable } from '../components/TransactionTable';
import { useImportTransaction } from '../hooks/useImportTransactionMutation';
import { useCreateExpenses } from '../hooks/useExpenseMutations';
import { useCreateIncomes } from '../hooks/useIncomeMutations';
import { createIncomeFromTransaction, type Income } from '../models/income';
import { createExpenseFromTransaction, type Expense } from '../models/expense';
import { useEnabledCategories } from '../hooks/useCategories';
import { useTagCatalog } from '../hooks/useTagCatalog';
import { useSavingProjects } from '../hooks/useSavingProjects';
import { getErrorMessage } from '../utils/toError';

const { Title, Text } = Typography;

/** Fila recién importada: con la categoría sugerida y desmarcada si parece ya guardada. */
const prepareImported = (tx: BankTransaction): BankTransaction => ({
  ...tx,
  categoryId: tx.suggestedCategoryId ?? tx.categoryId,
  skipped: tx.duplicate?.level === 'probable',
});

/**
 * Ingresos listos para guardar. Si están vinculados a un gasto del extracto que no se guarda porque
 * ya existía, se vinculan al guardado. Devuelve en `orphan` el primero vinculado a un gasto que no
 * se guarda ni existía.
 */
const resolveLinkedExpenses = (incomes: BankTransaction[], transactions: BankTransaction[]) => {
  const skippedExpenses = new Map(
    transactions.filter((t) => t.type === 'expense' && t.skipped).map((t) => [t.tempId, t])
  );
  let orphan: BankTransaction | undefined;
  const linked = incomes.map((income) => {
    const expense = income.linkedExpenseId && skippedExpenses.get(income.linkedExpenseId);
    if (!expense) return income;
    if (!expense.duplicate) orphan ??= income;
    return { ...income, linkedExpenseId: expense.duplicate?.movement._id };
  });
  return { linked, orphan };
};

export const BankTransactionsPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [transactions, setTransactions] = useState<BankTransaction[]>([]);
  // Gastos ya guardados cuyos ingresos siguen pendientes (ver `handleSave`)
  const [savedExpenses, setSavedExpenses] = useState<BankTransaction[]>([]);
  const [saving, setSaving] = useState(false);
  const { fetchTransactions } = useImportTransaction();
  const { createExpenses } = useCreateExpenses();
  const { createIncomes } = useCreateIncomes();
  const { categories } = useEnabledCategories();
  const { savingProjects } = useSavingProjects();
  const { tags, addTag } = useTagCatalog();

  const handleUpload = async () => {
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    try {
      const importedTransactions = await fetchTransactions(formData);
      setFile(null);
      if (importedTransactions) {
        setTransactions(importedTransactions.map(prepareImported));
        setSavedExpenses([]);
      }
    } catch (err) {
      message.error(getErrorMessage(err, 'Error al procesar el archivo'));
    }
  };

  const uploadProps: UploadProps = {
    beforeUpload: (file) => {
      setFile(file);
      return false; // Prevents immediate automatic upload
    },
    maxCount: 1,
    onRemove: () => setFile(null),
  };

  const handleDelete = (index: number) => {
    setTransactions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdate = <K extends keyof BankTransaction>(
    value: BankTransaction[K],
    record: BankTransaction,
    field: K
  ) => {
    const newData = transactions.map((item) =>
      item === record
        ? {
            ...item,
            [field]: value,
            // El duplicado era del otro tipo de movimiento: deja de valer y la fila se vuelve a marcar
            ...(field === 'type' && item.duplicate && { duplicate: null, skipped: false }),
          }
        : item
    );
    setTransactions(newData);
  };

  const handleTagsChange = (tempId: string, tagIds: string[]) => {
    setTransactions((prev) => prev.map((t) => (t.tempId === tempId ? { ...t, tagIds } : t)));
  };

  const handleSelectionChange = (selectedIds: string[]) => {
    const selected = new Set(selectedIds);
    setTransactions((prev) => prev.map((t) => ({ ...t, skipped: !selected.has(t.tempId) })));
  };

  const selected = transactions.filter((t) => !t.skipped);
  const skippedCount = transactions.length - selected.length;

  const handleSave = async () => {
    const sentExpenses = selected.filter((t) => t.type === 'expense');
    const { linked, orphan } = resolveLinkedExpenses(
      selected.filter((t) => t.type === 'income'),
      transactions
    );
    if (orphan) {
      message.error(
        `"${orphan.description}" está vinculado a un gasto desmarcado: márcalo o quita el vínculo`
      );
      return;
    }

    const expenses: Expense[] = sentExpenses.map((tx) =>
      createExpenseFromTransaction(tx, tx.categoryId, tx.projectId)
    );
    const incomes: Income[] = linked.map((tx) => createIncomeFromTransaction(tx, tx.categoryId));

    let expensesSaved = false;
    setSaving(true);
    try {
      if (expenses.length > 0) {
        await createExpenses(expenses);
        expensesSaved = true;
        // Se quitan ya de la tabla: si fallan los ingresos, al reintentar no se duplican. El
        // backend guarda su `tempId`, así que los ingresos pendientes se pueden seguir vinculando.
        const sentIds = new Set(sentExpenses.map((t) => t.tempId));
        setSavedExpenses((prev) => [...prev, ...sentExpenses]);
        setTransactions((prev) => prev.filter((t) => !sentIds.has(t.tempId)));
      }
      if (incomes.length > 0) await createIncomes(incomes);

      setTransactions([]);
      setSavedExpenses([]);
    } catch (err) {
      const detail = getErrorMessage(err, 'Error al guardar los movimientos');
      message.error(
        expensesSaved ? `Los gastos se han guardado, pero los ingresos no: ${detail}` : detail
      );
    } finally {
      setSaving(false);
    }
  };

  const hasTransactions = transactions.length > 0;

  return (
    <div style={styles.pageContainer}>
      {/* Header layout matching the rest of the project */}
      <Row justify="space-between" align="middle" style={styles.headerRow}>
        <Col>
          <Space orientation="vertical" size={0}>
            <Title level={2} style={styles.title}>
              Importar movimientos
            </Title>
            <Text type="secondary">
              Sube el extracto de tu banco para añadir sus gastos e ingresos
            </Text>
          </Space>
        </Col>
      </Row>

      {/* File Upload Control Card */}
      <Card variant="borderless" style={styles.actionCard}>
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <Text strong style={styles.sectionLabel}>
            Selecciona el extracto (.xlsx o .xls)
          </Text>
          <div style={styles.uploadFlexContainer}>
            <Upload {...uploadProps}>
              <Button icon={<UploadOutlined />} size="large">
                Elegir archivo de Excel
              </Button>
            </Upload>

            <Button
              type="primary"
              onClick={handleUpload}
              disabled={!file || saving}
              size="large"
              style={styles.primaryBtn}
            >
              Procesar archivo
            </Button>
          </div>
        </Space>
      </Card>

      {/* Review Section: Workspace Table & Final Consolidation */}
      {hasTransactions && (
        <Space orientation="vertical" size={24} style={{ width: '100%' }}>
          <Card variant="borderless" style={styles.tableCard} styles={{ body: { padding: 0 } }}>
            <div style={styles.tableHeaderZone}>
              <Text strong style={styles.tableTitle}>
                Movimientos detectados ({transactions.length})
              </Text>
              <Text type="secondary" style={styles.tableSubtitle}>
                Revisa los datos, asigna categorías y quita las filas que no quieras antes de
                guardar
              </Text>
              {skippedCount > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={styles.skippedAlert}
                  title={
                    skippedCount === 1
                      ? '1 movimiento está desmarcado y no se va a guardar'
                      : `${skippedCount} movimientos están desmarcados y no se van a guardar`
                  }
                />
              )}
            </div>

            <TransactionTable
              transactions={transactions}
              savedExpenses={savedExpenses}
              categories={categories}
              savingProjects={savingProjects}
              tags={tags}
              onCreateTag={addTag}
              onTagsChange={handleTagsChange}
              onDelete={handleDelete}
              onChange={handleUpdate}
              onSelectionChange={handleSelectionChange}
            />
          </Card>

          {/* Consolidated Sync Trigger */}
          <Row justify="end">
            <Col>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                size="large"
                onClick={handleSave}
                loading={saving}
                disabled={selected.length === 0}
                style={styles.saveAllButton}
              >
                Guardar todo
              </Button>
            </Col>
          </Row>
        </Space>
      )}
    </div>
  );
};

// --- Co-located Architectural Styles ---
const styles = {
  pageContainer: {
    padding: '24px',
    background: '#f5f7fa',
    minHeight: '100vh',
  },
  headerRow: {
    marginBottom: '24px',
  },
  title: {
    margin: 0,
  },
  actionCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
    marginBottom: '24px',
  },
  sectionLabel: {
    color: '#434343',
    display: 'block',
  },
  uploadFlexContainer: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    flexWrap: 'wrap' as const,
  },
  primaryBtn: {
    borderRadius: '6px',
    fontWeight: 500,
  },
  tableCard: {
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02), 0 4px 12px rgba(0, 0, 0, 0.03)',
    borderRadius: '8px',
    overflow: 'hidden' as const,
  },
  tableHeaderZone: {
    padding: '20px 24px 16px 24px',
    background: '#ffffff',
    borderBottom: '1px solid #f0f0f0',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2px',
  },
  tableTitle: {
    fontSize: '16px',
    color: '#1f1f1f',
  },
  tableSubtitle: {
    fontSize: '13px',
  },
  skippedAlert: {
    marginTop: '12px',
  },
  saveAllButton: {
    borderRadius: '6px',
    fontWeight: 600,
    background: '#2f54eb',
    borderColor: '#2f54eb',
    height: '44px',
    padding: '0 24px',
  },
};
