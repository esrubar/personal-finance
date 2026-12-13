import React, { useEffect } from 'react';
import { Form, Input, Select, Button, DatePicker, message, Divider } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { Expense } from '../../models/expense';
import { useCreateExpense, useUpdateExpense } from '../../hooks/useExpenseMutations';
import { useCategories } from '../../hooks/useCategories';
import { useSavingProjects } from '../../hooks/useSavingProjects'; // Importamos el hook de proyectos
import { categoriesForType, type Category } from '../../models/category';
import { getErrorMessage } from '../../utils/toError';
import { fromApiDay, toApiDay } from '../../utils/calendarDay.ts';
import { useTagCatalog } from '../../hooks/useTagCatalog';
import { AmountInput } from '../AmountInput';
import { TagSelect } from '../TagSelect';

interface ExpenseFormValues {
  amount: number;
  description?: string;
  transactionDate?: Dayjs;
  categoryId: string;
  tagIds?: string[];
  projectId?: string;
}

interface ExpenseFormProps {
  initialData?: Expense;
  onSuccess?: () => void;
}

export const ExpenseForm: React.FC<ExpenseFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<ExpenseFormValues>();
  const { categories } = useCategories();
  const { tags, addTag } = useTagCatalog();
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
        tagIds: initialData.tags?.map((tag) => tag._id),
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
        // Los tags viajan en `tagIds`; la lista vacía los quita todos
        tagIds: values.tagIds ?? [],
        tags: undefined,
        // null quita el proyecto; undefined no se enviaría en el JSON y el gasto lo conservaría
        projectId: values.projectId || null,
        // El proyecto viaja en `projectId`; no se reenvía el `savingProject` que traía el gasto
        savingProject: undefined,
      };

      if (initialData && initialData._id) {
        await updateExpense(initialData._id, { ...initialData, ...payload });
        message.success('Gasto actualizado');
      } else {
        await createExpense(payload as Expense);
        message.success('Gasto creado');
      }

      if (onSuccess) onSuccess();
      if (!initialData) form.resetFields();
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido guardar el gasto'));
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
        <Input placeholder="Ej.: compra del supermercado, suscripción" size="large" />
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
          options={categoriesForType(categories, 'expense', initialData?.category?._id).map(
            (cat: Category) => ({
              value: cat._id,
              label: cat.name,
            })
          )}
        />
      </Form.Item>

      {/* Nuevo campo opcional para asignar a un Saving Project */}
      <Form.Item name="projectId" label="Proyecto de ahorro">
        <Select
          showSearch={{ optionFilterProp: 'label' }}
          allowClear
          placeholder="Opcional: elige un proyecto..."
          size="large"
          options={savingProjects.map((project) => ({
            value: project._id,
            label: project.name,
          }))}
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
          {initialData ? 'Guardar cambios' : 'Añadir gasto'}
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
