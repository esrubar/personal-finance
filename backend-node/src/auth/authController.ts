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
  const { name, password } = req.body;
  try {
    const user = await UserRepository.login(name, password);
    if (!user) return res.status(401).json({});

    res
      .cookie(ACCESS_TOKEN_COOKIE, createAccessToken(user), {
        ...getCookieOptions(),
        httpOnly: true,
      })
      .send(user);
  } catch (error: any) {
    res.status(401).send(error.message);
  }
};

export const register = async (req: Request, res: Response) => {
  const { name, password } = req.body;
  try {
    const user = await UserRepository.create(name, password);
    res.send(user);
  } catch (error: any) {
    res.status(400).send(error.message);
  }
};

export const logout = (_req: Request, res: Response) => {
  res.clearCookie(ACCESS_TOKEN_COOKIE, getCookieOptions()).json({ message: 'Logout successfully' });
};

export const checkProtected = (_req: Request, res: Response) => {
  res.status(200).send('Perfect');
};

export const getMe = async (req: any, res: any) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.status(200).json({ authenticated: true, user: req.user });
};
