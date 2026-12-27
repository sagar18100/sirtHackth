import mongoose from 'mongoose';

const SavedChecklistSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    schemeSlug: { type: String, required: true, trim: true },
    schemeName: { type: String, required: true, trim: true },
    verdict: { type: String, required: true, default: 'Cannot Determine' },
    approved: { type: Boolean, default: false },
    approvedAt: { type: String, default: null },
    completedCount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    startDate: { type: String, default: 'Not found in official source' },
    lastDate: { type: String, default: 'Not found in official source' },
    officialUrl: { type: String, default: '' },
    portalUrl: { type: String, default: '' },
    items: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

export const SavedChecklist =
  mongoose.models.SavedChecklist || mongoose.model('SavedChecklist', SavedChecklistSchema);
