import bcrypt from 'bcrypt';
import { createAuditable } from '../auditable/auditableService';
import { BadRequestError, ConflictError, UnauthorizedError } from '../errors/errors';
import { toMinimalUser } from './userMapper';
import { UserModel } from './userModel';
import { MinimalUser, UserAuthProjection, UserDocument } from './user';

/** Mensaje único de login fallido: no distingue usuario inexistente de contraseña incorrecta. */
export const INVALID_CREDENTIALS = 'Usuario o contraseña incorrectos';

let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('dummy-password', 10));

export class UserRepository {
  static async create(name: unknown, password: unknown): Promise<UserDocument> {
    Validation.username(name);
    Validation.password(password);

    const user: UserDocument | null = await UserModel.findOne({ name });
    if (user) throw new ConflictError('El nombre de usuario ya existe');

    const hashPassword = await bcrypt.hash(password, 10);

    return await UserModel.create({
      name,
      password: hashPassword,
      auditable: createAuditable(),
    });
  }

  static async login(name: unknown, password: unknown): Promise<MinimalUser> {
    if (typeof name !== 'string' || typeof password !== 'string') {
      throw new UnauthorizedError(INVALID_CREDENTIALS);
    }

    const user: UserAuthProjection | null = await UserModel.findOne({ name })
      .select('_id name password role')
      .lean();

    // Si el usuario no existe se compara igualmente con un hash ficticio, para que el tiempo de
    // respuesta no revele qué usuarios existen.
    const isValid = await bcrypt.compare(password, user?.password ?? (await getDummyHash()));
    if (!user || !isValid) throw new UnauthorizedError(INVALID_CREDENTIALS);

    return toMinimalUser(user);
  }
}

class Validation {
  static username(name: unknown): asserts name is string {
    if (typeof name !== 'string' || name.length < 3) {
      throw new BadRequestError('El nombre de usuario debe tener al menos 3 caracteres');
    }
  }

  static password(password: unknown): asserts password is string {
    if (typeof password !== 'string' || password.length < 3) {
      throw new BadRequestError('La contraseña debe tener al menos 3 caracteres');
    }
  }
}
