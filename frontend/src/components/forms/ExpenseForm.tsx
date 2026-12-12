import React, { useEffect } from 'react';
import { Form, Input, InputNumber, Select, Button, DatePicker, message, Divider } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { Expense } from '../../models/expense';
import { useCreateExpense, useUpdateExpense } from '../../hooks/useExpenseMutations';
import { useCategories } from '../../hooks/useCategories';
import { useSavingProjects } from '../../hooks/useSavingProjects'; // Importamos el hook de proyectos
import { categoriesForType, type Category } from '../../models/category';
import { getErrorMessage } from '../../utils/toError';
import { fromApiDay, toApiDay } from '../../utils/calendarDay.ts';

interface ExpenseFormValues {
  amount: number;
  description?: string;
  transactionDate?: Dayjs;
  categoryId: string;
  projectId?: string;
}

interface ExpenseFormProps {
  initialData?: Expense;
  onSuccess?: () => void;
}

export const ExpenseForm: React.FC<ExpenseFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<ExpenseFormValues>();
  const { categories } = useCategories();
  const { savingProjects = [] } = useSavingProjects(); // Traemos los proyectos de ahorro
  const { createExpense } = useCreateExpense();
  const { updateExpense } = useUpdateExpense();

  useEffect(() => {
    if (initialData) {
      form.setFieldsValue({
        ...initialData,
        transactionDate: initialData.transactionDate
          ? fromApiDay(initialData.transactionDate)
          : undefined,
        categoryId: initialData.category?._id,
        projectId: initialData.savingProject?._id, // Mapeamos el proyecto existente
      });
    } else {
      form.resetFields();
    }
  }, [initialData, form]);

  const onFinish = async (values: ExpenseFormValues) => {
    try {
      const payload = {
        ...values,
        // Solo el día, sin hora: la API lo guarda como día de calendario
        transactionDate: values.transactionDate ? toApiDay(values.transactionDate) : undefined,
        category: { _id: values.categoryId, name: '' },
        // null quita el proyecto; undefined no se enviaría en el JSON y el gasto lo conservaría
        projectId: values.projectId || null,
        // El proyecto viaja en `projectId`; no se reenvía el `savingProject` que traía el gasto
        savingProject: undefined,
      };

      if (initialData && initialData._id) {
        await updateExpense(initialData._id, { ...initialData, ...payload });
        message.success('Expense updated successfully');
      } else {
        await createExpense(payload as Expense);
        message.success('Expense recorded successfully');
      }

      if (onSuccess) onSuccess();
      if (!initialData) form.resetFields();
    } catch (err) {
      message.error(getErrorMessage(err, 'Error saving transaction entry'));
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
        label="Transaction Amount"
        rules={[{ required: true, message: 'Please specify the amount spent' }]}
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
        label="Description / Vendor"
        rules={[{ required: true, message: 'Please enter a transaction description' }]}
      >
        <Input placeholder="e.g., Supermarket checkout, Monthly subscriptions" size="large" />
      </Form.Item>

      <Form.Item
        name="transactionDate"
        label="Transaction Date"
        rules={[{ required: true, message: 'Please pick the transaction timestamp' }]}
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
          options={categoriesForType(categories, 'expense', initialData?.category?._id).map(
            (cat: Category) => ({
              value: cat._id,
              label: cat.name,
            })
          )}
        />
      </Form.Item>

      {/* Nuevo campo opcional para asignar a un Saving Project */}
      <Form.Item name="projectId" label="Link to Saving Project">
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          allowClear
          placeholder="Optional: Link to a saving goal..."
          size="large"
          options={savingProjects.map((project) => ({
            value: project._id,
            label: project.name,
          }))}
        />
      </Form.Item>

      <Divider style={styles.divider} />

      <Form.Item style={styles.actionFormItem}>
        <Button type="primary" htmlType="submit" block size="large" style={styles.submitButton}>
          {initialData ? 'Update Transaction Entry' : 'Log Expense Record'}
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
