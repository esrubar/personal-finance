import React, { useEffect } from 'react';
import { Form, InputNumber, Select, Button, message, Row, Col } from 'antd';
import {
  useCreateCategoryBudget,
  useUpdateCategoryBudget,
} from '../../hooks/useCategoryBudgetMutations';
import { useCategories } from '../../hooks/useCategories';
import type { Category } from '../../models/category';
import type { CategoryBudget } from '../../models/categoryBudget';
import { AmountInput } from '../AmountInput';

interface CategoryBudgetFormProps {
  initialData?: CategoryBudget;
  onSuccess?: () => void;
}

export const CategoryBudgetForm: React.FC<CategoryBudgetFormProps> = ({
  initialData,
  onSuccess,
}) => {
  const [form] = Form.useForm();
  const { categories } = useCategories();
  const { createCategoryBudget } = useCreateCategoryBudget();
  const { updateCategoryBudget } = useUpdateCategoryBudget();

  useEffect(() => {
    if (initialData) {
      form.setFieldsValue(initialData);
    } else {
      form.resetFields();
    }
  }, [initialData, form]);

  const onFinish = async (values: CategoryBudget) => {
    try {
      // Solo se envían los campos del formulario: el backend ignora el resto
      if (initialData?._id) {
        await updateCategoryBudget(initialData._id, values);
        message.success('Presupuesto actualizado');
      } else {
        await createCategoryBudget(values);
        message.success('Presupuesto creado');
      }

      if (onSuccess) onSuccess();
      if (!initialData) form.resetFields();
    } catch (err) {
      // El mensaje del backend (p. ej. el 409 por duplicado) llega en err.message
      message.error((err as Error).message || 'No se ha podido guardar el presupuesto');
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={onFinish}
      initialValues={{
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
        ...initialData,
      }}
    >
      <Form.Item
        name="budgetAmount"
        label="Importe"
        rules={[{ required: true, message: 'Introduce el importe' }]}
      >
        <AmountInput style={{ width: '100%' }} placeholder="Ej.: 500" min={0} />
      </Form.Item>

      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="month" label="Mes" rules={[{ required: true, message: 'Obligatorio' }]}>
            <InputNumber min={1} max={12} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="year" label="Año" rules={[{ required: true, message: 'Obligatorio' }]}>
            <InputNumber min={2000} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item
        name="categoryId"
        label="Categoría"
        rules={[{ required: true, message: 'Selecciona una categoría' }]}
      >
        <Select
          placeholder="Selecciona una categoría"
          options={categories.map((cat: Category) => ({
            value: cat._id,
            label: cat.name,
          }))}
          showSearch={{ optionFilterProp: 'label' }}
        />
      </Form.Item>

      <Form.Item>
        <Button type="primary" htmlType="submit" block>
          {initialData ? 'Guardar cambios' : 'Añadir presupuesto'}
        </Button>
      </Form.Item>
    </Form>
  );
};
