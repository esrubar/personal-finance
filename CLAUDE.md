# Personal Finance App

Aplicación de finanzas personales: gastos, ingresos, categorías, presupuestos por categoría,
proyectos de ahorro, plan mensual e importación de movimientos bancarios desde `.xlsx`.

Monorepo con dos paquetes independientes (cada uno con su propio `package.json` y `yarn.lock`):

- `backend-node/` — API REST con Express 5 + Mongoose (MongoDB) en TypeScript.
- `frontend/` — SPA con React 19 + Vite + Ant Design en TypeScript.

## Comandos

Se usa **yarn** (no npm).

```bash
yarn dev                        # raíz: levanta frontend y backend a la vez (concurrently)

# Backend
yarn --cwd backend-node start   # tsx src/index.ts (puerto NEXT_PUBLIC_PORT, por defecto 3000)
yarn --cwd backend-node format  # prettier

# Frontend
yarn --cwd frontend dev         # Vite en http://localhost:5173
yarn --cwd frontend build       # tsc -b && vite build (sirve como type-check)
yarn --cwd frontend lint        # eslint
yarn --cwd frontend format      # prettier
```

Para trabajar en local con una copia de los datos de prod (MongoDB en Docker), usar
`.claude/skills/run-personal-finance/pull-prod.sh`; las instrucciones están en el `SKILL.md` de esa
carpeta. Reemplaza los datos locales y solo lee de prod.

## Tests

Vitest en ambos paquetes. Para verificar cambios: `yarn --cwd backend-node test` +
`npx tsc --noEmit -p backend-node` en el backend y `yarn --cwd frontend test` +
`yarn --cwd frontend build` en el frontend. CI (`.github/workflows/test.yml`) lo ejecuta en cada
PR a `develop`/`main`.

```bash
yarn test                              # raíz: backend + frontend
yarn test:backend expenseService -t "descuenta"   # filtra por fichero y nombre de test
yarn test:frontend                     # solo frontend
yarn test:coverage                     # cobertura de ambos
yarn test:debug:backend expenseService # pausa al inicio para enganchar un depurador
                                       # (chrome://inspect o JavaScript Debug Terminal)
yarn test:ui:backend                   # interfaz web de Vitest (abre el navegador; puerto 51204)
yarn test:ui:frontend                  # ídem en el puerto 51205 (se pueden abrir las dos a la vez)
```

En cada paquete también existen `test`, `test:watch`, `test:coverage`, `test:debug` y `test:ui`. Los
argumentos extra (fichero, `-t`) solo se aplican bien a los scripts de un único paquete.
`test:ui` va sin timeout (`--test-timeout=0`) para poder parar en breakpoints: lanzado desde una
JavaScript Debug Terminal de VS Code se engancha el depurador; desde una terminal normal, no.

Frontend:

- Config en `frontend/vitest.config.ts` (separada de `vite.config.ts` porque vitest trae su
  propio vite y sus tipos chocan); entorno `jsdom`, `globals: true`.
- `src/test/setup.ts` carga los matchers de `jest-dom` y simula `matchMedia` y `ResizeObserver`
  para Ant Design.
- Se mockea la capa `data/` (para hooks) o los hooks (para componentes/páginas) con `vi.mock`;
  no se hacen peticiones HTTP reales. `message.*` de antd se comprueba con `vi.spyOn`.

Backend:

- Los tests van junto al código: `src/<modulo>/<fichero>.test.ts`. Los de flujo HTTP completo
  van en `backend-node/test/`.
- El backend usa un MongoDB en memoria (`mongodb-memory-server`, replica set para poder usar
  transacciones) que arranca `test/globalSetup.ts`; `test/setup.ts` conecta mongoose y vacía
  las colecciones tras cada test. Nunca se conecta a `MONGODB_URI`.
- Factorías y `authCookie(user)` (cookie JWT para supertest) en `backend-node/test/helpers.ts`.
- Por eso `app.ts` no conecta a la BD: la conexión se hace en `src/index.ts`.
- Un bug conocido que aún no se ha corregido se documenta con `it.fails(...)` y un comentario
  `// BUG: ...`; al corregirlo se quita el `.fails`.

## Variables de entorno

Viven en `.env` (ignorados por git, no leerlos ni commitearlos):

- Backend: `MONGODB_URI`, `JWT_SECRET`, `NEXT_PUBLIC_PORT`, `NODE_ENV`/`VERCEL`, `CORS_ORIGINS`.
- `CORS_ORIGINS`: orígenes del frontend separados por comas (`https://a.app,https://b.app`). Sin
  ella solo se permiten `http://localhost:5173` y `http://localhost:3000`, así que en producción
  (Vercel) es obligatoria. Se lee en `backend-node/src/config/cors.ts`.
- `APP_TIMEZONE` (opcional, por defecto `Europe/Madrid`): zona con la que se decide qué día es
  "hoy" y a qué día corresponde una fecha que llega con hora. Se lee en
  `backend-node/src/config/timezone.ts`.
- Frontend: `VITE_API_URL` (por defecto `http://localhost:3000`).

## Arquitectura del backend (`backend-node/src`)

Organizado por módulo de dominio (`expense/`, `income/`, `category/`, `categoryBudget/`,
`savingProject/`, `savingEntry/`, `monthlyPlan/`, `overview/`, `importTransaction/`, `user/`,
`auth/`, `tag/`). Cada módulo sigue el patrón:

