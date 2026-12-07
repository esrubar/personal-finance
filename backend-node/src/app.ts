import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import connectDB from './config/db';
import authRoutes, { sessionRoutes } from './auth/authRoutes';
import userRoutes from './user/userRoutes';
import expenseRoutes from './expense/expenseRoutes';
import categoryRoutes from './category/categoryRoutes';
import savingProjectRoutes from './savingProject/savingProjectRoutes';
import categoryBudgetRoutes from './categoryBudget/categoryBudgetRoutes';
import incomeRoutes from './income/incomeRoutes';
import importTransactionRoutes from './importTransaction/importTransactionRoutes';
import savingEntryRoutes from './savingEntry/savingEntryRoutes';
import overviewRoutes from './overview/overviewRoutes';
import monthlyPlanRoutes from './monthlyPlan/monthlyPlanRoutes';
import { errorMiddleware } from './errors/httpError';

config();

export const app = express();

// En Vercel la app va detrás de un proxy: sin esto todas las peticiones parecerían venir de la
// misma IP y el límite de intentos de login las bloquearía a todas a la vez.
if (process.env.VERCEL) app.set('trust proxy', 1);

// Middleware
// El frontend está en otro dominio, así que las respuestas deben poder leerse desde otro origen
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json());
app.use(cookieParser());

const corsOptions = {
  origin: [
    'https://personal-finance-app-coral.vercel.app',
    'https://personal-finance-frontend-six.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173',
  ],
  methods: 'GET,POST,PUT,DELETE,OPTIONS',
  allowedHeaders: 'Content-Type,Authorization',
  credentials: true,
};

app.use(cors(corsOptions));

// Asegura la conexión a MongoDB antes de atender cada petición. Necesario en Vercel, donde la
// entrada es este fichero y no index.ts; si ya hay conexión (local o tests) no hace nada.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// Rutas
app.use(sessionRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/saving-projects', savingProjectRoutes);
app.use('/api/categoryBudgets', categoryBudgetRoutes);
app.use('/api/incomes', incomeRoutes);
app.use('/api/import-transactions', importTransactionRoutes);
app.use('/api/saving-entries', savingEntryRoutes);
app.use('/api/resume', overviewRoutes);
app.use('/api/monthlyPlan', monthlyPlanRoutes);

// Siempre el último: convierte los errores en respuestas JSON
app.use(errorMiddleware);

export default app;
