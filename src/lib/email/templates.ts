import { escapeHtml } from "./send";

/**
 * Bilingual transactional email templates. Content is deliberately short and
 * never includes document images, licence numbers or other sensitive data:
 * emails point to the secure customer dashboard instead.
 */

export type TemplateKey =
  | "reservation_received"
  | "reservation_approved"
  | "reservation_rejected"
  | "document_required"
  | "document_rejected"
  | "document_approved"
  | "payment_succeeded"
  | "payment_failed"
  | "deposit_authorized"
  | "deposit_failed"
  | "deposit_released"
  | "deposit_captured"
  | "pickup_reminder"
  | "return_reminder"
  | "incident_notice"
  | "refund_issued"
  | "cancellation_confirmed"
  | "admin_new_request"
  | "deposit_request"
  | "document_expiring";

export interface TemplateData {
  name?: string | null;
  reference?: string;
  pickup?: string;
  return?: string;
  amount?: string;
  reason?: string | null;
  link: string;
  businessName: string;
  extra?: string | null;
}

type Copy = { subject: string; heading: string; body: string; cta: string };
type Lang = "fr" | "en";

const T: Record<TemplateKey, Record<Lang, (d: TemplateData) => Copy>> = {
  reservation_received: {
    en: (d) => ({ subject: `Request received · ${d.reference}`, heading: "We received your request", body: `Your request for ${d.pickup} to ${d.return} is in. Next, upload the documents we need in your dashboard. We review every request personally and will confirm by email.`, cta: "Open my reservation" }),
    fr: (d) => ({ subject: `Demande reçue · ${d.reference}`, heading: "Nous avons reçu votre demande", body: `Votre demande du ${d.pickup} au ${d.return} est bien reçue. Prochaine étape : téléversez les documents requis dans votre espace client. Nous examinons chaque demande personnellement et vous confirmerons par courriel.`, cta: "Ouvrir ma réservation" }),
  },
  reservation_approved: {
    en: (d) => ({ subject: `Approved · ${d.reference}`, heading: "Your reservation is approved", body: `Good news: your request for ${d.pickup} to ${d.return} is approved. Please complete the rental payment of ${d.amount} and sign the agreement from your dashboard to confirm it.${d.extra ? ` ${d.extra}` : ""}`, cta: "Complete my reservation" }),
    fr: (d) => ({ subject: `Approuvée · ${d.reference}`, heading: "Votre réservation est approuvée", body: `Bonne nouvelle : votre demande du ${d.pickup} au ${d.return} est approuvée. Veuillez effectuer le paiement de la location de ${d.amount} et signer le contrat depuis votre espace client pour la confirmer.${d.extra ? ` ${d.extra}` : ""}`, cta: "Finaliser ma réservation" }),
  },
  reservation_rejected: {
    en: (d) => ({ subject: `Update on your request · ${d.reference}`, heading: "We can't confirm this request", body: `We're sorry, we are unable to approve your request.${d.reason ? ` Reason: ${d.reason}` : ""} No payment has been taken.`, cta: "View details" }),
    fr: (d) => ({ subject: `Mise à jour de votre demande · ${d.reference}`, heading: "Nous ne pouvons pas confirmer cette demande", body: `Nous sommes désolés, nous ne pouvons pas approuver votre demande.${d.reason ? ` Motif : ${d.reason}` : ""} Aucun paiement n'a été prélevé.`, cta: "Voir les détails" }),
  },
  document_required: {
    en: (d) => ({ subject: `Document needed · ${d.reference ?? ""}`.trim(), heading: "We need a document from you", body: `To continue your verification, please upload the requested document in your dashboard.${d.reason ? ` Note: ${d.reason}` : ""}`, cta: "Upload documents" }),
    fr: (d) => ({ subject: `Document requis · ${d.reference ?? ""}`.trim(), heading: "Nous avons besoin d'un document", body: `Pour poursuivre votre vérification, veuillez téléverser le document demandé dans votre espace client.${d.reason ? ` Note : ${d.reason}` : ""}`, cta: "Téléverser les documents" }),
  },
  document_rejected: {
    en: (d) => ({ subject: "A document needs your attention", heading: "Please upload a new document", body: `One of your documents could not be accepted.${d.reason ? ` Reason: ${d.reason}` : ""} Please upload a replacement in your dashboard.`, cta: "Upload a replacement" }),
    fr: (d) => ({ subject: "Un document requiert votre attention", heading: "Veuillez téléverser un nouveau document", body: `Un de vos documents n'a pas pu être accepté.${d.reason ? ` Motif : ${d.reason}` : ""} Veuillez téléverser un remplacement dans votre espace client.`, cta: "Téléverser un remplacement" }),
  },
  document_approved: {
    en: () => ({ subject: "Document approved", heading: "Your document is approved", body: "Thank you. One of your documents has been reviewed and approved.", cta: "Open my dashboard" }),
    fr: () => ({ subject: "Document approuvé", heading: "Votre document est approuvé", body: "Merci. Un de vos documents a été examiné et approuvé.", cta: "Ouvrir mon espace client" }),
  },
  payment_succeeded: {
    en: (d) => ({ subject: `Payment received · ${d.reference}`, heading: "Payment received", body: `Stripe confirmed your payment of ${d.amount} for reservation ${d.reference}. Your receipt is available in your dashboard.`, cta: "View receipt" }),
    fr: (d) => ({ subject: `Paiement reçu · ${d.reference}`, heading: "Paiement reçu", body: `Stripe a confirmé votre paiement de ${d.amount} pour la réservation ${d.reference}. Votre reçu est disponible dans votre espace client.`, cta: "Voir le reçu" }),
  },
  payment_failed: {
    en: (d) => ({ subject: `Payment not completed · ${d.reference}`, heading: "Your payment did not go through", body: `The payment for reservation ${d.reference} was not completed. No charge was made. You can try again from your dashboard.`, cta: "Try again" }),
    fr: (d) => ({ subject: `Paiement non complété · ${d.reference}`, heading: "Votre paiement n'a pas abouti", body: `Le paiement de la réservation ${d.reference} n'a pas été complété. Aucun montant n'a été débité. Vous pouvez réessayer depuis votre espace client.`, cta: "Réessayer" }),
  },
  deposit_authorized: {
    en: (d) => ({ subject: `Deposit hold placed · ${d.reference}`, heading: "Security deposit hold confirmed", body: `Stripe confirmed an authorization hold of ${d.amount} on your card. This is not a charge. It will be released after the return inspection unless a documented charge applies under your agreement.`, cta: "View reservation" }),
    fr: (d) => ({ subject: `Préautorisation effectuée · ${d.reference}`, heading: "Préautorisation du dépôt confirmée", body: `Stripe a confirmé une préautorisation de ${d.amount} sur votre carte. Ce n'est pas un débit. Elle sera libérée après l'inspection de retour, sauf si des frais documentés s'appliquent selon votre contrat.`, cta: "Voir la réservation" }),
  },
  deposit_failed: {
    en: (d) => ({ subject: `Deposit hold not completed · ${d.reference}`, heading: "The deposit hold did not go through", body: "The authorization hold for your security deposit could not be completed. Please try again with a credit card in your name, or contact us.", cta: "Try again" }),
    fr: (d) => ({ subject: `Préautorisation non complétée · ${d.reference}`, heading: "La préautorisation n'a pas abouti", body: "La préautorisation du dépôt de garantie n'a pas pu être complétée. Veuillez réessayer avec une carte de crédit à votre nom ou communiquer avec nous.", cta: "Réessayer" }),
  },
  deposit_released: {
    en: (d) => ({ subject: `Deposit released · ${d.reference}`, heading: "Your deposit hold was released", body: `We released the ${d.amount} authorization hold on your card. Nothing was charged. Your bank decides how quickly the amount becomes available again.`, cta: "View reservation" }),
    fr: (d) => ({ subject: `Dépôt libéré · ${d.reference}`, heading: "Votre préautorisation a été libérée", body: `Nous avons libéré la préautorisation de ${d.amount} sur votre carte. Aucun montant n'a été débité. Votre banque détermine le délai de disponibilité du montant.`, cta: "Voir la réservation" }),
  },
  deposit_captured: {
    en: (d) => ({ subject: `Deposit charge · ${d.reference}`, heading: "A documented charge was taken from your deposit", body: `Stripe confirmed a charge of ${d.amount} from your deposit hold for a documented incident.${d.reason ? ` Reason: ${d.reason}` : ""} The rest of the hold was released. Details and evidence are available on request.`, cta: "View details" }),
    fr: (d) => ({ subject: `Prélèvement sur le dépôt · ${d.reference}`, heading: "Des frais documentés ont été prélevés sur votre dépôt", body: `Stripe a confirmé un prélèvement de ${d.amount} sur votre préautorisation pour un incident documenté.${d.reason ? ` Motif : ${d.reason}` : ""} Le reste a été libéré. Les détails et les preuves sont disponibles sur demande.`, cta: "Voir les détails" }),
  },
  pickup_reminder: {
    en: (d) => ({ subject: `Pickup tomorrow · ${d.reference}`, heading: "See you soon", body: `A reminder that your pickup is scheduled for ${d.pickup}. Bring your driver's licence and the credit card used for the deposit. Pickup instructions are in your dashboard.`, cta: "Pickup instructions" }),
    fr: (d) => ({ subject: `Prise en charge demain · ${d.reference}`, heading: "À bientôt", body: `Rappel : votre prise en charge est prévue le ${d.pickup}. Apportez votre permis de conduire et la carte de crédit utilisée pour le dépôt. Les instructions se trouvent dans votre espace client.`, cta: "Instructions de prise en charge" }),
  },
  return_reminder: {
    en: (d) => ({ subject: `Return reminder · ${d.reference}`, heading: "Your return is coming up", body: `A reminder that the car is due back on ${d.return}. Please return it with the same fuel level. Contact us early if you may be late.`, cta: "Return instructions" }),
    fr: (d) => ({ subject: `Rappel de retour · ${d.reference}`, heading: "Votre retour approche", body: `Rappel : la voiture doit être rendue le ${d.return}. Veuillez la rendre avec le même niveau de carburant. Prévenez-nous tôt si vous risquez d'être en retard.`, cta: "Instructions de retour" }),
  },
  incident_notice: {
    en: (d) => ({ subject: `Incident report · ${d.reference}`, heading: "We documented an incident from your rental", body: `We documented an incident related to reservation ${d.reference}${d.amount ? `, with a proposed charge of ${d.amount}` : ""}. Please review the details in your dashboard and reply with any comments before we take any further step.`, cta: "Review and respond" }),
    fr: (d) => ({ subject: `Rapport d'incident · ${d.reference}`, heading: "Nous avons documenté un incident lié à votre location", body: `Nous avons documenté un incident lié à la réservation ${d.reference}${d.amount ? `, avec des frais proposés de ${d.amount}` : ""}. Veuillez consulter les détails dans votre espace client et nous faire part de vos commentaires avant toute autre étape.`, cta: "Consulter et répondre" }),
  },
  refund_issued: {
    en: (d) => ({ subject: `Refund · ${d.reference}`, heading: "Your refund was issued", body: `Stripe confirmed a refund of ${d.amount} to your original card.${d.reason ? ` Reason: ${d.reason}` : ""} Refunds usually appear within 5 to 10 business days, depending on your bank.`, cta: "View reservation" }),
    fr: (d) => ({ subject: `Remboursement · ${d.reference}`, heading: "Votre remboursement a été émis", body: `Stripe a confirmé un remboursement de ${d.amount} sur votre carte d'origine.${d.reason ? ` Motif : ${d.reason}` : ""} Les remboursements apparaissent habituellement en 5 à 10 jours ouvrables, selon votre banque.`, cta: "Voir la réservation" }),
  },
  cancellation_confirmed: {
    en: (d) => ({ subject: `Cancelled · ${d.reference}`, heading: "Your reservation is cancelled", body: `Reservation ${d.reference} is cancelled.${d.reason ? ` ${d.reason}` : ""} Any refund due under the cancellation policy is confirmed in a separate email once Stripe processes it.`, cta: "View reservation" }),
    fr: (d) => ({ subject: `Annulée · ${d.reference}`, heading: "Votre réservation est annulée", body: `La réservation ${d.reference} est annulée.${d.reason ? ` ${d.reason}` : ""} Tout remboursement prévu par la politique d'annulation sera confirmé dans un courriel distinct une fois traité par Stripe.`, cta: "Voir la réservation" }),
  },
  deposit_request: {
    en: (d) => ({ subject: `Authorize your deposit · ${d.reference}`, heading: "Your deposit authorization is open", body: `Your pickup is on ${d.pickup}. You can now authorize the ${d.amount} security deposit hold on your credit card. It is not a charge. Please complete it before pickup.`, cta: "Authorize the deposit" }),
    fr: (d) => ({ subject: `Autorisez votre dépôt · ${d.reference}`, heading: "L'autorisation du dépôt est ouverte", body: `Votre prise en charge est prévue le ${d.pickup}. Vous pouvez maintenant autoriser la préautorisation de ${d.amount} sur votre carte de crédit. Ce n'est pas un débit. Veuillez la compléter avant la prise en charge.`, cta: "Autoriser le dépôt" }),
  },
  document_expiring: {
    en: () => ({ subject: "A document on file is expiring", heading: "Please update a document", body: "One of the documents on file (for example your licence or insurance) has expired or expires before your next rental. Please upload a current version in your dashboard.", cta: "Update my documents" }),
    fr: () => ({ subject: "Un document au dossier expire", heading: "Veuillez mettre un document à jour", body: "Un des documents à votre dossier (par exemple votre permis ou votre assurance) est expiré ou expire avant votre prochaine location. Veuillez téléverser une version à jour dans votre espace client.", cta: "Mettre mes documents à jour" }),
  },
  admin_new_request: {
    en: (d) => ({ subject: `New request · ${d.reference}`, heading: "New reservation request", body: `${d.name ?? "A renter"} requested ${d.pickup} to ${d.return} (${d.amount}).`, cta: "Review in admin" }),
    fr: (d) => ({ subject: `Nouvelle demande · ${d.reference}`, heading: "Nouvelle demande de réservation", body: `${d.name ?? "Un locataire"} a demandé du ${d.pickup} au ${d.return} (${d.amount}).`, cta: "Examiner dans l'administration" }),
  },
};

