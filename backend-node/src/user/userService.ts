import { UserModel } from './userModel';
import { toUserConflict } from './userRepository';

export const getUsers = async () => await UserModel.find().sort({ name: 1 });
export const getUserById = async (id: string) => await UserModel.findById(id);

/**
 * Actualiza los datos del usuario. La contraseña no se cambia por aquí: se ignora si llega. Si el
 * nombre ya es de otro usuario, lanza `ConflictError` (409).
 */
export const updateUser = async (id: string, data: Record<string, unknown>) => {
  const { password: _password, ...changes } = data;
  try {
    return await UserModel.findByIdAndUpdate(id, changes, { new: true });
  } catch (err) {
    throw toUserConflict(err);
  }
};

export const deleteUser = async (id: string) => await UserModel.findByIdAndDelete(id);
