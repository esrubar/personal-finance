import mongoose, { Model, Schema } from 'mongoose';
import { today } from '../utils/dateUtils';
import { SavingEntry } from './savingEntry';

const SavingEntrySchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  note: { type: String, required: false },
  projectId: { type: Schema.Types.ObjectId, ref: 'SavingProject', required: true },
  // Día de calendario (00:00 UTC); por defecto, hoy en la zona horaria de la app
  date: { type: Date, required: true, default: () => today() },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  auditable: {
    type: {
      createdAt: { type: Date, required: true, default: Date.now },
      updatedAt: { type: Date, required: true, default: Date.now },
      createdBy: { type: String, required: true },
      updatedBy: { type: String, required: true },
    },
  },
});

// Aportaciones de un usuario por fecha (totales del mes) y por nota (plan del mes)
SavingEntrySchema.index({ userId: 1, date: -1 });
SavingEntrySchema.index({ userId: 1, note: 1 });

export const SavingEntryModel: Model<SavingEntry> =
  mongoose.models.SavingEntry ?? mongoose.model<SavingEntry>('SavingEntry', SavingEntrySchema);
