import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app';
import { authCookie, testUser } from '../../test/helpers';
import { UserRole } from './user';
import { UserModel } from './userModel';
import { UserRepository } from './userRepository';

const admin = authCookie(testUser('admin'), UserRole.ADMIN);

// El índice único tiene que existir antes de probar los duplicados
beforeAll(() => UserModel.init());

describe('/api/users', () => {
  let id: string;

  beforeEach(async () => {
    id = (await UserRepository.create('carol', 'secreta'))._id.toString();
  });

  const storedPassword = async () => (await UserModel.findById(id).lean())?.password;

  it('el listado y el detalle no incluyen la contraseña', async () => {
    const list = await request(app).get('/api/users').set('Cookie', admin);
    const detail = await request(app).get(`/api/users/${id}`).set('Cookie', admin);

    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ _id: id, name: 'carol', role: 'user' });
    expect(list.body[0]).not.toHaveProperty('password');
    expect(detail.body).toMatchObject({ _id: id, name: 'carol' });
    expect(detail.body).not.toHaveProperty('password');
  });

  it('el registro no devuelve la contraseña', async () => {
    const res = await request(app).post('/register').send({ name: 'dave', password: 'secreta' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('dave');
    expect(res.body).not.toHaveProperty('password');
  });

  it('editar el nombre mantiene la contraseña y se puede seguir entrando', async () => {
    const before = await storedPassword();
    const { body: user } = await request(app).get(`/api/users/${id}`).set('Cookie', admin);

    const res = await request(app)
      .put(`/api/users/${id}`)
      .set('Cookie', admin)
      .send({ ...user, name: 'carolina' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('carolina');
    expect(res.body).not.toHaveProperty('password');
    expect(await storedPassword()).toBe(before);
    const login = await request(app).post('/login').send({ name: 'carolina', password: 'secreta' });
    expect(login.status).toBe(200);
  });

  it('no permite cambiar el nombre por el de otro usuario: 409', async () => {
    await UserRepository.create('dave', 'secreta');

    const res = await request(app)
      .put(`/api/users/${id}`)
      .set('Cookie', admin)
      .send({ name: 'dave' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'El nombre de usuario ya existe' });
    expect((await UserModel.findById(id).lean())?.name).toBe('carol');
  });

  it('guardar sin cambiar el nombre no da conflicto', async () => {
    const res = await request(app)
      .put(`/api/users/${id}`)
      .set('Cookie', admin)
      .send({ name: 'carol' });

    expect(res.status).toBe(200);
  });

  it('ignora la contraseña que llegue al editar', async () => {
    const before = await storedPassword();

    await request(app)
      .put(`/api/users/${id}`)
      .set('Cookie', admin)
      .send({ name: 'carol', password: 'otra' });

    expect(await storedPassword()).toBe(before);
  });

  it('no permite crear usuarios: solo se crean con /register, que cifra la contraseña', async () => {
    const res = await request(app)
      .post('/api/users')
      .set('Cookie', admin)
      .send({ name: 'dave', password: 'secreta' });

    expect(res.status).toBe(404);
    expect(await UserModel.countDocuments({ name: 'dave' })).toBe(0);
  });

  it('solo puede acceder un administrador', async () => {
    const res = await request(app)
      .get('/api/users')
      .set('Cookie', authCookie(testUser('carol')));

    expect(res.status).toBe(403);
  });
});
