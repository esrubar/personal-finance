import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { UserModel } from '../src/user/userModel';
import { INVALID_CREDENTIALS } from '../src/user/userRepository';
import { authCookie } from './helpers';

// El índice único tiene que existir antes de probar los duplicados
beforeAll(() => UserModel.init());

describe('authMiddleware', () => {
  it('responde 401 sin cookie', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token de acceso no proporcionado');
  });

  it('responde 401 con un token firmado con otro secreto', async () => {
    const token = jwt.sign({ name: 'alice' }, 'otro-secreto');

    const res = await request(app).get('/api/auth/me').set('Cookie', `access_token=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token inválido o expirado');
  });

  it('deja pasar con un token válido', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', authCookie());

    expect(res.status).toBe(200);
  });
});

describe('endpoints de prueba', () => {
  it.each([
    ['get', '/test'],
    ['post', '/protected'],
  ] as const)('%s %s ya no existe', async (method, path) => {
    const res = await request(app)[method](path).set('Cookie', authCookie());

    expect(res.status).toBe(404);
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

    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const logout = await agent.post('/logout');
    expect(logout.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('no permite registrar un usuario duplicado: 409', async () => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    const res = await request(app).post('/register').send({ name: 'carol', password: 'otra' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'El nombre de usuario ya existe' });
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('dos registros a la vez con el mismo nombre: solo se crea uno y el otro recibe 409', async () => {
    const send = () => request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    const responses = await Promise.all([send(), send()]);

    expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(responses.find((res) => res.status === 409)?.body).toEqual({
      message: 'El nombre de usuario ya existe',
    });
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it.each([
    ['contraseña incorrecta', { name: 'carol', password: 'mala' }],
    ['usuario inexistente', { name: 'dave', password: 'secreta' }],
    ['nombre que no es texto', { name: { $ne: null }, password: 'secreta' }],
    ['sin datos', {}],
    ['sin cuerpo', undefined],
  ])('login con %s: 401 con el mismo mensaje y sin cookie', async (_case, body) => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    const res = await request(app).post('/login').send(body);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: INVALID_CREDENTIALS });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    [
      'nombre corto',
      { name: 'ab', password: 'secreta' },
      'El nombre de usuario debe tener al menos 3 caracteres',
    ],
    [
      'contraseña corta',
      { name: 'carol', password: 'ab' },
      'La contraseña debe tener al menos 3 caracteres',
    ],
    [
      'nombre que no es texto',
      { name: { $ne: null }, password: 'secreta' },
      'El nombre de usuario debe tener al menos 3 caracteres',
    ],
    ['sin cuerpo', undefined, 'El nombre de usuario debe tener al menos 3 caracteres'],
  ])('registro con %s: 400 y no se guarda', async (_case, body, message) => {
    const res = await request(app).post('/register').send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await UserModel.countDocuments()).toBe(0);
  });
});

describe('errores inesperados en login y registro', () => {
  afterEach(() => void vi.restoreAllMocks());

  it.each(['/login', '/register'])(
    '%s responde 500 genérico sin filtrar el detalle',
    async (url) => {
      // errorMiddleware escribe el error en el log
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(UserModel, 'findOne').mockImplementation(() => {
        throw new Error('detalle interno de la BD');
      });

      const res = await request(app).post(url).send({ name: 'carol', password: 'secreta' });

      expect(res.status).toBe(500);
      expect(res.body).toEqual({ message: 'Error interno del servidor' });
      expect(res.headers['set-cookie']).toBeUndefined();
    },
  );
});

describe('límite de intentos', () => {
  it('login: tras 10 intentos fallidos responde 429, incluso con la contraseña buena', async () => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/login').send({ name: 'carol', password: 'mala' });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app).post('/login').send({ name: 'carol', password: 'secreta' });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      message: 'Demasiados intentos. Vuelve a intentarlo más tarde.',
    });
    expect(blocked.headers['set-cookie']).toBeUndefined();
  });

  it('login: los intentos correctos no cuentan para el límite', async () => {
    await request(app).post('/register').send({ name: 'carol', password: 'secreta' });

    for (let i = 0; i < 11; i++) {
      const res = await request(app).post('/login').send({ name: 'carol', password: 'secreta' });
      expect(res.status).toBe(200);
    }
  });

  it('registro: tras 5 peticiones responde 429', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/register')
        .send({ name: `user${i}`, password: 'secreta' });
      expect(res.status).toBe(200);
    }

    const blocked = await request(app)
      .post('/register')
      .send({ name: 'user5', password: 'secreta' });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      message: 'Demasiados intentos. Vuelve a intentarlo más tarde.',
    });
    expect(await UserModel.countDocuments()).toBe(5);
  });
});

describe('cabeceras de seguridad', () => {
  it('añade las cabeceras de helmet y oculta X-Powered-By', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
