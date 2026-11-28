"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { Locale } from "@/lib/i18n/config";

type L = Record<string, string>;

function Message({ state, l }: { state: AuthState; l: L }) {
  if (state.status === "check_email") return <Notice tone="ok">{l.checkEmail}</Notice>;
  if (state.status === "not_configured") return <Notice tone="warn">{l.notConfigured}</Notice>;
  if (state.status === "rate_limited") return <Notice tone="warn">{l.rateLimited}</Notice>;
  if (state.status === "error") {
    const key = { credentials: "errorCredentials", invalid: "errorInvalid", password: "errorPassword" }[state.message ?? ""] ?? "errorGeneric";
    return <Notice tone="danger">{l[key]}</Notice>;
  }
  return null;
}

export function SignInForm({ locale, l, next }: { locale: Locale; l: L; next?: string }) {
  const [state, action, pending] = useActionState(signIn, { status: "idle" } as AuthState);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Message state={state} l={l} />
      <Field label={l.email} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label={l.password} htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
      <Button type="submit" loading={pending} className="w-full">{l.signIn}</Button>
      <div className="flex flex-col gap-2 text-sm text-silver sm:flex-row sm:justify-between">
        <Link href={`/${locale}/reset-password`} className="hover:text-paper">{l.forgot}</Link>
        <Link href={`/${locale}/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="hover:text-paper">{l.noAccount} <span className="text-paper underline decoration-gold/50 underline-offset-4">{l.signUp}</span></Link>
      </div>
    </form>
  );
}

export function SignUpForm({ locale, l, next }: { locale: Locale; l: L; next?: string }) {
  const [state, action, pending] = useActionState(signUp, { status: "idle" } as AuthState);
  if (state.status === "check_email") return <Message state={state} l={l} />;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Message state={state} l={l} />
      <Field label={l.fullName} htmlFor="fullName"><Input id="fullName" name="fullName" autoComplete="name" required /></Field>
      <Field label={l.email} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Field label={l.password} htmlFor="password" hint={l.passwordHint}><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Checkbox name="consent" required label={<>{l.consent} <Link href={`/${locale}/privacy`} className="text-paper underline underline-offset-4">↗</Link></>} />
      <Button type="submit" loading={pending} className="w-full">{l.signUp}</Button>
      <p className="text-sm text-silver">{l.haveAccount} <Link href={`/${locale}/login`} className="text-paper underline decoration-gold/50 underline-offset-4">{l.signIn}</Link></p>
    </form>
  );
}

export function ResetForm({ locale, l }: { locale: Locale; l: L }) {
  const [state, action, pending] = useActionState(requestPasswordReset, { status: "idle" } as AuthState);
  if (state.status === "check_email") return <Message state={state} l={l} />;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <Message state={state} l={l} />
      <Field label={l.email} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Button type="submit" loading={pending} className="w-full">{l.sendReset}</Button>
    </form>
  );
}

export function NewPasswordForm({ locale, l }: { locale: Locale; l: L }) {
  const [state, action, pending] = useActionState(updatePassword, { status: "idle" } as AuthState);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="locale" value={locale} />
      <Message state={state} l={l} />
      <Field label={l.newPassword} htmlFor="password" hint={l.passwordHint}><Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Button type="submit" loading={pending} className="w-full">{l.savePassword}</Button>
    </form>
  );
}
