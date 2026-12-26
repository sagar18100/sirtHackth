import mongoose from 'mongoose';
import { ALLOWED_CATEGORIES, ALLOWED_OPERATORS } from '../validation/schemeSchema.js';

const RuleSubSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true },
    operator: { type: String, required: true, enum: ALLOWED_OPERATORS },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    quote: { type: String, required: true },
    labelEn: { type: String },
    labelHi: { type: String },
  },
  { _id: false }
);

const SchemeSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, required: true, trim: true },
    category: { type: String, required: true, enum: ALLOWED_CATEGORIES, index: true },
    officialUrl: { type: String, required: true, trim: true },
    portalUrl: { type: String, trim: true },
    sourceLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    rules: { type: [RuleSubSchema], required: true },
    benefits: { type: String, required: true },
    benefitsHi: { type: String, required: true },
    documents: { type: [String], required: true },
    documentsHi: { type: [String], required: true },
    startDate: { type: String, required: true, default: 'Not found' },
    lastDate: { type: String, required: true, default: 'Not found' },
    lastVerified: { type: Date, default: null },
    verified: { type: Boolean, default: false },
    machineTranslatedHi: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
);

export const Scheme = mongoose.models.Scheme || mongoose.model('Scheme', SchemeSchema);
