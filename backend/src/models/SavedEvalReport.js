import mongoose from 'mongoose';

const SavedEvalReportSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    mode: { type: String, default: 'deterministic_adaptive_eval' },
    totalProfiles: { type: Number, default: 0 },
    passedCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    livePassedCount: { type: Number, default: null },
    snapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const SavedEvalReport =
  mongoose.models.SavedEvalReport || mongoose.model('SavedEvalReport', SavedEvalReportSchema);
