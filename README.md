# BMW M4 Competition rental platform · Montréal

This is a bilingual (French first, English) rental website and management platform for
a single premium vehicle. It has a public site, a renter dashboard, and a staff admin
area.

**Launch parameters** (all editable in Admin → Settings): $450 CAD per day, a $4,000 CAD
deposit hold, America/Toronto time, and manual approval of every request.

## What it does

- **Public site:** home, vehicle page with gallery, requirements, FAQ, policies,
  about, contact, privacy and terms. It has SEO metadata, a sitemap, hreflang links and
  a share image.
- **Booking:**
  - Live availability checked on the server.
  - Double bookings are blocked by a PostgreSQL exclusion constraint.
  - The price breakdown includes taxes, and the deposit is shown separately.
- **Verification:**
  - Renters upload documents (licence, insurance, Q.E.F. 27 if required) straight to
    private storage.
  - Staff review each document with expiry dates. Every view uses a short-lived
    signed URL and is audited.
- **Agreements:**
  - Templates are versioned and generated per reservation.
  - Renters sign on a French-first page by typing their name and giving explicit
    consent.
  - Each signature stores a hash of the exact text, the time, IP address and browser.
- **Payments (Stripe):**
  - The rental is paid through Checkout.
  - The deposit is a separate manual-capture hold, using extended authorization when
    available.
  - Webhooks are verified and processed once each.
  - Refunds, deposit releases and single partial captures require confirmation and
    are tied to documented incidents.
- **Operations:**
  - Pickup and return inspections with photos and a comparison between them.
  - An incident workflow where the renter is notified and can respond.
  - A deposits monitor, an overview dashboard, monthly reports and CSV exports.
- **Automation:** expiry of unpaid or unverified holds, reminders, the deposit-window
  email, document expiry notices and document retention cleanup.

## Principles built into the code

- Nothing is shown as paid, held, refunded or captured until Stripe confirms it.
- There are no fake reviews, statistics, availability or specifications.
- No insurance or legal claims are made. Draft legal content is labelled as a draft.
  Online bookings stay off until the owner confirms insurance and legal review.
- No secrets reach the browser, and no card data touches the server.
- Every browser write goes through server actions. Row Level Security protects every
  table, and admin and financial actions are audited.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres,
Auth, Storage), Stripe, Resend, Zod, Vitest.

## Getting started

See **[docs/SETUP.md](docs/SETUP.md)** for configuration, Supabase, Stripe, cron jobs
and the credentials checklist. Before launch, also work through
**[docs/LEGAL_REVIEW.md](docs/LEGAL_REVIEW.md)** for insurance, tax, contract and
Law 25 items to confirm with professionals.

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Project layout

```
src/app/[locale]/(site)   public pages, booking, renter dashboard
src/app/[locale]/admin    staff area
src/app/api               Stripe webhook, cron jobs, CSV export
src/lib                   pricing, availability, verification, agreements, Stripe sync, uploads, i18n
src/lib/actions           server actions (every one checks auth first)
supabase/migrations       schema, RLS, storage buckets
tests/unit, tests/db      Vitest unit tests, PostgreSQL RLS/constraint tests
```
