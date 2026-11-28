import type { Settings } from "./settings-schema";
import type { Vehicle } from "./types";

/**
 * Default, editable starting content. Admins replace it from Admin → Content.
 * It deliberately avoids insurance or legal advice and pulls numbers from
 * settings so it never contradicts the configured rules.
 */

export interface FaqItem {
  id: string;
  category: string;
  question: { fr: string; en: string };
  answer: { fr: string; en: string };
}

const money = (cents: number, lang: "fr" | "en") =>
  new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(cents / 100);

export function defaultFaq(s: Settings, v: Vehicle | null): FaqItem[] {
  const e = s.eligibility;
  const b = s.booking;
  const dep = v?.depositCents ?? 400000;
  const daily = v?.dailyRateCents ?? 45000;
  const km = v?.mileageAllowanceKmPerDay;
  const items: FaqItem[] = [
    {
      id: "requirements",
      category: "requirements",
      question: { en: "What do I need to rent the M4?", fr: "Que me faut-il pour louer la M4?" },
      answer: {
        en: `A valid full driver's licence, proof of insurance as required, a credit card in your name for the deposit hold, and approval of your request by our team. The full list is on our [rental requirements](/en/requirements) page.`,
        fr: `Un permis de conduire complet et valide, une preuve d'assurance selon nos exigences, une carte de crédit à votre nom pour la préautorisation du dépôt et l'approbation de votre demande par notre équipe. La liste complète se trouve sur la page [exigences de location](/fr/requirements).`,
      },
    },
    {
      id: "age",
      category: "requirements",
      question: { en: "Is there a minimum age?", fr: "Y a-t-il un âge minimal?" },
      answer: {
        en: `Yes. Drivers must be at least ${e.minAge} years old and have held a full licence for at least ${e.minLicenceYears} years. These rules come from our insurance requirements.`,
        fr: `Oui. Les conducteurs doivent avoir au moins ${e.minAge} ans et détenir un permis complet depuis au moins ${e.minLicenceYears} ans. Ces règles découlent des exigences de notre assureur.`,
      },
    },
    {
      id: "licence",
      category: "requirements",
      question: { en: "Which licences do you accept?", fr: "Quels permis acceptez-vous?" },
      answer: {
        en: `Full licences issued in: ${e.acceptedLicenceCountries.join(", ")}. Learner or probationary licences are not accepted. Contact us about other countries before booking.`,
        fr: `Les permis complets délivrés au : ${e.acceptedLicenceCountries.join(", ")}. Les permis d'apprenti ou probatoires ne sont pas acceptés. Écrivez-nous avant de réserver pour tout autre pays.`,
      },
    },
    {
      id: "insurance",
      category: "insurance",
      question: { en: "What insurance do I need?", fr: "Quelle assurance me faut-il?" },
      answer: {
        en: e.requireProofOfInsurance
          ? "We ask for proof of your personal automobile insurance. Exactly what is required is confirmed with you during verification. We cannot advise you on your own coverage: please check with your insurer."
          : "Insurance requirements are confirmed with you during verification. Please check your own coverage with your insurer.",
        fr: e.requireProofOfInsurance
          ? "Nous demandons une preuve de votre assurance automobile personnelle. Les exigences précises sont confirmées avec vous lors de la vérification. Nous ne pouvons pas vous conseiller sur votre propre couverture : vérifiez auprès de votre assureur."
          : "Les exigences d'assurance sont confirmées avec vous lors de la vérification. Vérifiez votre couverture auprès de votre assureur.",
      },
    },
    ...(e.requireFaq27
      ? [
          {
            id: "faq27",
            category: "insurance",
            question: { en: "What is the Q.E.F. No. 27 endorsement?", fr: "Qu'est-ce que l'avenant F.A.Q. no 27?" },
            answer: {
              en: "It is an endorsement to a Quebec automobile insurance policy concerning liability for damage to vehicles you do not own. We require it for this rental. Ask your insurer whether your policy includes it, whether it applies to this vehicle and rental, and what its limit is. Uploading the document does not by itself confirm coverage; we review it manually.",
              fr: "Il s'agit d'un avenant à une police d'assurance automobile du Québec portant sur la responsabilité pour les dommages aux véhicules dont vous n'êtes pas propriétaire. Nous l'exigeons pour cette location. Demandez à votre assureur si votre police le comprend, s'il s'applique à ce véhicule et à cette location, et quelle en est la limite. Le téléversement du document ne confirme pas à lui seul la couverture; nous l'examinons manuellement.",
            },
          },
        ]
      : []),
    {
      id: "deposit",
      category: "payment",
      question: { en: "How does the security deposit work?", fr: "Comment fonctionne le dépôt de garantie?" },
      answer: {
        en: `The ${money(dep, "en")} deposit is an authorization hold on your credit card, placed shortly before pickup. It is not a charge. After the return inspection we release it, or, if a documented charge applies under your rental agreement, we capture only that amount and release the rest. Your bank decides how quickly released funds reappear.`,
        fr: `Le dépôt de ${money(dep, "fr")} est une préautorisation sur votre carte de crédit, effectuée peu avant la prise en charge. Ce n'est pas un débit. Après l'inspection de retour, nous la libérons ou, si des frais documentés s'appliquent selon votre contrat, nous prélevons uniquement ce montant et libérons le reste. Votre banque détermine le délai de réapparition des fonds libérés.`,
      },
    },
    {
      id: "rates",
      category: "payment",
      question: { en: "How much does it cost?", fr: "Combien ça coûte?" },
      answer: {
        en: `${money(daily, "en")} per 24-hour day, plus applicable taxes. You see the full breakdown, including taxes and the separate deposit hold, before submitting a request.`,
        fr: `${money(daily, "fr")} par période de 24 heures, plus les taxes applicables. Le détail complet, y compris les taxes et la préautorisation distincte du dépôt, est affiché avant l'envoi de votre demande.`,
      },
    },
    {
      id: "mileage",
      category: "rental",
      question: { en: "Is mileage included?", fr: "Le kilométrage est-il inclus?" },
      answer: {
        en: km ? `${km} km per day are included. Additional kilometres are billed at the rate in your rental agreement.` : "The included mileage is stated in your quote and rental agreement.",
        fr: km ? `${km} km par jour sont inclus. Les kilomètres additionnels sont facturés au tarif prévu au contrat.` : "Le kilométrage inclus est indiqué dans votre soumission et votre contrat de location.",
      },
    },
    {
      id: "pickup",
      category: "rental",
      question: { en: "Where and when is pickup?", fr: "Où et quand se fait la prise en charge?" },
      answer: {
        en: `Pickup is in Montreal between ${b.openingTime} and ${b.closingTime}. Exact instructions are in your customer dashboard once your reservation is confirmed. We do a walk-around inspection together before you leave.`,
        fr: `La prise en charge se fait à Montréal entre ${b.openingTime} et ${b.closingTime}. Les instructions précises figurent dans votre espace client une fois la réservation confirmée. Nous faisons ensemble une inspection du véhicule avant le départ.`,
      },
    },
    {
      id: "return",
      category: "rental",
      question: { en: "How does the return work?", fr: "Comment se déroule le retour?" },
      answer: {
        en: "Return the car at the agreed time and place. We complete a return inspection with you and compare it with the pickup report. Any new issue is discussed with you before any charge.",
        fr: "Rapportez la voiture à l'heure et au lieu convenus. Nous faisons l'inspection de retour avec vous et la comparons au rapport de prise en charge. Tout nouveau problème est discuté avec vous avant tout frais.",
      },
    },
    {
      id: "fuel",
      category: "rental",
      question: { en: "What is the fuel policy?", fr: "Quelle est la politique de carburant?" },
      answer: {
        en: "Return the car with the same fuel level as at pickup, using the fuel grade stated in your agreement. Otherwise a refuelling charge applies as set out in the agreement.",
        fr: "Rapportez la voiture avec le même niveau de carburant qu'à la prise en charge, avec l'indice d'octane indiqué au contrat. Sinon, des frais de ravitaillement prévus au contrat s'appliquent.",
      },
    },
    {
      id: "late",
      category: "rental",
      question: { en: "What if I return late?", fr: "Que se passe-t-il si je rentre en retard?" },
      answer: {
        en: `A grace period of ${b.gracePeriodMinutes} minutes applies. After that, late-return charges in your agreement apply. Please contact us as early as possible if you may be late.`,
        fr: `Une période de grâce de ${b.gracePeriodMinutes} minutes s'applique. Au-delà, les frais de retard prévus au contrat s'appliquent. Prévenez-nous le plus tôt possible si vous risquez d'être en retard.`,
      },
    },
    {
      id: "cancellation",
      category: "payment",
      question: { en: "Can I cancel?", fr: "Puis-je annuler?" },
      answer: {
        en: `Yes. Request a cancellation from your dashboard. Cancellations made at least ${s.fees.freeCancellationHours} hours before pickup are refunded in full. Later cancellations follow the cancellation terms in the rental policies.`,
        fr: `Oui. Demandez l'annulation depuis votre espace client. Les annulations faites au moins ${s.fees.freeCancellationHours} heures avant la prise en charge sont remboursées en totalité. Les annulations plus tardives suivent les conditions d'annulation des politiques de location.`,
      },
    },
    {
      id: "damage",
      category: "rental",
      question: { en: "What happens if the car is damaged?", fr: "Que se passe-t-il si la voiture est endommagée?" },
      answer: {
        en: "Report any damage or incident to us immediately and, where required, to the police. Charges are only made for documented damage, according to your rental agreement, with the evidence shared with you first.",
        fr: "Signalez-nous immédiatement tout dommage ou incident et, au besoin, à la police. Des frais ne sont exigés que pour des dommages documentés, selon votre contrat, et la preuve vous est d'abord communiquée.",
      },
    },
    {
      id: "drivers",
      category: "requirements",
      question: { en: "Can someone else drive?", fr: "Une autre personne peut-elle conduire?" },
      answer: {
        en: e.additionalDriversAllowed ? "Additional drivers must be named, meet the same requirements and be approved before pickup." : "Only the approved renter may drive the car.",
        fr: e.additionalDriversAllowed ? "Les conducteurs additionnels doivent être nommés, satisfaire aux mêmes exigences et être approuvés avant la prise en charge." : "Seul le locataire approuvé peut conduire la voiture.",
      },
    },
    {
      id: "smoking",
      category: "rental",
      question: { en: "Can I smoke in the car?", fr: "Puis-je fumer dans la voiture?" },
      answer: {
        en: "No. Smoking and vaping are not permitted. A cleaning charge set out in the agreement applies if the car is returned with smoke odour or residue.",
        fr: "Non. Il est interdit de fumer ou de vapoter. Des frais de nettoyage prévus au contrat s'appliquent si la voiture est rendue avec une odeur ou des résidus de fumée.",
      },
    },
    {
      id: "geography",
      category: "rental",
      question: { en: "Where can I drive?", fr: "Où puis-je conduire?" },
      answer: { en: e.geographicRestriction.en, fr: e.geographicRestriction.fr },
    },
    {
      id: "payment",
      category: "payment",
      question: { en: "How do I pay?", fr: "Comment payer?" },
      answer: {
        en: "Once your request is approved you receive a secure Stripe payment link for the rental. The deposit is a separate card authorization. We never see or store your full card number.",
        fr: "Une fois votre demande approuvée, vous recevez un lien de paiement Stripe sécurisé pour la location. Le dépôt est une préautorisation distincte. Nous ne voyons ni ne conservons jamais le numéro complet de votre carte.",
      },
    },
  ];
  return items;
}

