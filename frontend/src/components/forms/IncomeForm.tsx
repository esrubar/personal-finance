import React, { useEffect, useState } from 'react';
import { Form, Input, Select, Button, DatePicker, message, Divider } from 'antd';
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
import { useTagCatalog } from '../../hooks/useTagCatalog';
import { AmountInput } from '../AmountInput';
import { TagSelect } from '../TagSelect';

interface IncomeFormValues {
  amount: number;
  description?: string;
  transactionDate?: Dayjs;
  categoryId: string;
  tagIds?: string[];
  linkedExpenseId?: string;
}

const toExpenseOption = (expense: Expense) => ({
  value: expense._id,
  label: `${expense.description} (${formatAmount(expense.amount)})`,
});

interface IncomeFormProps {
  initialData?: Income;
  onSuccess?: () => void;
}

export const IncomeForm: React.FC<IncomeFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<IncomeFormValues>();
  const { categories } = useCategories();
  const { tags, addTag } = useTagCatalog();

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
            label: linkedExpenseError ? 'Gasto no disponible' : 'Cargando gasto...',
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
        tagIds: initialData.tags?.map((tag) => tag._id),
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
        // Los tags viajan en `tagIds`; la lista vacía los quita todos
        tagIds: values.tagIds ?? [],
        tags: undefined,
        // null quita el vínculo; undefined no se enviaría en el JSON y el ingreso lo conservaría
        linkedExpenseId: values.linkedExpenseId || null,
      };

      if (initialData && initialData._id) {
        await updateIncome(initialData._id, { ...initialData, ...payload });
        message.success('Ingreso actualizado');
      } else {
        await createIncome(payload as Income);
        message.success('Ingreso creado');
      }

      if (onSuccess) onSuccess();
      if (!initialData) form.resetFields();
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido guardar el ingreso'));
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
        label="Importe"
        rules={[{ required: true, message: 'Introduce el importe' }]}
      >
        <AmountInput style={styles.fullWidth} placeholder="0,00" min={0} size="large" />
      </Form.Item>

      <Form.Item
        name="description"
        label="Descripción"
        rules={[{ required: true, message: 'Introduce una descripción' }]}
      >
        <Input placeholder="Ej.: nómina, factura" size="large" />
      </Form.Item>

      <Form.Item
        name="transactionDate"
        label="Fecha"
        rules={[{ required: true, message: 'Selecciona una fecha' }]}
      >
        <DatePicker style={styles.fullWidth} format="DD/MM/YYYY" size="large" />
      </Form.Item>

      <Form.Item
        name="categoryId"
        label="Categoría"
        rules={[{ required: true, message: 'Selecciona una categoría' }]}
      >
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          placeholder="Selecciona o busca una categoría..."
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
      <Form.Item name="linkedExpenseId" label="Vincular a un gasto">
        <Select
          showSearch={{
            onSearch: setExpenseSearchText, // Actualiza el string de búsqueda del hook
            filterOption: false, // Desactiva el filtrado local para que mande la query a la API
          }}
          allowClear
          placeholder="Escribe para buscar un gasto..."
          size="large"
          loading={loadingExpenses}
          notFoundContent={loadingExpenses ? 'Buscando gastos...' : 'No se han encontrado gastos'}
          options={expenseOptions}
        />
      </Form.Item>

      <Form.Item name="tagIds" label="Tags">
        <TagSelect
          tags={tags}
          onCreate={addTag}
          initialTags={initialData?.tags}
          placeholder="Opcional: elige o escribe un tag..."
          size="large"
        />
      </Form.Item>

      <Divider style={styles.divider} />

      <Form.Item style={styles.actionFormItem}>
        <Button type="primary" htmlType="submit" block size="large" style={styles.submitButton}>
          {initialData ? 'Guardar cambios' : 'Añadir ingreso'}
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
