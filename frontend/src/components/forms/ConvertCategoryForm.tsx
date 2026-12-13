import React from 'react';
import { Alert, Button, Form, Input, message, Select } from 'antd';
import { useConvertCategoryToTag } from '../../hooks/useTagMutations';
import { categoriesForType, type Category } from '../../models/category';
import { getErrorMessage } from '../../utils/toError';

interface ConvertCategoryFormValues {
  name: string;
  targetCategoryId: string;
}

interface ConvertCategoryFormProps {
  category: Category;
  categories: Category[];
  onSuccess: () => void;
}

const count = (n: number, singular: string, plural: string) =>
  `${n} ${n === 1 ? singular : plural}`;

/** Convierte una categoría de un solo uso ("Boda Marta") en un tag de otra común ("Bodas"). */
export const ConvertCategoryForm: React.FC<ConvertCategoryFormProps> = ({
  category,
  categories,
  onSuccess,
}) => {
  const [form] = Form.useForm<ConvertCategoryFormValues>();
  const targetId = Form.useWatch('targetCategoryId', form);
  const { convertCategory, loading } = useConvertCategoryToTag();

  const targets = (
    category.type ? categoriesForType(categories, category.type) : categories
  ).filter((c) => c._id !== category._id && c.isEnabled !== false);
  const target = targets.find((c) => c._id === targetId);
  const changesTotals =
    target && (target.isCalculable !== false) !== (category.isCalculable !== false);

  const onFinish = async (values: ConvertCategoryFormValues) => {
    try {
      const result = await convertCategory({ categoryId: category._id, ...values });
      message.success(
        `${count(result.expenses, 'gasto', 'gastos')} y ${count(result.incomes, 'ingreso', 'ingresos')} ` +
          `con el tag «${result.tag.name}»`
      );
      if (result.budgets > 0) {
        message.info(
          `«${category.name}» conserva ${count(result.budgets, 'presupuesto', 'presupuestos')}`
        );
      }
      onSuccess();
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido convertir la categoría'));
    }
  };

  return (
    <Form<ConvertCategoryFormValues>
      form={form}
      layout="vertical"
      onFinish={onFinish}
      initialValues={{ name: category.name }}
    >
      <Alert
        type="info"
        showIcon
        style={styles.alert}
        title={`Todos los movimientos de «${category.name}» pasarán a la categoría que elijas, con este tag. «${category.name}» quedará desactivada. No se puede deshacer de una vez.`}
      />

      <Form.Item
        name="name"
        label="Nombre del tag"
        extra="Si ya existe un tag con ese nombre, se usará ese."
        rules={[{ required: true, whitespace: true, message: 'Introduce el nombre del tag' }]}
      >
        <Input size="large" maxLength={50} />
      </Form.Item>

      <Form.Item
        name="targetCategoryId"
        label="Pasar los movimientos a"
        extra="Si aún no existe la categoría común (p. ej. «Bodas»), créala antes."
        rules={[{ required: true, message: 'Selecciona una categoría' }]}
      >
        <Select
          size="large"
          showSearch={{ optionFilterProp: 'label' }}
          placeholder="Ej.: Bodas, Viajes"
          options={targets.map((c) => ({ value: c._id, label: c.name }))}
        />
      </Form.Item>

      {changesTotals && (
        <Alert
          type="warning"
          showIcon
          style={styles.alert}
          title={
            target.isCalculable !== false
              ? `«${target.name}» entra en los cálculos y «${category.name}» no: cambiarán los totales de los meses con estos movimientos.`
              : `«${target.name}» no entra en los cálculos y «${category.name}» sí: cambiarán los totales de los meses con estos movimientos.`
          }
        />
      )}

      <Button type="primary" htmlType="submit" size="large" block loading={loading}>
        Convertir en tag
      </Button>
    </Form>
  );
};

const styles = {
  alert: {
    marginBottom: '20px',
  },
};
