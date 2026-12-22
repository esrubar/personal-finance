import mongoose, { Model, Schema } from 'mongoose';
import { Expense } from './expense';

const ExpenseSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  realAmount: { type: Number, required: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'SavingProject', required: false },
  transactionDate: { type: Date },
  description: { type: String },
  tagIds: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
  tempId: { type: String },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  auditable: {
    type: {
      createdAt: { type: Date, required: true, default: Date.now },
      updatedAt: { type: Date, required: true, default: Date.now },
      createdBy: { type: String, required: true },
      updatedBy: { type: String, required: true },
    },
    required: true,
    _id: false,
  },
});

// Consultas de listado: por usuario y fecha, opcionalmente por categoría
ExpenseSchema.index({ userId: 1, transactionDate: -1, category: 1 });
// Movimientos de un tag
ExpenseSchema.index({ userId: 1, tagIds: 1 });

export const ExpenseModel: Model<Expense> =
  mongoose.models.Expense ?? mongoose.model<Expense>('Expense', ExpenseSchema);
