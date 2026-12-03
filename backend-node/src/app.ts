import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import cookieParser from 'cookie-parser';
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
import { errorMiddleware } from './utils/list/httpError';

config();

export const app = express();

// Middleware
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

// Ruta de ejemplo
app.get('/test', (req: any, res: any) => {
  res.json({ message: 'CORS configurado correctamente!' });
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
