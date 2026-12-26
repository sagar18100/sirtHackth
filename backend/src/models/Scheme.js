import mongoose from 'mongoose';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_OPERATORS,
  NOT_FOUND_OFFICIAL,
} from '../validation/schemeSchema.js';

const RuleExceptionSubSchema = new mongoose.Schema(
  {
    description: { type: String, required: true },
    descriptionHi: { type: String },
    field: { type: String, required: true, trim: true },
    operator: { type: String, required: true, enum: ALLOWED_OPERATORS },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    overrideValue: { type: mongoose.Schema.Types.Mixed },
    waivesRule: { type: Boolean, default: false },
    sourceUrl: { type: String },
    supportingText: { type: String, required: true },
    lastCheckedDate: { type: String, default: null },
  },
  { _id: false }
);

const RuleSubSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true },
    condition: { type: String },
    operator: { type: String, required: true, enum: ALLOWED_OPERATORS },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    exceptions: { type: [RuleExceptionSubSchema], default: [] },
    quote: { type: String, required: true },
    supportingText: { type: String },
    sourceUrl: { type: String },
    lastCheckedDate: { type: String, default: null },
    labelEn: { type: String },
    labelHi: { type: String },
  },
  { _id: false }
);

const DocumentItemSubSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    nameHi: { type: String },
    requiredWhen: {
      field: { type: String },
      operator: { type: String, enum: ALLOWED_OPERATORS },
      value: { type: mongoose.Schema.Types.Mixed },
    },
    sourceUrl: { type: String, default: NOT_FOUND_OFFICIAL },
    supportingText: { type: String, default: NOT_FOUND_OFFICIAL },
    lastCheckedDate: { type: String, default: null },
  },
  { _id: false }
);

const DeadlineInfoSubSchema = new mongoose.Schema(
  {
    startDate: { type: String, default: NOT_FOUND_OFFICIAL },
    lastDate: { type: String, default: NOT_FOUND_OFFICIAL },
    sourceUrl: { type: String, default: NOT_FOUND_OFFICIAL },
    supportingText: { type: String, default: NOT_FOUND_OFFICIAL },
    lastCheckedDate: { type: String, default: null },
  },
  { _id: false }
);

const CorpusStatusSubSchema = new mongoose.Schema(
  {
    readable: { type: Boolean, default: false },
    lastFetchedAt: { type: String, default: null },
    sourceUrl: { type: String },
    contentType: { type: String, default: null },
    textLength: { type: Number },
    errorType: { type: String, default: null },
    error: { type: String, default: null },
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
    documentItems: { type: [DocumentItemSubSchema], default: [] },
    startDate: { type: String, required: true, default: NOT_FOUND_OFFICIAL },
    lastDate: { type: String, required: true, default: NOT_FOUND_OFFICIAL },
    deadlineInfo: { type: DeadlineInfoSubSchema },
    corpusStatus: { type: CorpusStatusSubSchema },
    lastVerified: { type: Date, default: null },
    verified: { type: Boolean, default: false },
    machineTranslatedHi: { type: Boolean, default: true },
  },
  {
    timestamps: true,
  }
);

export const Scheme = mongoose.models.Scheme || mongoose.model('Scheme', SchemeSchema);
