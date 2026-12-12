import React, { useEffect, useState } from 'react';
import { Form, Input, InputNumber, Select, Button, DatePicker, message, Divider } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { Income } from '../../models/income.ts';
import { useCreateIncome, useUpdateIncome } from '../../hooks/useIncomeMutations.ts';
import { useCategories } from '../../hooks/useCategories.ts';
import { useExpense, useExpensesByDescription } from '../../hooks/useExpenses.ts';
import { categoriesForType, type Category } from '../../models/category';
import type { Expense } from '../../models/expense';
import { formatAmount } from '../../utils/numberUtils';
import { getErrorMessage } from '../../utils/toError';
import { fromApiDay, toApiDay } from '../../utils/calendarDay.ts';

interface IncomeFormValues {
  amount: number;
  description?: string;
  transactionDate?: Dayjs;
  categoryId: string;
  linkedExpenseId?: string;
}

const toExpenseOption = (expense: Expense) => ({
  value: expense._id,
  label: `${expense.description} (${formatAmount(expense.amount)} €)`,
});

interface IncomeFormProps {
  initialData?: Income;
  onSuccess?: () => void;
}

export const IncomeForm: React.FC<IncomeFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<IncomeFormValues>();
  const { categories } = useCategories();

  // Estado local para capturar lo que el usuario escribe en el Select de gastos
  const [expenseSearchText, setExpenseSearchText] = useState('');

  // El hook reacciona automáticamente cada vez que cambia 'expenseSearchText'
  const { expenses, loading: loadingExpenses } = useExpensesByDescription(expenseSearchText);

  // Gasto ya vinculado: sin su opción, el Select mostraría el id en lugar de la descripción
  const linkedExpenseId = initialData?.linkedExpenseId;
  const { expense: linkedExpense, error: linkedExpenseError } = useExpense(linkedExpenseId ?? '');

  const expenseOptions = (expenses || []).map(toExpenseOption);
  if (linkedExpenseId && !expenseOptions.some((option) => option.value === linkedExpenseId)) {
    expenseOptions.unshift(
      linkedExpense
        ? toExpenseOption(linkedExpense)
        : {
            value: linkedExpenseId,
            label: linkedExpenseError ? 'Expense not available' : 'Loading expense...',
          }
    );
  }

  const { createIncome } = useCreateIncome();
  const { updateIncome } = useUpdateIncome();

  // Sincronización de datos iniciales en modo edición
  useEffect(() => {
    if (initialData) {
      form.setFieldsValue({
        ...initialData,
        transactionDate: initialData.transactionDate
          ? fromApiDay(initialData.transactionDate)
          : undefined,
        categoryId: initialData.category?._id,
        linkedExpenseId: initialData.linkedExpenseId ?? undefined,
      });
    } else {
      form.resetFields();
    }
  }, [initialData, form]);

  const onFinish = async (values: IncomeFormValues) => {
    try {
      const payload = {
        ...values,
        // Solo el día, sin hora: la API lo guarda como día de calendario
        transactionDate: values.transactionDate ? toApiDay(values.transactionDate) : undefined,
        category: { _id: values.categoryId, name: '' },
        // null quita el vínculo; undefined no se enviaría en el JSON y el ingreso lo conservaría
        linkedExpenseId: values.linkedExpenseId || null,
      };

      if (initialData && initialData._id) {
        await updateIncome(initialData._id, { ...initialData, ...payload });
        message.success('Income updated successfully');
      } else {
        await createIncome(payload as Income);
        message.success('Income created successfully');
      }

      if (onSuccess) onSuccess();
      if (!initialData) form.resetFields();
    } catch (err) {
      message.error(getErrorMessage(err, 'Error saving income'));
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={onFinish}
      initialValues={{ transactionDate: dayjs() }}
      style={styles.formContainer}
    >
      <Form.Item
        name="amount"
        label="Income Amount"
        rules={[{ required: true, message: 'Please enter the income amount' }]}
      >
        <InputNumber
          style={styles.fullWidth}
          placeholder="0.00"
          min={0}
          precision={2}
          suffix="€"
          size="large"
        />
      </Form.Item>

      <Form.Item
        name="description"
        label="Description / Source"
        rules={[{ required: true, message: 'Please enter a description' }]}
      >
        <Input placeholder="e.g., Monthly salary, Freelance invoice" size="large" />
      </Form.Item>

      <Form.Item
        name="transactionDate"
        label="Transaction Date"
        rules={[{ required: true, message: 'Please select a date' }]}
      >
        <DatePicker style={styles.fullWidth} format="DD/MM/YYYY" size="large" />
      </Form.Item>

      <Form.Item
        name="categoryId"
        label="Accounting Category"
        rules={[{ required: true, message: 'Please map this to a tracking category' }]}
      >
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          placeholder="Select or search category..."
          size="large"
          options={categoriesForType(categories, 'income', initialData?.category?._id).map(
            (cat: Category) => ({
              value: cat._id,
              label: cat.name,
            })
          )}
        />
      </Form.Item>

      {/* Selector de Gasto Vinculado con búsqueda asíncrona */}
      <Form.Item name="linkedExpenseId" label="Link to Existing Expense">
        <Select
          showSearch={{
            onSearch: setExpenseSearchText, // Actualiza el string de búsqueda del hook
            filterOption: false, // Desactiva el filtrado local para que mande la query a la API
          }}
          allowClear
          placeholder="Type to search and link an expense..."
          size="large"
          loading={loadingExpenses}
          notFoundContent={loadingExpenses ? 'Searching expenses...' : 'No expenses found'}
          options={expenseOptions}
        />
      </Form.Item>

      <Divider style={styles.divider} />

      <Form.Item style={styles.actionFormItem}>
        <Button type="primary" htmlType="submit" block size="large" style={styles.submitButton}>
          {initialData ? 'Update Income Entry' : 'Register Income Record'}
        </Button>
      </Form.Item>
    </Form>
  );
};

// --- Form Styles (Co-location) ---
const styles = {
  formContainer: {
    paddingTop: '12px',
  },
  fullWidth: {
    width: '100%',
  },
  divider: {
    margin: '24px 0 20px 0',
  },
  actionFormItem: {
    marginBottom: 0,
  },
  submitButton: {
    fontWeight: 600,
    borderRadius: '6px',
    height: '40px',
  },
};
