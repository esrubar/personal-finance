import mongoose, { connect } from 'mongoose';
import { config } from 'dotenv';

config();

// Promesa de conexión cacheada: en serverless (Vercel) cada invocación puede reutilizar la
// conexión ya abierta en lugar de abrir una nueva.
let connecting: Promise<typeof mongoose> | null = null;

const connectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState === 1) return;

  if (!connecting) {
    const uri = process.env.MONGODB_URI ?? '';
    //mongoose.set('debug', true);
    connecting = connect(uri)
      .then((m) => {
        console.log('MongoDB Connected');
        return m;
      })
      .catch((err) => {
        // Limpiar la caché para que la siguiente petición vuelva a intentarlo
        connecting = null;
        throw err;
      });
  }

  await connecting;
};

export default connectDB;
