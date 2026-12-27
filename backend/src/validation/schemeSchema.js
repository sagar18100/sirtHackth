import { z } from 'zod';

export const NOT_FOUND_OFFICIAL = 'Not found in official source';

export const ALLOWED_CATEGORIES = ['Students', 'Farmers', 'Women', 'PwD'];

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

export const RuleExceptionSchema = z.object({
  description: z.string().min(1),
  descriptionHi: z.string().optional(),
  field: z
    .string()
    .min(1)
    .refine((val) => !isForbiddenPiiField(val), {
      message: 'Exception field must never ask for Aadhaar, PAN, or bank numbers',
    }),
  operator: z.enum(ALLOWED_OPERATORS),
  value: RuleValueSchema,
  overrideValue: RuleValueSchema.optional(),
  waivesRule: z.boolean().optional(),
  sourceUrl: z.string().url().optional(),
  supportingText: z.string().min(1),
  lastCheckedDate: z.string().nullable().optional(),
});

export const RuleSchema = z.object({
  field: z
    .string()
    .min(1, 'Rule field is required')
    .refine((val) => !isForbiddenPiiField(val), {
      message: 'Rule field must never ask for Aadhaar, PAN, or bank numbers',
    }),
  condition: z.string().optional(),
  operator: z.enum(ALLOWED_OPERATORS),
  value: RuleValueSchema,
  exceptions: z.array(RuleExceptionSchema).default([]),
  quote: z.string().min(1, 'Supporting quote (or "Not found in official source") is required'),
  supportingText: z.string().optional(),
  sourceUrl: z.string().url().optional(),
  lastCheckedDate: z.string().nullable().optional(),
  labelEn: z.string().optional(),
  labelHi: z.string().optional(),
});

export const DocumentRequirementSchema = z.object({
  name: z.string().min(1),
  nameHi: z.string().optional(),
  requiredWhen: z
    .object({
      field: z.string().min(1),
      operator: z.enum(ALLOWED_OPERATORS),
      value: RuleValueSchema,
    })
    .optional(),
  sourceUrl: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  supportingText: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  lastCheckedDate: z.string().nullable().default(null),
});

export const DeadlineInfoSchema = z.object({
  startDate: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  lastDate: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  sourceUrl: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  supportingText: z.string().min(1).default(NOT_FOUND_OFFICIAL),
  lastCheckedDate: z.string().nullable().default(null),
});

export const CorpusStatusSchema = z.object({
  readable: z.boolean().default(false),
  lastFetchedAt: z.string().nullable().default(null),
  sourceUrl: z.string().optional(),
  contentType: z.string().nullable().optional(),
  textLength: z.number().optional(),
  errorType: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
});

export const SchemeSeedSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  nameHi: z.string().min(1),
  category: z.enum(ALLOWED_CATEGORIES),
  officialUrl: z.string().url(),
  portalUrl: z
    .union([z.string().url(), z.literal('Not found'), z.literal(NOT_FOUND_OFFICIAL)])
    .default(NOT_FOUND_OFFICIAL),
  sourceLanguage: z.enum(['en', 'hi']).default('en'),
  rules: z.array(RuleSchema).min(1, 'At least one eligibility rule is required'),
  benefits: z.string().min(1),
  benefitsHi: z.string().min(1),
  documents: z.array(z.string().min(1)).min(1),
  documentsHi: z.array(z.string().min(1)).min(1),
  documentItems: z.array(DocumentRequirementSchema).default([]),
  startDate: z.string().min(1),
  lastDate: z.string().min(1),
  deadlineInfo: DeadlineInfoSchema.optional(),
  corpusStatus: CorpusStatusSchema.optional(),
  lastVerified: z.union([z.string().datetime(), z.date(), z.null()]).default(null),
  verified: z.boolean().default(false),
  machineTranslatedHi: z.boolean().default(true),
});

export const SchemeSeedListSchema = z.array(SchemeSeedSchema).min(1);
