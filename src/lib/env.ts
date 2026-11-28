/**
 * Central place to read environment variables and to know which external
 * integrations are configured. Features whose credentials are missing are
 * disabled in the UI rather than simulated.
 */
export const env = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "",
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
  mapsEmbedKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY ?? "",
};

export const integrations = {
  supabase: Boolean(env.supabaseUrl && env.supabaseAnonKey),
  stripe: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
  email: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  turnstile: Boolean(env.turnstileSiteKey && process.env.TURNSTILE_SECRET_KEY),
  maps: Boolean(env.mapsEmbedKey),
  rateLimit: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN),
};

export const stripeMode = (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live_")
  ? "live"
  : "test";
