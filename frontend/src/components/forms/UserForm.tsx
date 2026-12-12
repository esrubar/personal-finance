import React, { useEffect } from 'react';
import { Form, Input, Button, message } from 'antd';
import { useRegister } from '../../hooks/useRegister';
import { useUpdateUser } from '../../hooks/useUserMutations';
import type { User } from '../../models/user';
import { getErrorMessage } from '../../utils/toError';

interface UserFormValues {
  name: string;
  password: string;
}

interface UserFormProps {
  initialData?: User;
  onSuccess?: () => void;
}

export const UserForm: React.FC<UserFormProps> = ({ initialData, onSuccess }) => {
  const [form] = Form.useForm<UserFormValues>();
  const { register } = useRegister();
  const { updateUser } = useUpdateUser();

  // Sync initial data when editing
  useEffect(() => {
    if (initialData) {
      form.setFieldsValue({
        name: initialData.name,
      });
    } else {
      form.resetFields();
    }
  }, [initialData, form]);

  const onFinish = async (values: UserFormValues) => {
    try {
      if (initialData && initialData._id) {
        // Update logic
        await updateUser(initialData._id, { ...initialData, name: values.name });
        message.success('Usuario actualizado');
      } else {
        // Registration logic
        await register(values);
        message.success('Usuario creado');
      }

      if (onSuccess) onSuccess();
    } catch (err) {
      message.error(getErrorMessage(err, 'No se ha podido guardar el usuario'));
    }
  };

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ name: '' }}>
      <Form.Item
        name="name"
        label="Nombre"
        rules={[{ required: true, message: 'Introduce el nombre' }]}
      >
        <Input placeholder="Nombre de usuario" />
      </Form.Item>

      {/* Only show and require password field when creating a new user */}
      {!initialData && (
        <Form.Item
          name="password"
          label="Contraseña"
          rules={[{ required: true, message: 'Introduce una contraseña' }]}
        >
          <Input.Password placeholder="Contraseña segura" />
        </Form.Item>
      )}

      <Form.Item style={{ marginTop: 24 }}>
        <Button type="primary" htmlType="submit" block>
          {initialData ? 'Guardar cambios' : 'Añadir usuario'}
        </Button>
      </Form.Item>
    </Form>
  );
};
