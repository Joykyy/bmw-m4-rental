"use client";

import { useActionState, useState } from "react";
import Script from "next/script";
import { submitContact, type ContactState } from "@/lib/actions/contact";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

interface Labels { name: string; email: string; phone: string; subject: string; message: string; send: string; sending: string; sent: string; error: string; notConfigured: string; rateLimited: string; consent: string; invalid: string }

export function ContactForm({ locale, labels, turnstileSiteKey }: { locale: Locale; labels: Labels; turnstileSiteKey?: string }) {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, { status: "idle" });
  const [startedAt] = useState(() => Date.now());
  const err = (k: string) => (state.fields?.[k] ? labels.invalid : null);

  if (state.status === "sent") return <Notice tone="ok">{labels.sent}</Notice>;

  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="startedAt" value={startedAt} />
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <Field label={labels.name} htmlFor="c-name" error={err("name")}>
        <Input id="c-name" name="name" required autoComplete="name" aria-invalid={!!err("name")} />
      </Field>
      <Field label={labels.email} htmlFor="c-email" error={err("email")}>
        <Input id="c-email" name="email" type="email" required autoComplete="email" aria-invalid={!!err("email")} />
      </Field>
      <Field label={labels.phone} htmlFor="c-phone" error={err("phone")}>
        <Input id="c-phone" name="phone" type="tel" autoComplete="tel" />
      </Field>
      <Field label={labels.subject} htmlFor="c-subject" error={err("subject")}>
        <Input id="c-subject" name="subject" required aria-invalid={!!err("subject")} />
      </Field>
      <Field label={labels.message} htmlFor="c-message" error={err("message")} className="sm:col-span-2">
        <Textarea id="c-message" name="message" required rows={6} aria-invalid={!!err("message")} />
      </Field>
      {turnstileSiteKey && (
        <div className="sm:col-span-2">
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
          <div className="cf-turnstile" data-sitekey={turnstileSiteKey} data-theme="dark" data-language={locale} />
        </div>
      )}
      <p className="text-xs text-silver-2 sm:col-span-2">{labels.consent}</p>
      {state.status === "error" && <Notice tone="danger" className="sm:col-span-2">{labels.error}</Notice>}
      {state.status === "not_configured" && <Notice tone="warn" className="sm:col-span-2">{labels.notConfigured}</Notice>}
      {state.status === "rate_limited" && <Notice tone="warn" className="sm:col-span-2">{labels.rateLimited}</Notice>}
      <div className="sm:col-span-2">
        <Button type="submit" loading={pending}>{pending ? labels.sending : labels.send}</Button>
      </div>
    </form>
  );
}
