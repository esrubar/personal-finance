import mongoose, { Schema, Model } from 'mongoose';
import { DEFAULT_TAG_COLOR, Tag, TAG_COLORS } from './tag';

const TagSchema = new Schema<Tag>(
  {
    name: { type: String, required: true },
    nameKey: { type: String, required: true },
    color: { type: String, enum: TAG_COLORS, required: true, default: DEFAULT_TAG_COLOR },
    isEnabled: { type: Boolean, required: true, default: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    auditable: {
      createdAt: { type: Date, required: true, default: Date.now },
      updatedAt: { type: Date, required: true, default: Date.now },
      createdBy: { type: String, required: true },
      updatedBy: { type: String, required: true },
    },
  },
  {
    // `nameKey` es interno: no sale en las respuestas de la API
    toJSON: {
      transform: (_doc, ret: { nameKey?: string }) => {
        delete ret.nameKey;
        return ret;
      },
    },
  },
);

// Un usuario no puede tener dos tags con el mismo nombre
TagSchema.index({ userId: 1, nameKey: 1 }, { unique: true });

export const TagModel: Model<Tag> = mongoose.models.Tag ?? mongoose.model<Tag>('Tag', TagSchema);
