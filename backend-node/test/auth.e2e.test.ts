import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { UserModel } from '../src/user/userModel';
import { authCookie } from './helpers';

describe('authMiddleware', () => {
  it('responde 401 sin cookie', async () => {
    const res = await request(app).post('/protected');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token de acceso no proporcionado');
  });

  it('responde 401 con un token firmado con otro secreto', async () => {
    const token = jwt.sign({ name: 'alice' }, 'otro-secreto');

    const res = await request(app).post('/protected').set('Cookie', `access_token=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token inválido o expirado');
  });

  it('deja pasar con un token válido', async () => {
    const res = await request(app).post('/protected').set('Cookie', authCookie());

    expect(res.status).toBe(200);
  });
});

describe('registro, login y logout', () => {
  it('flujo completo con cookie httpOnly', async () => {
    const register = await request(app)
      .post('/register')
      .send({ name: 'carol', password: 'secreta' });
    expect(register.status).toBe(200);

    const stored = await UserModel.findOne({ name: 'carol' }).lean();
    expect(stored?.password).not.toBe('secreta');

    const agent = request.agent(app);
    const login = await agent.post('/login').send({ name: 'carol', password: 'secreta' });
    expect(login.status).toBe(200);
    expect(login.body).toMatchObject({ name: 'carol' });
    expect(login.body.password).toBeUndefined();
    expect(login.headers['set-cookie'][0]).toMatch(/access_token=.+; .*HttpOnly/);

    expect((await agent.post('/protected')).status).toBe(200);

    const logout = await agent.post('/logout');
    expect(logout.status).toBe(200);
    expect((await agent.post('/protected')).status).toBe(401);
  });

  it('no permite registrar un usuario duplicado', async () => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    const res = await request(app).post('/register').send({ name: 'carol', password: 'otra' });

    expect(res.status).toBe(400);
    expect(res.text).toBe('user already exists');
  });

  it('responde 401 con una contraseña incorrecta', async () => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    const res = await request(app).post('/login').send({ name: 'carol', password: 'mala' });

    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
