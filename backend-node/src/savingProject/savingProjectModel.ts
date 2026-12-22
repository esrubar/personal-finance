import mongoose, { Model, Schema } from 'mongoose';
import { SAVING_PROJECT_KINDS, SavingProject } from './savingProject';

const SavingsProjectSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  goal: { type: Number, required: false },
  name: { type: String, required: true },
  status: { type: String, required: true },
  kind: { type: String, enum: SAVING_PROJECT_KINDS, required: true, default: 'saving' },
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

export const SavingProjectModel: Model<SavingProject> =
  mongoose.models.SavingProject ??
  mongoose.model<SavingProject>('SavingProject', SavingsProjectSchema);
