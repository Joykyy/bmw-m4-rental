import { z } from "zod";

/**
 * Admin-editable business configuration. Stored in the `settings` table (one
 * row per section, jsonb value) and validated on read and write. The defaults
 * below are the launch parameters from the business brief. Anything marked
 * `confirm` must be checked with an accountant, broker or lawyer before launch.
 */

const bilingual = z.object({ fr: z.string().default(""), en: z.string().default("") });
export type Bilingual = z.infer<typeof bilingual>;

export const businessSchema = z.object({
  name: z.string().default(""),
  legalName: z.string().default(""),
  phone: z.string().default(""),
  email: z.string().default(""),
  addressLine: z.string().default(""),
  city: z.string().default("Montréal"),
  province: z.string().default("QC"),
  postalCode: z.string().default(""),
  country: z.string().default("CA"),
  pickupArea: bilingual.default({ fr: "", en: "" }),
  hours: bilingual.default({ fr: "", en: "" }),
  instagram: z.string().default(""),
  facebook: z.string().default(""),
  tiktok: z.string().default(""),
  gstNumber: z.string().default(""),
  qstNumber: z.string().default(""),
  privacyOfficerName: z.string().default(""),
  privacyOfficerEmail: z.string().default(""),
  mapQuery: z.string().default(""),
  heroImageUrl: z.string().default(""),
});

export const bookingSchema = z.object({
  /** Master switch. Stays off until insurance and legal checks are confirmed. */
  bookingsEnabled: z.boolean().default(false),
  /** Minimum hours between "now" and pickup. */
  leadTimeHours: z.number().int().min(0).default(24),
  /** Minimum and maximum rental length, in billable days. */
  minDays: z.number().int().min(1).default(1),
  maxDays: z.number().int().min(1).default(30),
  /** How far ahead a booking may start. */
  maxAdvanceDays: z.number().int().min(1).default(180),
  /** Hours blocked after each rental for cleaning and inspection. */
  turnaroundHours: z.number().int().min(0).default(4),
  /** Minutes past a full 24h period before an extra day is billed. */
  gracePeriodMinutes: z.number().int().min(0).default(59),
  /** Earliest and latest pickup/return time of day (HH:mm, local time). */
  openingTime: z.string().regex(/^\d{2}:\d{2}$/).default("09:00"),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/).default("20:00"),
  /** Hours a new request holds the dates while the renter completes verification. */
  verificationHoldHours: z.number().int().min(1).default(72),
  /** Hours an approved-but-unpaid request keeps the dates blocked. */
  paymentHoldHours: z.number().int().min(1).default(48),
  /** Place the deposit hold at most this many hours before pickup. */
  depositHoldWindowHours: z.number().int().min(0).default(24),
  /** Hours after return reserved for the return inspection before release. */
  inspectionBufferHours: z.number().int().min(0).default(24),
});

export const eligibilitySchema = z.object({
  minAge: z.number().int().min(16).default(25),
  minLicenceYears: z.number().int().min(0).default(3),
  acceptedLicenceCountries: z.array(z.string()).default(["CA", "US"]),
  requireProofOfInsurance: z.boolean().default(true),
  /** Q.E.F. No. 27 endorsement. Configurable; confirm with the insurer. */
  requireFaq27: z.boolean().default(false),
  requireAddress: z.boolean().default(true),
  requireDateOfBirth: z.boolean().default(true),
  additionalDriversAllowed: z.boolean().default(false),
  geographicRestriction: bilingual.default({
    fr: "Québec et Ontario seulement, sauf autorisation écrite.",
    en: "Quebec and Ontario only, unless authorized in writing.",
  }),
  notes: bilingual.default({ fr: "", en: "" }),
});

