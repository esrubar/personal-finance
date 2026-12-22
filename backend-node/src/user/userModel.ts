import mongoose, { Model } from 'mongoose';
import { User, UserRole } from './user';

// Schema
const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: Object.values(UserRole),
      default: UserRole.USER,
    },
    auditable: {
      type: {
        createdAt: { type: Date, required: true, default: Date.now },
        updatedAt: { type: Date, required: true, default: Date.now },
        createdBy: { type: String, required: true },
        updatedBy: { type: String, required: true },
      },
    },
  },
  {
    // El hash de la contraseña nunca sale en las respuestas de la API (`res.json`/`res.send`)
    toJSON: {
      transform: (_doc, ret: { password?: string }) => {
        delete ret.password;
        return ret;
      },
    },
  },
);

// El nombre identifica al usuario al entrar: no puede repetirse. Si se repite, MongoDB lanza un error
// de clave duplicada que se traduce a 409.
UserSchema.index({ name: 1 }, { unique: true });

// Model (hot-reload safe)
export const UserModel: Model<User> =
  mongoose.models.User ?? mongoose.model<User>('User', UserSchema);
