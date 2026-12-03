import { Schema, model, Document, Types } from 'mongoose';

export interface IPlayerNameMapping extends Document {
  sourceName: string; // normalized lowercase key without punctuation
  rawSourceName: string; // display form e.g. "M Darshan"
  targetName: string; // mapped real name e.g. "Sanju Samson"
  teamTag?: string; // e.g. "CSK", "WCC2", "Custom"
  isDefault?: boolean;
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlayerNameMappingSchema = new Schema<IPlayerNameMapping>(
  {
    sourceName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    rawSourceName: {
      type: String,
      required: true,
      trim: true,
    },
    targetName: {
      type: String,
      required: true,
      trim: true,
    },
    teamTag: {
      type: String,
      default: 'Custom',
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

PlayerNameMappingSchema.index({ sourceName: 1, createdBy: 1 }, { unique: true });

export const PlayerNameMapping = model<IPlayerNameMapping>(
  'PlayerNameMapping',
  PlayerNameMappingSchema
);