- `<modulo>.ts` — interfaz/tipo de dominio.
- `<modulo>Model.ts` — esquema Mongoose (`mongoose.models.X ?? mongoose.model(...)`).
- `<modulo>DTO.ts` / `<modulo>Mapper.ts` — DTOs y mapeos.
- `<modulo>Service.ts` — lógica de negocio (funciones exportadas, no clases).
- `<modulo>Controller.ts` — handlers finos: leen el usuario con `getCurrentUser(req)`, llaman al service y
  responden.
- `<modulo>Routes.ts` — `Router` de Express; las rutas protegidas usan `authMiddleware`.

Puntos clave:

- `app.ts` registra las rutas bajo `/api/...` y también `/login`, `/register`, `/logout`.
- Autenticación con JWT en la cookie httpOnly `access_token`; `authMiddleware` pone el payload en
  `req.user` (`_id`, `name`, `role`). `roleMiddleware` controla roles.
- El dueño de un documento es `userId` (`_id` del usuario, no su nombre, que puede cambiar). Los
  services reciben un `CurrentUser` (`{ _id, name }`), filtran por `userId: user._id` y comprueban
  la propiedad con `isOwnedBy(doc, user)`. En los aggregate tiene que ser un `ObjectId`: un texto no
  da error, simplemente no encuentra nada.
- Todas las entidades llevan un subdocumento `auditable` (`createdAt`, `updatedAt`, `createdBy`,
  `updatedBy`), solo para auditoría. Al crear, usar `...ownedBy(user)` (añade `userId` y
  `auditable`); al editar, `updateAuditable` o `getAuditableUpdateFields(user.name)`. Están en
  `auditable/auditableService.ts`.
- Los datos anteriores a `userId` se migran con `yarn --cwd backend-node migrate:user-id` (sin
  `--apply` solo informa). En producción: aplicar antes de desplegar, desplegar y volver a aplicar
  con `--drop-old-indexes`. Una entidad nueva con `userId` no necesita migración.
- Los efectos colaterales entre entidades (p. ej. un gasto que descuenta de un proyecto de ahorro)
  se hacen en el service con transacciones de Mongoose (`session.withTransaction`), **no** con
  hooks de Mongoose.
- Paginación y filtros de listados compartidos en `utils/list/`; otros filtros en
  `utils/queryHelper.ts`.
- Las fechas de los movimientos (`transactionDate` de gastos e ingresos, `date` de las
  aportaciones) son días de calendario sin hora: la API las recibe como `AAAA-MM-DD` y las guarda
  a las 00:00 UTC. Meses y rangos se calculan en UTC (`utils/dateUtils.ts`), así que no dependen de
  la zona del servidor; en el frontend se leen con `utils/calendarDay.ts`. Las fechas antiguas se
  migran con `yarn --cwd backend-node migrate:calendar-days` (sin `--apply` solo informa).
- Errores con código HTTP (`NotFoundError`, `ForbiddenError`...) y `errorMiddleware` en `errors/`.

## Arquitectura del frontend (`frontend/src`)

- `api/axios.ts` — instancia de axios (`withCredentials: true`, serializa params con `qs`).
- `data/*DataSource.ts` — llamadas HTTP a la API, una por recurso.
- `hooks/use*.ts` — hooks de lectura (`{ data, loading, error }` con `refreshKey` para recargar) y
  `use*Mutations.ts` para escrituras.
- `models/` — tipos TypeScript que reflejan los DTOs del backend.
- `pages/` — páginas (rutas en `App.tsx`, `PrivateRoute`/`PublicRoute` según sesión).
- `components/` — componentes reutilizables y `MainLayout`; formularios en `components/forms/` y
  filtros en `components/filters/`.
- UI con Ant Design (`antd`) y gráficos con `@ant-design/charts`.

## Convenciones

- Prettier: comillas simples, punto y coma, 2 espacios, `printWidth` 100.
- Al añadir un campo a una entidad, actualizar a la vez: modelo/DTO del backend y
  `frontend/src/models/` correspondiente.
- El identificador de una entidad se llama siempre `_id`, en las respuestas y peticiones de la API, en
  los DTOs y en `frontend/src/models/` (no `id`). Las referencias a otra entidad llevan su nombre
  (`categoryId`, `projectId`); `id` queda para parámetros de rutas y de funciones.
- Mensajes de error de cara al usuario y comentarios en español; nombres de código en inglés.
- Commits cortos en inglés en imperativo (`Fix ...`, `Add ...`, `Update ...`).
- Ramas: `feature/...`, `chore/...`; `develop` es la rama de integración y `main` la de producción.

## Flujo de trabajo con Claude

- **Plan antes de implementar:** antes de escribir o modificar cualquier código, presentar un plan
  (qué se va a cambiar, en qué ficheros y por qué) y esperar a que el usuario lo revise. No aplicar
  ningún cambio hasta que el usuario apruebe el plan de forma explícita; si pide ajustes, rehacer el
  plan y volver a esperar su aprobación.
- No hacer commit ni push sin que el usuario lo pida explícitamente.
- No tocar ficheros `.env` ni exponer secretos (`MONGODB_URI`, `JWT_SECRET`).
