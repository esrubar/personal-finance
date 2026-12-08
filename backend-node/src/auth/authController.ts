import { CookieOptions, Request, Response } from 'express';
import { UserRepository } from '../user/userRepository';
import { createAccessToken } from './authService';

const ACCESS_TOKEN_COOKIE = 'access_token';

/** Opciones comunes al crear y borrar la cookie: deben coincidir para que el navegador la borre. */
const getCookieOptions = (): CookieOptions => {
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  return { path: '/', secure: isProd, sameSite: isProd ? 'none' : 'strict' };
};

export const login = async (req: Request, res: Response) => {
  // Sin cuerpo JSON `req.body` es undefined: se trata como datos vacíos
  const { name, password } = req.body ?? {};
  const user = await UserRepository.login(name, password);

  res
    .cookie(ACCESS_TOKEN_COOKIE, createAccessToken(user), {
      ...getCookieOptions(),
      httpOnly: true,
    })
    .send(user);
};

export const register = async (req: Request, res: Response) => {
  // Sin cuerpo JSON `req.body` es undefined: se trata como datos vacíos
  const { name, password } = req.body ?? {};
  const user = await UserRepository.create(name, password);
  res.send(user);
};

export const logout = (_req: Request, res: Response) => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, getCookieOptions()).json({ message: 'Logout successfully' });
};

export const getMe = async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.status(200).json({ authenticated: true, user: req.user });
};
