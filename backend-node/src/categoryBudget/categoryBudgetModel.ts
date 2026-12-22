import mongoose, { Model, Schema } from 'mongoose';
import { CategoryBudget } from './categoryBudget';

// Schema
const CategoryBudgetSchema = new mongoose.Schema({
  categoryId: { type: String, required: true },
  month: { type: Number, required: true },
  year: { type: Number, required: true },
  budgetAmount: { type: Number, required: true },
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

// Un único presupuesto por usuario, categoría y mes. Si se repite, MongoDB lanza un error de clave
// duplicada que el service traduce a 409.
CategoryBudgetSchema.index({ userId: 1, categoryId: 1, year: 1, month: 1 }, { unique: true });

// Model (hot-reload safe)
export const CategoryBudgetModel: Model<CategoryBudget> =
  mongoose.models.CategoryBudget ??
  mongoose.model<CategoryBudget>('CategoryBudget', CategoryBudgetSchema);
