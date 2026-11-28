-- ════════════════════════════════════════════════════════════════════════
-- BMW M4 rental platform: core schema
-- Money: integer cents (CAD). Time: timestamptz (UTC), shown in America/Toronto.
-- All writes that change status or money go through server code with the
-- service role; RLS below governs what signed-in users can READ (and the
-- few columns they may edit on their own profile).
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists btree_gist;

-- ─── Enums ──────────────────────────────────────────────────────────────
create type public.user_role as enum ('owner', 'admin', 'customer');
create type public.vehicle_status as enum ('available', 'reserved', 'rented', 'maintenance', 'unavailable');
create type public.reservation_status as enum (
  'draft', 'requested', 'pending_verification', 'pending_approval', 'pending_payment',
  'confirmed', 'active', 'completed', 'cancelled', 'rejected', 'disputed'
);
create type public.document_status as enum ('not_submitted', 'submitted', 'under_review', 'approved', 'rejected', 'expired');
create type public.document_type as enum ('drivers_licence_front', 'drivers_licence_back', 'proof_of_insurance', 'faq27_endorsement', 'additional_driver_licence', 'other');
create type public.verification_status as enum ('not_started', 'pending', 'approved', 'rejected', 'more_info_requested');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'cancelled', 'partially_refunded', 'refunded');
create type public.payment_kind as enum ('rental', 'incident_charge', 'other');
create type public.refund_status as enum ('pending', 'requires_action', 'succeeded', 'failed', 'canceled');
create type public.deposit_status as enum (
  'not_required', 'pending_authorization', 'authorized', 'authorization_failed',
  'partially_captured', 'fully_captured', 'released', 'expired', 'under_review'
);
create type public.incident_type as enum ('damage', 'excess_mileage', 'late_return', 'cleaning', 'lost_key', 'fuel', 'other');
create type public.incident_status as enum (
  'reported', 'under_review', 'awaiting_renter_response', 'approved_for_charge',
  'charge_submitted', 'charge_successful', 'charge_failed', 'disputed', 'resolved'
);
create type public.inspection_kind as enum ('pickup', 'return');
create type public.item_condition as enum ('not_checked', 'ok', 'minor_wear', 'damage');
create type public.agreement_status as enum ('draft', 'sent', 'signed', 'void');

-- ─── Helpers ────────────────────────────────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ─── Identity ───────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text,
  phone text,
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  email text not null,
  full_name text,
  phone text,
  date_of_birth date,
  address_line text,
  city text,
  province text,
  postal_code text,
  country text default 'CA',
  licence_number text,
  licence_country text,
  licence_province text,
  licence_issued_on date,
  licence_expires_on date,
  verification_status public.verification_status not null default 'not_started',
  verification_notes text,
  verified_at timestamptz,
  verified_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_email_idx on public.customers (lower(email));
create trigger customers_updated before update on public.customers for each row execute function public.set_updated_at();

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('owner', 'admin'));
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

create or replace function public.current_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.customers where profile_id = auth.uid();
$$;

