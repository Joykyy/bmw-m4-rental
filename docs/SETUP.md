# Setup and deployment

This guide takes the platform from a fresh clone to a working deployment in
**Stripe test mode**. Every integration is optional at build time: if one is missing,
the related feature is turned off in the UI and flagged in Admin. It is never simulated.

## 1. Requirements

- Node.js 22+ and npm
- A Supabase project. A Canadian region (`ca-central-1`) is recommended for Law 25.
- A Stripe account (test mode first)
- A Resend account and a verified sending domain
- Optional: Cloudflare Turnstile (anti-spam) and Upstash Redis (shared rate limiting)
- Hosting: Vercel is assumed for cron jobs (`vercel.json`). Any Node host works if you
  call the cron URLs yourself.

## 2. Local install

```bash
npm install
cp .env.example .env.local   # fill in the values below
npm run dev                  # http://localhost:3000 → redirects to /fr
```

Without Supabase configured, the public site works with the launch vehicle data, and
the admin area shows a "not connected" notice.

## 3. Supabase

1. Create the project. Copy the **URL**, **anon key** and **service role key** into
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
   `SUPABASE_SERVICE_ROLE_KEY`. The service role key is server-only: never prefix it
   with `NEXT_PUBLIC_`.
2. Apply the migrations in order, then the seed:
   ```bash
   supabase link --project-ref <ref>
   supabase db push            # applies supabase/migrations/*
   psql "$DATABASE_URL" -f supabase/seed.sql
   ```
   The migrations create the tables, Row Level Security, the double-booking exclusion
   constraint, the status-transition guard, and the storage buckets (one public bucket
   for vehicle photos and three private ones).
3. **Auth settings** (Dashboard → Authentication):
   - Site URL: your production URL.
   - Redirect URLs: `https://<your-domain>/auth/callback` (and `http://localhost:3000/auth/callback` for development).
   - Keep email confirmation on.
   - Set up custom SMTP (for example Resend's SMTP) so auth emails come from your domain.
4. **Create the owner account.** Sign up on the site with the owner's email, confirm it,
   then run in the SQL editor:
   ```sql
   update public.profiles set role = 'owner'
   where id = (select id from auth.users where email = 'owner@example.com');
   ```
   Additional staff use the role `admin` (the same statement with `'admin'`). Only the
   owner can edit taxes, compliance, agreement template activation and legal-review
   flags.

## 4. Stripe (test mode)

1. Dashboard → Developers → API keys: copy the **test** publishable and secret keys into
   `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and `STRIPE_SECRET_KEY`.
2. Create a webhook endpoint at `https://<your-domain>/api/stripe/webhook` with these events:
   - `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.async_payment_failed`, `checkout.session.expired`
   - `payment_intent.succeeded`, `payment_intent.amount_capturable_updated`,
     `payment_intent.payment_failed`, `payment_intent.canceled`
   - `charge.refunded`, `charge.captured`, `charge.dispute.created`
   - `refund.created`, `refund.updated`, `refund.failed`

   Copy the signing secret into `STRIPE_WEBHOOK_SECRET`. For local testing, run
   `stripe listen --forward-to localhost:3000/api/stripe/webhook` and use the secret it prints.
3. Set `STRIPE_STATEMENT_DESCRIPTOR_SUFFIX` (letters, digits and spaces, up to 22 characters).
4. **Deposit holds.** The deposit is a separate card authorization (`capture_method=manual`).
   - A standard online card hold lasts about **7 days**, and less for some
     merchant-initiated Visa cases.
   - The platform requests **extended authorization** (up to 30 days) when the card
     supports it. This requires Stripe's **IC+ pricing**: ask Stripe to enable it.
   - The real deadline Stripe returns (`capture_before`) is stored and shown.
   - Admin flags any hold that would expire before the return inspection finishes.
   - Renters can only authorize within `depositHoldWindowHours` before pickup
     (default 24).
   - One capture per hold, with the remainder released automatically. Holds are card-only.
5. Test with Stripe's test cards (e.g. `4242 4242 4242 4242`, and `4000 0000 0000 9995` for
   declines). Check that:
   - a booking becomes **Confirmed** only after the webhook arrives;
   - a refund shows as confirmed only after Stripe reports success;
   - releasing a deposit cancels the PaymentIntent.
6. **Going live:** switch to live keys, create a live webhook endpoint, and re-test
   with a small real payment and refund. The admin header shows "Stripe test mode" or
   "live mode".

## 5. Email (Resend)

Set `RESEND_API_KEY`, `EMAIL_FROM` (a verified domain) and `ADMIN_NOTIFICATION_EMAIL`.
Every email attempt is recorded in the `notifications` table as sent, failed or skipped.
Emails never contain document images, licence numbers or other sensitive data.

## 6. Optional services

- **Turnstile:** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` protect the
  contact form and sign-up.
- **Upstash Redis:** `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without them,
  rate limiting is per server instance only, which is weak on serverless. Configure
  Upstash in production.
- **Google Maps embed:** `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` (restrict it to your domain).

## 7. Cron jobs

Set `CRON_SECRET` to a long random string. Vercel sends it as a Bearer token. The
schedules are in `vercel.json`:

| Route | Schedule | What it does |
|---|---|---|
| `/api/cron/expire-holds` | every 15 min | Cancels unverified or unpaid requests whose hold expired. It closes open Checkout sessions and re-checks Stripe first. |
| `/api/cron/reminders` | hourly | Sends the deposit-window email, the pickup reminder (about 24 h before), the return reminder (about 6 h before) and expiring-document notices. Each is sent once. |
| `/api/cron/retention` | daily | Deletes renter documents once the retention period has passed since the last rental, unless anything is open. Removes abandoned uploads. |

## 8. Before opening bookings

Online bookings are **off by default** (`bookingsEnabled: false`). The switch in Admin →
Settings → Booking stays locked until the owner confirms commercial insurance and legal
review in Admin → Settings → Compliance. Work through `docs/LEGAL_REVIEW.md` first.

Then:

1. Fill in Admin → Settings: business details (legal name, GST/QST numbers, privacy
   officer), booking rules, eligibility, fees, and private pickup/return instructions.
2. Admin → Fleet: upload real photos of the car and complete the specs. Unknown specs show
   as "to be confirmed". Nothing is invented.
3. Admin → Content: edit the policies, privacy and terms pages. Have the agreement
   template reviewed, save the reviewed text as a new version, activate it, and mark it
   reviewed.
4. Run a full test booking in Stripe test mode: request, documents, approval, signature,
   payment, deposit, pickup inspection, return inspection, release.

## 9. Tests

```bash
npm run typecheck     # next typegen + tsc
npm run lint
npm test              # unit tests (pricing, availability, verification, agreements, uploads, webhook, reports…)
PGHOST=/tmp PGPORT=5499 PGUSER=postgres npm run test:db   # migrations + RLS tests on a throwaway PostgreSQL 16
```

## Credentials checklist

| Variable | Where it comes from | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | your domain | yes |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API | yes (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API | **no** |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe → API keys | yes |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe → API keys / Webhooks | **no** |
| `STRIPE_STATEMENT_DESCRIPTOR_SUFFIX` | you choose | no |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFICATION_EMAIL` | Resend | **no** |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare | site key yes / secret **no** |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash | **no** |
| `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` | Google Cloud | yes (restrict by domain) |
| `CRON_SECRET` | you generate | **no** |
