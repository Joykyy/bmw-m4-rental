"use client";

import { useActionState } from "react";
import { signAgreement, type SignState } from "@/lib/actions/agreements";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

export function SignAgreementForm({ agreementId, hash, locale, expectedName }: { agreementId: string; hash: string; locale: Locale; expectedName: string }) {
  const t = (fr: string, en: string) => (locale === "fr" ? fr : en);
  const [state, action, pending] = useActionState<SignState, FormData>(signAgreement, null);
  const errors: Record<string, string> = {
    invalid: t("Cochez les deux cases et tapez votre nom complet.", "Tick both boxes and type your full name."),
    name_mismatch: t(`Tapez votre nom tel qu'il figure à votre dossier : ${expectedName}.`, `Type your name exactly as it appears on file: ${expectedName}.`),
    changed: t("Le contrat a été mis à jour. Rechargez la page et relisez-le.", "The agreement was updated. Reload the page and read it again."),
    already_signed: t("Ce contrat est déjà signé.", "This agreement is already signed."),
    not_available: t("Ce contrat n'est pas disponible pour signature.", "This agreement is not available for signature."),
    rate_limited: t("Trop de tentatives. Réessayez plus tard.", "Too many attempts. Try again later."),
  };
  if (state?.ok) return <Notice tone="ok">{t("Merci. Votre signature est enregistrée.", "Thank you. Your signature is recorded.")}</Notice>;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="agreementId" value={agreementId} />
      <input type="hidden" name="hash" value={hash} />
      {state && !state.ok && <Notice tone="danger">{errors[state.error] ?? t("La signature a échoué.", "Signing failed.")}</Notice>}
      <Checkbox name="read" required label={t("J'ai lu le contrat en entier.", "I have read the entire agreement.")} />
      <Checkbox name="consent" required label={t("J'accepte les conditions du contrat et je consens à le signer électroniquement. Ma signature tapée a la même valeur que ma signature manuscrite.", "I accept the terms of the agreement and consent to sign it electronically. My typed signature has the same effect as my handwritten signature.")} />
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label={t("Nom complet (signature)", "Full name (signature)")} htmlFor="sig-name" hint={t("Tel qu'il figure à votre dossier.", "As it appears on file.")}>
          <Input id="sig-name" name="name" autoComplete="name" required className="font-display text-lg italic" />
        </Field>
        <Field label={t("Langue de signature", "Signing language")} htmlFor="sig-lang">
          <Select id="sig-lang" name="language" defaultValue={locale}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </Select>
        </Field>
      </div>
      <p className="text-xs text-silver-2">{t("Nous enregistrons la date et l'heure, votre adresse IP, votre navigateur et l'empreinte du document signé.", "We record the date and time, your IP address, your browser and the fingerprint of the signed document.")}</p>
      <Button type="submit" loading={pending}>{t("Signer le contrat", "Sign the agreement")}</Button>
    </form>
  );
}