-- New auth users get a profile and a customer record.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (new.id, new.raw_user_meta_data ->> 'full_name', coalesce(nullif(new.raw_user_meta_data ->> 'locale', ''), 'fr'));
  insert into public.customers (profile_id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ─── Settings & content ─────────────────────────────────────────────────
create table public.settings (
  key text primary key check (key in ('business', 'booking', 'eligibility', 'taxes', 'fees', 'compliance', 'private')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.content_pages (
  slug text primary key check (slug in ('policies', 'privacy', 'terms', 'about')),
  body_fr text not null default '',
  body_en text not null default '',
  legal_reviewed boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'general',
  question_fr text not null,
  question_en text not null,
  answer_fr text not null,
  answer_en text not null,
  sort_order int not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger faq_updated before update on public.faq_items for each row execute function public.set_updated_at();

-- ─── Fleet ──────────────────────────────────────────────────────────────
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  make text not null,
  model text not null,
  trim text,
  year int check (year between 1990 and 2100),
  transmission_fr text, transmission_en text,
  fuel_type_fr text, fuel_type_en text,
  seats int check (seats between 1 and 9),
  mileage_km_per_day int check (mileage_km_per_day >= 0),
  daily_rate_cents int not null check (daily_rate_cents > 0),
  weekly_rate_cents int check (weekly_rate_cents > 0),
  monthly_rate_cents int check (monthly_rate_cents > 0),
  deposit_cents int not null check (deposit_cents >= 0),
  min_days int not null default 1 check (min_days >= 1),
  status public.vehicle_status not null default 'available',
  headline_fr text, headline_en text,
  description_fr text, description_en text,
  specs jsonb not null default '[]'::jsonb,
  features jsonb not null default '[]'::jsonb,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger vehicles_updated before update on public.vehicles for each row execute function public.set_updated_at();

create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  alt_fr text, alt_en text,
  category text not null default 'exterior' check (category in ('exterior', 'interior', 'dashboard', 'seats', 'wheels', 'rear', 'front', 'side', 'performance', 'other')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index vehicle_images_vehicle_idx on public.vehicle_images (vehicle_id, sort_order);

create table public.maintenance_blocks (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  kind text not null default 'maintenance' check (kind in ('maintenance', 'unavailable')),
  period tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (vehicle_id with =, period with &&)
);

-- ─── Reservations ───────────────────────────────────────────────────────
create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('M4-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),
  vehicle_id uuid not null references public.vehicles (id),
  customer_id uuid not null references public.customers (id),
  status public.reservation_status not null default 'requested',
  pickup_at timestamptz not null,
  return_at timestamptz not null,
  -- End of the blocked window: return time plus the turnaround buffer in force when booked.
  blocked_until timestamptz not null,
  blocked_period tstzrange generated always as (tstzrange(pickup_at, blocked_until, '[)')) stored,
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  add_on_codes text[] not null default '{}',
  additional_drivers jsonb not null default '[]'::jsonb,
  customer_notes text,
  -- Unconfirmed requests hold the dates only until this time (expired by cron).
  hold_expires_at timestamptz,
  payment_due_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id),
  rejection_reason text,
  cancelled_at timestamptz,
  cancellation_reason text,
  cancellation_requested_at timestamptz,
  modification_request text,
  actual_pickup_at timestamptz,
  actual_return_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_at > pickup_at),
  check (blocked_until >= return_at),
  -- Double-booking guard: no two calendar-blocking reservations may overlap for a vehicle.
  constraint reservations_no_overlap exclude using gist (vehicle_id with =, blocked_period with &&)
    where (status in ('requested', 'pending_verification', 'pending_approval', 'pending_payment', 'confirmed', 'active'))
);
create index reservations_customer_idx on public.reservations (customer_id, created_at desc);
create index reservations_status_idx on public.reservations (status, pickup_at);
create index reservations_vehicle_period_idx on public.reservations using gist (vehicle_id, blocked_period);
create trigger reservations_updated before update on public.reservations for each row execute function public.set_updated_at();

-- A reservation cannot start blocking dates that collide with maintenance.
create or replace function public.reservations_check_maintenance() returns trigger
language plpgsql as $$
begin
  if new.status in ('requested', 'pending_verification', 'pending_approval', 'pending_payment', 'confirmed', 'active') and exists (
    select 1 from public.maintenance_blocks m where m.vehicle_id = new.vehicle_id and m.period && tstzrange(new.pickup_at, new.blocked_until, '[)')
  ) then
    raise exception 'vehicle unavailable (maintenance)' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger reservations_maintenance_guard before insert or update of status, pickup_at, return_at, blocked_until, vehicle_id
  on public.reservations for each row execute function public.reservations_check_maintenance();

create or replace function public.maintenance_check_reservations() returns trigger
language plpgsql as $$
begin
  if exists (
    select 1 from public.reservations r
    where r.vehicle_id = new.vehicle_id and r.blocked_period && tstzrange(new.starts_at, new.ends_at, '[)')
      and r.status in ('requested', 'pending_verification', 'pending_approval', 'pending_payment', 'confirmed', 'active')
  ) then
    raise exception 'maintenance overlaps an active reservation' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger maintenance_reservation_guard before insert or update on public.maintenance_blocks
  for each row execute function public.maintenance_check_reservations();

-- Allowed status transitions (anything else is rejected by the database).
create or replace function public.reservations_check_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'draft' then new.status in ('requested', 'cancelled')
    when 'requested' then new.status in ('pending_verification', 'pending_approval', 'cancelled', 'rejected')
    when 'pending_verification' then new.status in ('pending_approval', 'cancelled', 'rejected')
    when 'pending_approval' then new.status in ('pending_payment', 'pending_verification', 'cancelled', 'rejected')
    when 'pending_payment' then new.status in ('confirmed', 'cancelled', 'rejected')
    when 'confirmed' then new.status in ('active', 'cancelled', 'disputed')
    when 'active' then new.status in ('completed', 'disputed')
    when 'completed' then new.status in ('disputed')
    when 'disputed' then new.status in ('completed', 'cancelled')
    else false
  end;
  if not ok then
    raise exception 'invalid reservation status transition % -> %', old.status, new.status using errcode = '22023';
  end if;
  insert into public.reservation_events (reservation_id, from_status, to_status, actor_id)
  values (new.id, old.status, new.status, auth.uid());
  return new;
end $$;

create table public.reservation_events (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  from_status public.reservation_status,
  to_status public.reservation_status,
  actor_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index reservation_events_res_idx on public.reservation_events (reservation_id, created_at);
create trigger reservations_transition before update of status on public.reservations
  for each row execute function public.reservations_check_transition();

create table public.reservation_pricing (
  reservation_id uuid primary key references public.reservations (id) on delete cascade,
  billable_days int not null,
  rental_subtotal_cents int not null,
  services_subtotal_cents int not null default 0,
  discount_cents int not null default 0,
  tax_total_cents int not null,
  rental_total_cents int not null,
  deposit_cents int not null,
  breakdown jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Public availability check: returns only true/false, never reservation details.
create or replace function public.is_vehicle_available(p_vehicle_id uuid, p_start timestamptz, p_end timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  with buffer as (
    select make_interval(hours => coalesce((select (value ->> 'turnaroundHours')::int from public.settings where key = 'booking'), 4)) as b
  )
  select p_end > p_start
    and exists (select 1 from public.vehicles v where v.id = p_vehicle_id and v.is_published and v.status not in ('maintenance', 'unavailable'))
    and not exists (
      select 1 from public.reservations r, buffer
      where r.vehicle_id = p_vehicle_id
        and r.status in ('requested', 'pending_verification', 'pending_approval', 'pending_payment', 'confirmed', 'active')
        and r.blocked_period && tstzrange(p_start, p_end + buffer.b, '[)')
    )
    and not exists (
      select 1 from public.maintenance_blocks m
      where m.vehicle_id = p_vehicle_id and m.period && tstzrange(p_start, p_end, '[)')
    );
$$;

-- ─── Verification ───────────────────────────────────────────────────────
create table public.renter_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  reservation_id uuid references public.reservations (id) on delete set null,
  doc_type public.document_type not null,
  storage_path text not null unique,
  file_name text,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 15728640),
  status public.document_status not null default 'submitted',
  expires_on date,
  review_notes text,
  rejection_reason text,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index renter_documents_customer_idx on public.renter_documents (customer_id, doc_type);
create index renter_documents_status_idx on public.renter_documents (status);
create trigger renter_documents_updated before update on public.renter_documents for each row execute function public.set_updated_at();

create table public.document_reviews (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.renter_documents (id) on delete cascade,
  reviewer_id uuid references public.profiles (id),
  from_status public.document_status,
  to_status public.document_status not null,
  notes text,
  created_at timestamptz not null default now()
);

create table public.agreement_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'standard',
  version int not null,
  body_fr text not null,
  body_en text not null,
  is_active boolean not null default false,
  legal_reviewed boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (name, version)
);
create unique index agreement_templates_one_active on public.agreement_templates (name) where is_active;

create table public.rental_agreements (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  template_id uuid not null references public.agreement_templates (id),
  template_version int not null,
  rendered_fr text not null,
  rendered_en text not null,
  content_hash text not null,
  status public.agreement_status not null default 'draft',
  legal_reviewed_template boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index rental_agreements_one_live on public.rental_agreements (reservation_id) where status <> 'void';

create table public.signatures (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.rental_agreements (id) on delete cascade,
  signer_role text not null check (signer_role in ('renter', 'staff')),
  signer_name text not null,
  signer_email text,
  signer_profile_id uuid references public.profiles (id),
  language_signed text not null check (language_signed in ('fr', 'en')),
  consent_text text not null,
  content_hash text not null,
  ip_address inet,
  user_agent text,
  signed_at timestamptz not null default now(),
  unique (agreement_id, signer_role)
);

-- ─── Payments ───────────────────────────────────────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id),
  kind public.payment_kind not null default 'rental',
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  amount_cents int not null check (amount_cents > 0),
  amount_refunded_cents int not null default 0 check (amount_refunded_cents >= 0),
  currency text not null default 'cad',
  status public.payment_status not null default 'pending',
  receipt_url text,
  failure_message text,
  paid_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_refunded_cents <= amount_cents)
);
create index payments_reservation_idx on public.payments (reservation_id);
create trigger payments_updated before update on public.payments for each row execute function public.set_updated_at();

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  stripe_refund_id text unique,
  amount_cents int not null check (amount_cents > 0),
  reason text not null,
  status public.refund_status not null default 'pending',
  failure_reason text,
  idempotency_key text not null unique,
  requested_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_payment_idx on public.refunds (payment_id);
create trigger refunds_updated before update on public.refunds for each row execute function public.set_updated_at();

create table public.deposit_authorizations (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  amount_requested_cents int not null check (amount_requested_cents > 0),
  amount_authorized_cents int not null default 0,
  amount_captured_cents int not null default 0,
  status public.deposit_status not null default 'pending_authorization',
  extended_authorization boolean,
  capture_before timestamptz,
  authorized_at timestamptz,
  captured_at timestamptz,
  released_at timestamptz,
  failure_message text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_captured_cents <= greatest(amount_authorized_cents, amount_requested_cents))
);
create index deposit_auth_reservation_idx on public.deposit_authorizations (reservation_id);
create unique index deposit_auth_one_live on public.deposit_authorizations (reservation_id)
  where status in ('pending_authorization', 'authorized', 'under_review');
create trigger deposit_auth_updated before update on public.deposit_authorizations for each row execute function public.set_updated_at();

-- ─── Incidents ──────────────────────────────────────────────────────────
create table public.vehicle_inspections (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id),
  vehicle_id uuid not null references public.vehicles (id),
  kind public.inspection_kind not null,
  inspector_id uuid references public.profiles (id),
  inspector_name text,
  odometer_km int check (odometer_km >= 0),
  fuel_eighths int check (fuel_eighths between 0 and 8),
  notes text,
  renter_acknowledged_at timestamptz,
  renter_ack_name text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (reservation_id, kind)
);
create trigger inspections_updated before update on public.vehicle_inspections for each row execute function public.set_updated_at();

