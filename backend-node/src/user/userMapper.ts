import { MinimalUser, UserAuthProjection } from './user';

export function toMinimalUser(user: UserAuthProjection): MinimalUser {
  return {
    _id: user._id.toString(),
    name: user.name,
    role: user.role,
  };
}
