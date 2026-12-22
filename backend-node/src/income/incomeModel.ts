import mongoose, { Model, Schema } from 'mongoose';
import { Income } from './income';

const IncomeSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  transactionDate: { type: Date },
  description: { type: String },
  tagIds: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
  linkedExpenseId: { type: Schema.Types.ObjectId, ref: 'Expense', required: false },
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
IncomeSchema.index({ userId: 1, transactionDate: -1, category: 1 });
// Movimientos de un tag
IncomeSchema.index({ userId: 1, tagIds: 1 });

export const IncomeModel: Model<Income> =
  mongoose.models.Income ?? mongoose.model<Income>('Income', IncomeSchema);