create table public.inspection_items (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.vehicle_inspections (id) on delete cascade,
  area text not null,
  condition public.item_condition not null default 'not_checked',
  notes text,
  damage_marks jsonb not null default '[]'::jsonb,
  unique (inspection_id, area)
);

create table public.inspection_photos (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.vehicle_inspections (id) on delete cascade,
  item_id uuid references public.inspection_items (id) on delete set null,
  storage_path text not null unique,
  caption text,
  created_at timestamptz not null default now()
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('INC-' || upper(substr(md5(gen_random_uuid()::text), 1, 6))),
  reservation_id uuid not null references public.reservations (id),
  vehicle_id uuid not null references public.vehicles (id),
  customer_id uuid not null references public.customers (id),
  inspection_id uuid references public.vehicle_inspections (id),
  type public.incident_type not null,
  occurred_at timestamptz,
  description text not null,
  contract_clause text,
  proposed_charge_cents int check (proposed_charge_cents >= 0),
  charge_calculation text,
  status public.incident_status not null default 'reported',
  renter_notified_at timestamptz,
  renter_notification_method text,
  renter_response text,
  renter_responded_at timestamptz,
  basis_confirmed_at timestamptz,
  basis_confirmed_by uuid references public.profiles (id),
  charged_cents int not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index incidents_reservation_idx on public.incidents (reservation_id);
create index incidents_status_idx on public.incidents (status);
create trigger incidents_updated before update on public.incidents for each row execute function public.set_updated_at();

create table public.incident_evidence (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents (id) on delete cascade,
  kind text not null check (kind in ('photo', 'inspection', 'receipt', 'estimate', 'document')),
  storage_path text not null unique,
  file_name text,
  mime_type text,
  description text,
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.deposit_captures (
  id uuid primary key default gen_random_uuid(),
  deposit_id uuid not null references public.deposit_authorizations (id),
  incident_id uuid references public.incidents (id),
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  failure_message text,
  idempotency_key text not null unique,
  confirmed_by uuid references public.profiles (id),
  confirmation_text text not null,
  created_at timestamptz not null default now()
);
-- Stripe allows one capture per standard authorization; mirror that here.
create unique index deposit_captures_one_per_deposit on public.deposit_captures (deposit_id) where status <> 'failed';

-- Staff-only notes about any record (kept out of customer-readable tables).
create table public.internal_notes (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('reservation', 'customer', 'incident', 'vehicle', 'document')),
  entity_id uuid not null,
  body text not null,
  author_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index internal_notes_entity_idx on public.internal_notes (entity_type, entity_id, created_at desc);

-- Registration details, staff only.
create table public.vehicle_registrations (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  vin text,
  plate text,
  saaq_rental_use_confirmed boolean not null default false,
  insurance_policy_ref text,
  updated_at timestamptz not null default now()
);

-- ─── Notifications, audit, integrations ─────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  reservation_id uuid references public.reservations (id) on delete set null,
  template text not null,
  locale text not null,
  to_email text not null,
  subject text not null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_id text,
  error text,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);
create index notifications_reservation_idx on public.notifications (reservation_id, created_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
-- Append-only, even for the service role.
create or replace function public.audit_logs_immutable() returns trigger language plpgsql as $$
begin raise exception 'audit_logs is append-only'; end $$;
create trigger audit_logs_no_update before update or delete on public.audit_logs for each row execute function public.audit_logs_immutable();

create table public.stripe_events (
  id text primary key,
  type text not null,
  livemode boolean not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  reservation_id uuid references public.reservations (id) on delete set null,
  display_name text not null,
  body text not null,
  language text not null check (language in ('fr', 'en')),
  rating int check (rating between 1 and 5),
  rented_on date,
  consent_to_publish boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  check (status <> 'approved' or consent_to_publish)
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  locale text not null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

-- Law 25: access/deletion requests and confidentiality incident register.
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers (id) on delete set null,
  email text not null,
  kind text not null check (kind in ('access', 'correction', 'deletion', 'withdraw_consent')),
  details text,
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'refused')),
  response text,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.privacy_incidents (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz,
  discovered_at timestamptz not null default now(),
  description text not null,
  personal_info_involved text,
  persons_affected int,
  risk_of_serious_injury boolean,
  cai_notified_at timestamptz,
  persons_notified_at timestamptz,
  measures_taken text,
  recorded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
