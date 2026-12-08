import { UserModel } from './userModel';

export const getUsers = async () => await UserModel.find().sort({ name: 1 });
export const getUserById = async (id: string) => await UserModel.findById(id);

/** Actualiza los datos del usuario. La contraseña no se cambia por aquí: se ignora si llega. */
export const updateUser = async (id: string, data: Record<string, unknown>) => {
  const { password: _password, ...changes } = data;
  return await UserModel.findByIdAndUpdate(id, changes, { new: true });
};

export const deleteUser = async (id: string) => await UserModel.findByIdAndDelete(id);