export const taxLineSchema = z.object({
  code: z.string(),
  label: bilingual,
  /** Rate as a percentage (e.g. 5 for 5%). */
  ratePercent: z.number().min(0).max(100).optional(),
  /** Flat amount in cents per billable day (e.g. Quebec specific duty). */
  perDayCents: z.number().int().min(0).optional(),
  /** Which subtotal a percentage tax applies to. */
  appliesTo: z.enum(["rental_and_services", "rental_only"]).default("rental_and_services"),
  /** Must be confirmed by an accountant before go-live. */
  confirmed: z.boolean().default(false),
  enabled: z.boolean().default(true),
});
export type TaxLine = z.infer<typeof taxLineSchema>;

export const taxesSchema = z.object({
  lines: z.array(taxLineSchema).default([
    { code: "GST", label: { fr: "TPS", en: "GST" }, ratePercent: 5, appliesTo: "rental_and_services", confirmed: false, enabled: true },
    { code: "QST", label: { fr: "TVQ", en: "QST" }, ratePercent: 9.975, appliesTo: "rental_and_services", confirmed: false, enabled: true },
    {
      code: "QC_RENTAL_DUTY",
      label: { fr: "Droit spécifique sur la location de véhicules routiers", en: "Quebec specific duty on road vehicle rentals" },
      perDayCents: 300,
      appliesTo: "rental_only",
      confirmed: false,
      enabled: true,
    },
  ]),
});

export const addOnSchema = z.object({
  code: z.string(),
  label: bilingual,
  priceCents: z.number().int().min(0),
  per: z.enum(["day", "rental"]),
  enabled: z.boolean().default(true),
});
export type AddOn = z.infer<typeof addOnSchema>;

export const feesSchema = z.object({
  addOns: z.array(addOnSchema).default([]),
  lateReturnPerHourCents: z.number().int().min(0).default(0),
  excessKmCents: z.number().int().min(0).default(0),
  cleaningFeeCents: z.number().int().min(0).default(0),
  smokingFeeCents: z.number().int().min(0).default(0),
  lostKeyFeeCents: z.number().int().min(0).default(0),
  /** Cancellation: full refund if cancelled at least N hours before pickup. */
  freeCancellationHours: z.number().int().min(0).default(72),
});

export const complianceSchema = z.object({
  insuranceConfirmed: z.boolean().default(false),
  legalReviewCompleted: z.boolean().default(false),
  agreementTemplateApproved: z.boolean().default(false),
  saaqRegistrationConfirmed: z.boolean().default(false),
  taxesConfirmed: z.boolean().default(false),
  privacyImpactAssessmentDone: z.boolean().default(false),
  /** Months to keep renter documents after the last rental. */
  documentRetentionMonths: z.number().int().min(1).default(24),
});

/** Staff-only section (RLS). Shown to confirmed renters by server code only. */
export const privateSchema = z.object({
  pickupInstructions: bilingual.default({ fr: "", en: "" }),
  returnInstructions: bilingual.default({ fr: "", en: "" }),
});

export const settingsSchema = z.object({
  business: businessSchema.default(businessSchema.parse({})),
  booking: bookingSchema.default(bookingSchema.parse({})),
  eligibility: eligibilitySchema.default(eligibilitySchema.parse({})),
  taxes: taxesSchema.default(taxesSchema.parse({})),
  fees: feesSchema.default(feesSchema.parse({})),
  compliance: complianceSchema.default(complianceSchema.parse({})),
  private: privateSchema.default(privateSchema.parse({})),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingsSection = keyof Settings;
export const settingsSections = Object.keys(settingsSchema.shape) as SettingsSection[];

export const defaultSettings: Settings = settingsSchema.parse({});

/** Merge raw rows from the DB onto defaults, ignoring invalid sections. */
export function parseSettings(rows: { key: string; value: unknown }[]): Settings {
  const raw: Record<string, unknown> = {};
  for (const row of rows) raw[row.key] = row.value;
  const out = { ...defaultSettings } as Record<string, unknown>;
  for (const key of settingsSections) {
    if (raw[key] === undefined) continue;
    const parsed = settingsSchema.shape[key].safeParse(raw[key]);
    if (parsed.success) out[key] = parsed.data;
  }
  return out as Settings;
}
