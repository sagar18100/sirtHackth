import { z } from 'zod';

export const ALLOWED_CATEGORIES = ['Students', 'Farmers', 'Women'];

export const ALLOWED_OPERATORS = [
  'eq',
  'neq',
  'lte',
  'gte',
  'lt',
  'gt',
  'in',
  'not_in',
  'boolean',
];

// Sensitive PII fields that the agent must NEVER ask for in rules or questions
export const FORBIDDEN_PII_FIELDS = [
  'aadhaar',
  'aadhar',
  'aadhaarnumber',
  'aadhaar_number',
  'pan',
  'pannumber',
  'pan_number',
  'bankaccount',
  'bank_account',
  'accountnumber',
  'account_number',
  'ifsc',
];

export function isForbiddenPiiField(fieldName) {
  const normalized = String(fieldName || '')
    .toLowerCase()
    .replace(/[\s-]/g, '');
  return FORBIDDEN_PII_FIELDS.some(
    (blocked) => normalized === blocked || normalized.includes(blocked)
  );
}

export const RuleValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
]);

export const RuleSchema = z.object({
  field: z
    .string()
    .min(1, 'Rule field is required')
    .refine((val) => !isForbiddenPiiField(val), {
      message: 'Rule field must never ask for Aadhaar, PAN, or bank numbers',
    }),
  operator: z.enum(ALLOWED_OPERATORS),
  value: RuleValueSchema,
  quote: z.string().min(1, 'Supporting quote (or "Not found") is required'),
  labelEn: z.string().optional(),
  labelHi: z.string().optional(),
});

export const SchemeSeedSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  nameHi: z.string().min(1),
  category: z.enum(ALLOWED_CATEGORIES),
  officialUrl: z.string().url(),
  portalUrl: z.union([z.string().url(), z.literal('Not found')]).default('Not found'),
  sourceLanguage: z.enum(['en', 'hi']).default('en'),
  rules: z.array(RuleSchema).min(1, 'At least one eligibility rule is required'),
  benefits: z.string().min(1),
  benefitsHi: z.string().min(1),
  documents: z.array(z.string().min(1)).min(1),
  documentsHi: z.array(z.string().min(1)).min(1),
  startDate: z.string().min(1),
  lastDate: z.string().min(1),
  lastVerified: z.union([z.string().datetime(), z.date(), z.null()]).default(null),
  verified: z.boolean().default(false),
  machineTranslatedHi: z.boolean().default(true),
});

export const SchemeSeedListSchema = z.array(SchemeSeedSchema).min(1);