export interface ContentPage {
  slug: "policies" | "privacy" | "terms" | "about";
  body: { fr: string; en: string };
  draft: boolean;
  updatedAt: string | null;
}

export function defaultPage(slug: ContentPage["slug"], s: Settings): ContentPage {
  const biz = s.business.legalName || s.business.name || "[Business legal name]";
  const officer = s.business.privacyOfficerName || "[Privacy officer name]";
  const officerEmail = s.business.privacyOfficerEmail || s.business.email || "[privacy email]";
  const bodies: Record<ContentPage["slug"], { fr: string; en: string }> = {
    about: {
      en: `## One car, done properly\n\nWe are a Montreal rental business built around a single BMW M4 Competition. Every rental is handled personally, from your first message to the return inspection.\n\n## How we work\n\n- Transparent pricing, with the deposit hold shown separately\n- Every renter is verified by a person, not an algorithm\n- The car is inspected and documented before and after each rental\n\nThe owner can replace this text in Admin → Content.`,
      fr: `## Une voiture, bien faite\n\nNous sommes une entreprise de location montréalaise bâtie autour d'une seule BMW M4 Competition. Chaque location est gérée personnellement, de votre premier message à l'inspection de retour.\n\n## Notre façon de faire\n\n- Des prix transparents, avec la préautorisation du dépôt présentée séparément\n- Chaque locataire est vérifié par une personne, pas par un algorithme\n- La voiture est inspectée et documentée avant et après chaque location\n\nLe propriétaire peut remplacer ce texte dans Administration → Contenu.`,
    },
    policies: {
      en: `## Driver eligibility\n\nDrivers must be at least ${s.eligibility.minAge}, hold a full licence for ${s.eligibility.minLicenceYears}+ years and be approved before pickup.\n\n## Rental duration\n\nRentals are billed in 24-hour periods, from ${s.booking.minDays} to ${s.booking.maxDays} days, with a ${s.booking.gracePeriodMinutes}-minute grace period.\n\n## Pickup\n\nPickup takes place at the agreed time with a joint inspection and signed condition report.\n\n## Return\n\nThe car is returned at the agreed time and place, followed by a return inspection.\n\n## Payment\n\nThe rental total is paid by card through Stripe after approval.\n\n## Security deposit\n\nA card authorization hold is placed shortly before pickup. It is released after the return inspection, or partially captured only for documented charges permitted by the rental agreement.\n\n## Insurance\n\nInsurance requirements are set with our insurer and confirmed during verification.\n\n## Mileage\n\nIncluded mileage and the excess rate are stated in the agreement.\n\n## Late return\n\nLate returns beyond the grace period are charged as stated in the agreement.\n\n## Damage\n\nDamage must be reported immediately. Charges require documented evidence and are shared with the renter before any capture.\n\n## Cleaning\n\nExcessive cleaning needs may be charged as stated in the agreement.\n\n## Fuel\n\nReturn with the same fuel level as at pickup.\n\n## Smoking\n\nSmoking and vaping are prohibited.\n\n## Additional drivers\n\n${s.eligibility.additionalDriversAllowed ? "Additional drivers must be approved in advance." : "Only the approved renter may drive."}\n\n## Geographic restrictions\n\n${s.eligibility.geographicRestriction.en}\n\n## Cancellation\n\nFull refund for cancellations at least ${s.fees.freeCancellationHours} hours before pickup. Later cancellations follow the agreement.\n\n## Privacy\n\nSee our [privacy policy](/en/privacy).`,
      fr: `## Admissibilité des conducteurs\n\nLes conducteurs doivent avoir au moins ${s.eligibility.minAge} ans, détenir un permis complet depuis ${s.eligibility.minLicenceYears} ans ou plus et être approuvés avant la prise en charge.\n\n## Durée de location\n\nLes locations sont facturées par périodes de 24 heures, de ${s.booking.minDays} à ${s.booking.maxDays} jours, avec une période de grâce de ${s.booking.gracePeriodMinutes} minutes.\n\n## Prise en charge\n\nLa prise en charge a lieu à l'heure convenue avec une inspection conjointe et un rapport d'état signé.\n\n## Retour\n\nLa voiture est rendue à l'heure et au lieu convenus, suivie d'une inspection de retour.\n\n## Paiement\n\nLe total de la location est payé par carte avec Stripe après l'approbation.\n\n## Dépôt de garantie\n\nUne préautorisation est effectuée sur la carte peu avant la prise en charge. Elle est libérée après l'inspection de retour, ou prélevée partiellement uniquement pour des frais documentés permis par le contrat.\n\n## Assurance\n\nLes exigences d'assurance sont établies avec notre assureur et confirmées lors de la vérification.\n\n## Kilométrage\n\nLe kilométrage inclus et le tarif excédentaire sont indiqués au contrat.\n\n## Retour tardif\n\nLes retards au-delà de la période de grâce sont facturés selon le contrat.\n\n## Dommages\n\nTout dommage doit être signalé immédiatement. Les frais exigent une preuve documentée, communiquée au locataire avant tout prélèvement.\n\n## Nettoyage\n\nUn nettoyage excessif peut être facturé selon le contrat.\n\n## Carburant\n\nRendre la voiture avec le même niveau de carburant qu'à la prise en charge.\n\n## Tabac\n\nIl est interdit de fumer ou de vapoter.\n\n## Conducteurs additionnels\n\n${s.eligibility.additionalDriversAllowed ? "Les conducteurs additionnels doivent être approuvés à l'avance." : "Seul le locataire approuvé peut conduire."}\n\n## Restrictions géographiques\n\n${s.eligibility.geographicRestriction.fr}\n\n## Annulation\n\nRemboursement complet pour toute annulation au moins ${s.fees.freeCancellationHours} heures avant la prise en charge. Les annulations plus tardives suivent le contrat.\n\n## Confidentialité\n\nConsultez notre [politique de confidentialité](/fr/privacy).`,
    },
    privacy: {
      en: `## Who we are\n\n${biz}, Montreal, Quebec. Person in charge of the protection of personal information: ${officer} (${officerEmail}).\n\n## What we collect and why\n\n- Identity and contact details, to manage your reservation\n- Driver's licence and insurance documents, to verify eligibility as required by our insurer\n- Payment references from Stripe (we never receive your full card number)\n- Vehicle inspection photos and records, to document the car's condition\n\n## Who can see it\n\nOnly authorized staff. Documents are stored in private storage and accessed through short-lived links.\n\n## Service providers\n\nWe use Supabase (database and storage), Stripe (payments), Resend (email) and Vercel (hosting). Some may process information outside Quebec. [List of locations and safeguards to be completed after the privacy impact assessment.]\n\n## Retention\n\nRenter documents are kept for ${s.compliance.documentRetentionMonths} months after your last rental, unless the law requires longer, then destroyed.\n\n## Your rights\n\nYou may request access to, correction of, or deletion of your personal information, and withdraw consent, by writing to ${officerEmail}.\n\n## Confidentiality incidents\n\nWe keep a register of confidentiality incidents and notify the Commission d'accès à l'information and affected persons when required.`,
      fr: `## Qui nous sommes\n\n${biz}, Montréal (Québec). Responsable de la protection des renseignements personnels : ${officer} (${officerEmail}).\n\n## Ce que nous recueillons et pourquoi\n\n- Identité et coordonnées, pour gérer votre réservation\n- Permis de conduire et documents d'assurance, pour vérifier l'admissibilité selon les exigences de notre assureur\n- Références de paiement de Stripe (nous ne recevons jamais le numéro complet de votre carte)\n- Photos et rapports d'inspection, pour documenter l'état du véhicule\n\n## Qui y a accès\n\nSeul le personnel autorisé. Les documents sont conservés dans un stockage privé et consultés au moyen de liens temporaires.\n\n## Fournisseurs de services\n\nNous utilisons Supabase (base de données et stockage), Stripe (paiements), Resend (courriel) et Vercel (hébergement). Certains peuvent traiter des renseignements à l'extérieur du Québec. [Liste des lieux et mesures de protection à compléter après l'évaluation des facteurs relatifs à la vie privée.]\n\n## Conservation\n\nLes documents des locataires sont conservés ${s.compliance.documentRetentionMonths} mois après votre dernière location, sauf si la loi exige plus longtemps, puis détruits.\n\n## Vos droits\n\nVous pouvez demander l'accès à vos renseignements personnels, leur rectification ou leur suppression, et retirer votre consentement, en écrivant à ${officerEmail}.\n\n## Incidents de confidentialité\n\nNous tenons un registre des incidents de confidentialité et avisons la Commission d'accès à l'information et les personnes concernées lorsque requis.`,
    },
    terms: {
      en: `## Use of this website\n\nThis website is operated by ${biz}. By submitting a reservation request you confirm the information you provide is accurate.\n\n## Reservations\n\nA request is not a confirmed reservation. A reservation is confirmed only after our approval, a signed rental agreement and a payment confirmed by Stripe.\n\n## Prices\n\nPrices are in Canadian dollars. Applicable taxes are shown before payment.\n\n## Rental agreement\n\nEach rental is governed by the rental agreement you sign, which prevails over this page.\n\n## Limitation\n\n[To be completed by legal counsel.]`,
      fr: `## Utilisation du site\n\nCe site est exploité par ${biz}. En soumettant une demande de réservation, vous confirmez l'exactitude des renseignements fournis.\n\n## Réservations\n\nUne demande n'est pas une réservation confirmée. Une réservation n'est confirmée qu'après notre approbation, la signature du contrat de location et un paiement confirmé par Stripe.\n\n## Prix\n\nLes prix sont en dollars canadiens. Les taxes applicables sont affichées avant le paiement.\n\n## Contrat de location\n\nChaque location est régie par le contrat de location que vous signez, qui a préséance sur cette page.\n\n## Limitation\n\n[À compléter par un conseiller juridique.]`,
    },
  };
  return { slug, body: bodies[slug], draft: slug !== "about", updatedAt: null };
}
