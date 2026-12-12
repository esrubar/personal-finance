import React, { useEffect } from 'react';
import { Form, Input, Button, message, Select, Divider, Row, Col, Radio } from 'antd';
import {
  useCreateSavingProject,
  useUpdateSavingProject,
} from '../../hooks/useSavingProjectMutations';
import type { SavingProject } from '../../models/savingProject';
import { getErrorMessage } from '../../utils/toError';
import { savingProjectKindLabels } from '../../utils/savingProjectKind';
import { savingProjectStatusLabels } from '../../utils/savingProjectStatus';
import { AmountInput } from '../AmountInput';

type SavingProjectFormValues = Pick<SavingProject, 'name' | 'amount' | 'goal' | 'status' | 'kind'>;

interface SavingProjectFormProps {
  initialData?: SavingProject;
  onSuccess?: () => void;
}

const SavingProjectForm: React.FC<SavingProjectFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<SavingProjectFormValues>();
  const { createSavingProject } = useCreateSavingProject();
  const { updateSavingProject } = useUpdateSavingProject();

  useEffect(() => {
    if (initialData) {
      form.setFieldsValue(initialData);
    } else {
      form.resetFields();
    }
  }, [initialData, form]);

  const onFinish = async (values: SavingProjectFormValues) => {
    try {
      if (initialData && initialData._id) {
        await updateSavingProject(initialData._id, { ...initialData, ...values });
        message.success('Proyecto actualizado');
      } else {
        await createSavingProject(values as SavingProject);
        message.success('Proyecto creado');
      }

      if (onSuccess) onSuccess();
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido guardar el proyecto'));
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={onFinish}
      initialValues={{ amount: 0, status: 'active', kind: 'saving', ...initialData }}
      style={styles.formContainer}
    >
      <Form.Item
        name="name"
        label="Nombre"
        rules={[
          {
            required: true,
            message: 'Introduce un nombre (ej.: coche nuevo, fondo de emergencia)',
          },
        ]}
      >
        <Input placeholder="¿Para qué es el dinero?" size="large" />
      </Form.Item>

      <Form.Item
        name="kind"
        label="Tipo"
        extra="Ahorro: dinero que podrías no gastar (un viaje, muebles...). Fondo para gastos: dinero apartado para facturas que ya tienes pero que no pagas todos los meses (luz, agua...). Lo que aportas a un fondo para gastos no cuenta como ahorro."
      >
        <Radio.Group
          optionType="button"
          buttonStyle="solid"
          options={[
            { value: 'saving', label: savingProjectKindLabels.saving },
            { value: 'provision', label: savingProjectKindLabels.provision },
          ]}
        />
      </Form.Item>

      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="amount"
            label="Saldo inicial"
            rules={[{ required: true, message: 'Introduce el saldo inicial' }]}
          >
            <AmountInput style={styles.fullWidth} placeholder="0,00" min={0} size="large" />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="goal" label="Objetivo (opcional)">
            <AmountInput style={styles.fullWidth} placeholder="Ej.: 3000" min={0} size="large" />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item
        name="status"
        label="Estado"
        rules={[{ required: true, message: 'Selecciona un estado' }]}
      >
        <Select
          placeholder="Selecciona un estado"
          size="large"
          options={[
            { value: 'active', label: savingProjectStatusLabels.active },
            { value: 'paused', label: savingProjectStatusLabels.paused },
            { value: 'completed', label: savingProjectStatusLabels.completed },
          ]}
        />
      </Form.Item>

      <Divider style={styles.divider} />

      <Form.Item style={styles.actionFormItem}>
        <Button type="primary" htmlType="submit" block size="large" style={styles.submitButton}>
          {initialData ? 'Guardar cambios' : 'Añadir proyecto'}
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

export default SavingProjectForm;