export function renderEmail(key: TemplateKey, lang: Lang, data: TemplateData) {
  const c = T[key][lang](data);
  const greeting = data.name ? (lang === "fr" ? `Bonjour ${data.name},` : `Hello ${data.name},`) : lang === "fr" ? "Bonjour," : "Hello,";
  const footer = lang === "fr" ? "Ce courriel concerne votre réservation. Pour des raisons de sécurité, nous n'envoyons jamais de documents personnels par courriel." : "This email is about your reservation. For your security, we never send personal documents by email.";
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark light"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;background:#0a0a0b;color:#f4f4f2;font-family:-apple-system,Segoe UI,Inter,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0b;padding:40px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 0 32px;font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:#f4f4f2">${escapeHtml(data.businessName)}</td></tr>
<tr><td style="border-top:1px solid #2a2c31;padding:32px 0 8px;font-size:26px;font-weight:300;line-height:1.25">${escapeHtml(c.heading)}</td></tr>
<tr><td style="padding:16px 0 0;font-size:15px;line-height:1.65;color:#a7abb3">${escapeHtml(greeting)}</td></tr>
<tr><td style="padding:12px 0 28px;font-size:15px;line-height:1.65;color:#a7abb3">${escapeHtml(c.body)}</td></tr>
${data.reference ? `<tr><td style="padding:0 0 28px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#7d818a">${lang === "fr" ? "Référence" : "Reference"} · <span style="color:#f4f4f2">${escapeHtml(data.reference)}</span></td></tr>` : ""}
<tr><td><a href="${escapeHtml(data.link)}" style="display:inline-block;background:#c8a96a;color:#0a0a0b;text-decoration:none;font-size:12px;letter-spacing:.16em;text-transform:uppercase;padding:14px 26px;border-radius:2px">${escapeHtml(c.cta)}</a></td></tr>
<tr><td style="border-top:1px solid #2a2c31;margin-top:40px;padding:28px 0 0;font-size:11px;line-height:1.6;color:#7d818a">${escapeHtml(footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${c.heading}\n\n${greeting}\n\n${c.body}\n\n${data.reference ? `${lang === "fr" ? "Référence" : "Reference"}: ${data.reference}\n\n` : ""}${c.cta}: ${data.link}\n\n${footer}`;
  return { subject: c.subject, html, text };
}
