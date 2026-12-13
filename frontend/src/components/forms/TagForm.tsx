import React from 'react';
import { Button, Form, Input, message, Select, Switch, Tag as AntTag } from 'antd';
import { useCreateTag, useUpdateTag } from '../../hooks/useTagMutations';
import type { Tag, TagColor } from '../../models/tag';
import { DEFAULT_TAG_COLOR, tagColorLabels } from '../../utils/tagColors';
import { getErrorMessage } from '../../utils/toError';

type TagFormValues = Pick<Tag, 'name' | 'color' | 'isEnabled'>;

interface TagFormProps {
  initialData?: Tag;
  onSuccess?: () => void;
}

const colorOptions = (Object.keys(tagColorLabels) as TagColor[]).map((color) => ({
  value: color,
  label: <AntTag color={color}>{tagColorLabels[color]}</AntTag>,
}));

export const TagForm: React.FC<TagFormProps> = ({ initialData, onSuccess }) => {
  const { createTag, loading: creating } = useCreateTag();
  const { updateTag, loading: updating } = useUpdateTag();

  const onFinish = async (values: TagFormValues) => {
    try {
      if (initialData) {
        await updateTag(initialData._id, values);
        message.success('Tag actualizado');
      } else {
        await createTag(values);
        message.success('Tag creado');
      }
      onSuccess?.();
    } catch (err) {
      // Si el nombre está repetido, el backend lo explica
      message.error(getErrorMessage(err, 'No se ha podido guardar el tag'));
    }
  };

  return (
    <Form<TagFormValues>
      layout="vertical"
      onFinish={onFinish}
      initialValues={{
        name: initialData?.name,
        color: initialData?.color ?? DEFAULT_TAG_COLOR,
        isEnabled: initialData?.isEnabled ?? true,
      }}
      style={styles.formContainer}
    >
      <Form.Item
        name="name"
        label="Nombre"
        rules={[{ required: true, whitespace: true, message: 'Introduce el nombre del tag' }]}
      >
        <Input placeholder="Ej.: Oporto, Boda Marta, Reforma cocina" size="large" maxLength={50} />
      </Form.Item>

      <Form.Item name="color" label="Color">
        <Select size="large" options={colorOptions} />
      </Form.Item>

      <Form.Item
        name="isEnabled"
        label="Tag activo"
        valuePropName="checked"
        extra="Los desactivados no se ofrecen en movimientos nuevos, pero siguen en los que ya los tienen."
      >
        <Switch checkedChildren="SÍ" unCheckedChildren="NO" />
      </Form.Item>

      <Form.Item style={styles.actionFormItem}>
        <Button
          type="primary"
          htmlType="submit"
          size="large"
          block
          loading={creating || updating}
          style={styles.submitButton}
        >
          {initialData ? 'Guardar cambios' : 'Añadir tag'}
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
  actionFormItem: {
    marginBottom: 0,
  },
  submitButton: {
    fontWeight: 600,
    borderRadius: '6px',
    height: '40px',
  },
};
