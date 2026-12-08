import { config } from 'dotenv';
import app from './app';
import connectDB from './config/db';

config();

// Conectar a la base de datos (fuera de app.ts para poder importar app en los tests)
connectDB().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

const PORT = process.env.NEXT_PUBLIC_PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
