import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;

/** Server-side Stripe client, or null when the secret key is not configured. The API version is pinned by the SDK. */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "m4-rental-platform" } });
  return client;
}

/** Up to 22 characters, letters/digits/spaces only, appended to the account's statement descriptor. */
export function statementSuffix(): string | undefined {
  const s = (process.env.STRIPE_STATEMENT_DESCRIPTOR_SUFFIX ?? "").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, 22);
  return s || undefined;
}

export type { Stripe };
