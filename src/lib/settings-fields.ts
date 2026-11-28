import type { SettingsSection } from "@/lib/settings-schema";

/** Declarative form layout for Admin → Settings. Labels are [fr, en]. */
export type FieldType = "text" | "textarea" | "number" | "money" | "boolean" | "time" | "list" | "bilingual" | "bilingualText" | "rows";
export interface FieldSpec {
  key: string;
  type: FieldType;
  label: [string, string];
  help?: [string, string];
  step?: number;
  fields?: FieldSpec[]; // for "rows"
  newRow?: Record<string, unknown>;
}
export interface SectionSpec { key: SettingsSection; title: [string, string]; intro?: [string, string]; ownerOnly?: boolean; fields: FieldSpec[] }

const bl = (fr: string, en: string): [string, string] => [fr, en];

export const SETTINGS_SECTIONS: SectionSpec[] = [
  {
    key: "business",
    title: bl("Entreprise", "Business"),
    intro: bl("Affiché sur le site, dans les courriels et dans le contrat.", "Shown on the site, in emails and in the agreement."),
    fields: [
      { key: "name", type: "text", label: bl("Nom commercial", "Business name") },
      { key: "legalName", type: "text", label: bl("Raison sociale", "Legal name") },
      { key: "phone", type: "text", label: bl("Téléphone", "Phone") },
      { key: "email", type: "text", label: bl("Courriel", "Email") },
      { key: "addressLine", type: "text", label: bl("Adresse", "Address") },
      { key: "city", type: "text", label: bl("Ville", "City") },
      { key: "province", type: "text", label: bl("Province", "Province") },
      { key: "postalCode", type: "text", label: bl("Code postal", "Postal code") },
      { key: "pickupArea", type: "bilingual", label: bl("Secteur de prise en charge (public)", "Pickup area (public)"), help: bl("Ne publiez pas l'adresse exacte : elle va dans les instructions privées.", "Do not publish the exact address: it belongs in the private instructions.") },
      { key: "hours", type: "bilingual", label: bl("Heures", "Hours") },
      { key: "instagram", type: "text", label: bl("Instagram (URL)", "Instagram (URL)") },
      { key: "facebook", type: "text", label: bl("Facebook (URL)", "Facebook (URL)") },
      { key: "tiktok", type: "text", label: bl("TikTok (URL)", "TikTok (URL)") },
      { key: "gstNumber", type: "text", label: bl("No TPS", "GST number") },
      { key: "qstNumber", type: "text", label: bl("No TVQ", "QST number") },
      { key: "privacyOfficerName", type: "text", label: bl("Responsable de la protection des renseignements personnels", "Privacy officer"), help: bl("Exigé par la Loi 25; publié dans la politique de confidentialité.", "Required under Law 25; published in the privacy policy.") },
      { key: "privacyOfficerEmail", type: "text", label: bl("Courriel du responsable", "Privacy officer email") },
      { key: "mapQuery", type: "text", label: bl("Recherche Google Maps (secteur)", "Google Maps query (area)") },
    ],
  },
  {
    key: "booking",
    title: bl("Réservations", "Booking"),
    fields: [
      { key: "bookingsEnabled", type: "boolean", label: bl("Réservations en ligne ouvertes", "Online bookings open"), help: bl("Exige que l'assurance et la révision juridique soient confirmées (section Conformité).", "Requires insurance and legal review to be confirmed (Compliance section).") },
      { key: "leadTimeHours", type: "number", label: bl("Délai minimal avant la prise en charge (heures)", "Minimum notice before pickup (hours)") },
      { key: "minDays", type: "number", label: bl("Durée minimale (jours)", "Minimum length (days)") },
      { key: "maxDays", type: "number", label: bl("Durée maximale (jours)", "Maximum length (days)") },
      { key: "maxAdvanceDays", type: "number", label: bl("Réservable jusqu'à (jours à l'avance)", "Bookable up to (days ahead)") },
      { key: "turnaroundHours", type: "number", label: bl("Battement entre locations (heures)", "Buffer between rentals (hours)") },
      { key: "gracePeriodMinutes", type: "number", label: bl("Période de grâce (minutes)", "Grace period (minutes)") },
      { key: "openingTime", type: "time", label: bl("Première heure de prise en charge/retour", "Earliest pickup/return time") },
      { key: "closingTime", type: "time", label: bl("Dernière heure de prise en charge/retour", "Latest pickup/return time") },
      { key: "verificationHoldHours", type: "number", label: bl("Blocage des dates pendant la vérification (heures)", "Dates held during verification (hours)") },
      { key: "paymentHoldHours", type: "number", label: bl("Délai de paiement après approbation (heures)", "Payment window after approval (hours)") },
      { key: "depositHoldWindowHours", type: "number", label: bl("Autoriser le dépôt au plus tôt (heures avant)", "Place deposit hold at most (hours before)"), help: bl("Une autorisation standard expire après environ 7 jours.", "A standard authorization expires after about 7 days.") },
      { key: "inspectionBufferHours", type: "number", label: bl("Délai d'inspection après retour (heures)", "Inspection time after return (hours)") },
    ],
  },
  {
    key: "eligibility",
    title: bl("Admissibilité", "Eligibility"),
    fields: [
      { key: "minAge", type: "number", label: bl("Âge minimal", "Minimum age") },
      { key: "minLicenceYears", type: "number", label: bl("Années de permis minimales", "Minimum years licensed") },
      { key: "acceptedLicenceCountries", type: "list", label: bl("Pays de permis acceptés (codes ISO, séparés par des virgules)", "Accepted licence countries (ISO codes, comma-separated)") },
      { key: "requireProofOfInsurance", type: "boolean", label: bl("Exiger une preuve d'assurance", "Require proof of insurance") },
      { key: "requireFaq27", type: "boolean", label: bl("Exiger l'avenant F.A.Q. no 27", "Require the Q.E.F. No. 27 endorsement"), help: bl("À confirmer avec votre assureur.", "Confirm with your insurer.") },
      { key: "requireAddress", type: "boolean", label: bl("Exiger l'adresse", "Require address") },
      { key: "requireDateOfBirth", type: "boolean", label: bl("Exiger la date de naissance", "Require date of birth") },
      { key: "additionalDriversAllowed", type: "boolean", label: bl("Conducteurs additionnels permis", "Additional drivers allowed") },
      { key: "geographicRestriction", type: "bilingual", label: bl("Restriction géographique", "Geographic restriction") },
      { key: "notes", type: "bilingualText", label: bl("Notes publiques sur les exigences", "Public notes on requirements") },
    ],
  },
  {
    key: "taxes",
    title: bl("Taxes", "Taxes"),
    intro: bl("Les taux par défaut doivent être confirmés par un comptable. Une taxe non confirmée est affichée comme telle à l'administration.", "Default rates must be confirmed by an accountant. Unconfirmed taxes are flagged in the admin."),
    ownerOnly: true,
    fields: [
      {
        key: "lines", type: "rows", label: bl("Taxes", "Tax lines"),
        newRow: { code: "", label: { fr: "", en: "" }, ratePercent: 0, appliesTo: "rental_and_services", confirmed: false, enabled: true },
        fields: [
          { key: "code", type: "text", label: bl("Code", "Code") },
          { key: "label", type: "bilingual", label: bl("Libellé", "Label") },
          { key: "ratePercent", type: "number", step: 0.001, label: bl("Taux (%)", "Rate (%)") },
          { key: "perDayCents", type: "money", label: bl("Montant par jour", "Amount per day") },
          { key: "appliesTo", type: "text", label: bl("S'applique à (rental_and_services ou rental_only)", "Applies to (rental_and_services or rental_only)") },
          { key: "confirmed", type: "boolean", label: bl("Confirmé par un comptable", "Confirmed by an accountant") },
          { key: "enabled", type: "boolean", label: bl("Actif", "Enabled") },
        ],
      },
    ],
  },
  {
    key: "fees",
    title: bl("Frais et options", "Fees and add-ons"),
    fields: [
      {
        key: "addOns", type: "rows", label: bl("Options", "Add-ons"),
        newRow: { code: "", label: { fr: "", en: "" }, priceCents: 0, per: "rental", enabled: true },
        fields: [
          { key: "code", type: "text", label: bl("Code", "Code") },
          { key: "label", type: "bilingual", label: bl("Libellé", "Label") },
          { key: "priceCents", type: "money", label: bl("Prix", "Price") },
          { key: "per", type: "text", label: bl("Par (day ou rental)", "Per (day or rental)") },
          { key: "enabled", type: "boolean", label: bl("Actif", "Enabled") },
        ],
      },
      { key: "lateReturnPerHourCents", type: "money", label: bl("Retour tardif, par heure", "Late return, per hour") },
      { key: "excessKmCents", type: "money", label: bl("Kilomètre supplémentaire", "Each extra kilometre") },
      { key: "cleaningFeeCents", type: "money", label: bl("Nettoyage excessif", "Excessive cleaning") },
      { key: "smokingFeeCents", type: "money", label: bl("Fumer dans le véhicule", "Smoking in the vehicle") },
      { key: "lostKeyFeeCents", type: "money", label: bl("Clé perdue", "Lost key") },
      { key: "freeCancellationHours", type: "number", label: bl("Annulation sans frais jusqu'à (heures avant)", "Free cancellation up to (hours before)") },
    ],
  },
  {
    key: "compliance",
    title: bl("Conformité", "Compliance"),
    intro: bl("Cochez seulement ce qui a réellement été confirmé par écrit par un professionnel. Ces cases ne rendent pas la plateforme conforme : elles servent de rappel.", "Tick only what a professional has actually confirmed in writing. These boxes do not make the platform compliant: they are reminders."),
    ownerOnly: true,
    fields: [
      { key: "insuranceConfirmed", type: "boolean", label: bl("Assurance commerciale de location confirmée par l'assureur", "Commercial rental insurance confirmed by the insurer") },
      { key: "legalReviewCompleted", type: "boolean", label: bl("Révision juridique du site et des politiques complétée", "Legal review of the site and policies completed") },
      { key: "agreementTemplateApproved", type: "boolean", label: bl("Modèle de contrat approuvé par un juriste", "Agreement template approved by a lawyer") },
      { key: "saaqRegistrationConfirmed", type: "boolean", label: bl("Immatriculation SAAQ pour la location confirmée", "SAAQ registration for rental use confirmed") },
      { key: "taxesConfirmed", type: "boolean", label: bl("Taxes confirmées par un comptable", "Taxes confirmed by an accountant") },
      { key: "privacyImpactAssessmentDone", type: "boolean", label: bl("Évaluation des facteurs relatifs à la vie privée faite", "Privacy impact assessment done") },
      { key: "documentRetentionMonths", type: "number", label: bl("Conservation des documents après la dernière location (mois)", "Document retention after last rental (months)") },
    ],
  },
  {
    key: "private",
    title: bl("Instructions privées", "Private instructions"),
    intro: bl("Visibles seulement par le personnel et par les locataires dont la réservation est confirmée.", "Visible only to staff and to renters with a confirmed reservation."),
    fields: [
      { key: "pickupInstructions", type: "bilingualText", label: bl("Instructions de prise en charge", "Pickup instructions") },
      { key: "returnInstructions", type: "bilingualText", label: bl("Instructions de retour", "Return instructions") },
    ],
  },
];
