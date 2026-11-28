-- ════════════════════════════════════════════════════════════════════════
-- Row-level security. Default deny: every table has RLS on, and only the
-- policies below grant access. The service role bypasses RLS and is used
-- only by server code after explicit authorization checks.
-- ════════════════════════════════════════════════════════════════════════

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','customers','settings','content_pages','faq_items','vehicles','vehicle_images','maintenance_blocks',
    'reservations','reservation_events','reservation_pricing','renter_documents','document_reviews',
    'agreement_templates','rental_agreements','signatures','payments','refunds','deposit_authorizations',
    'deposit_captures','vehicle_inspections','inspection_items','inspection_photos','incidents','incident_evidence',
    'notifications','internal_notes','vehicle_registrations','audit_logs','stripe_events','testimonials','contact_messages','privacy_requests','privacy_incidents'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Writes from browsers are not allowed except the narrow column grants below.
revoke insert, update, delete on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;

-- ─── Identity ───────────────────────────────────────────────────────────
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
grant update (full_name, phone, locale) on public.profiles to authenticated;
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy customers_read on public.customers for select to authenticated using (profile_id = auth.uid() or public.is_staff());
grant update (full_name, phone, address_line, city, province, postal_code, country) on public.customers to authenticated;
create policy customers_update_own on public.customers for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- ─── Public content ─────────────────────────────────────────────────────
create policy settings_read on public.settings for select to anon, authenticated using (key not in ('compliance', 'private') or public.is_staff());
create policy content_pages_read on public.content_pages for select to anon, authenticated using (true);
create policy faq_read on public.faq_items for select to anon, authenticated using (is_published or public.is_staff());
create policy testimonials_read on public.testimonials for select to anon, authenticated using (status = 'approved' or public.is_staff());

create policy vehicles_read on public.vehicles for select to anon, authenticated using (is_published or public.is_staff());
create policy vehicle_images_read on public.vehicle_images for select to anon, authenticated
  using (exists (select 1 from public.vehicles v where v.id = vehicle_id and (v.is_published or public.is_staff())));

create policy maintenance_read on public.maintenance_blocks for select to authenticated using (public.is_staff());

-- ─── Customer-owned records (read-only from the browser) ────────────────
create policy reservations_read on public.reservations for select to authenticated
  using (customer_id = public.current_customer_id() or public.is_staff());

create policy reservation_events_read on public.reservation_events for select to authenticated using (public.is_staff());
create policy reservation_pricing_read on public.reservation_pricing for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reservations r where r.id = reservation_id and r.customer_id = public.current_customer_id()));

create policy documents_read on public.renter_documents for select to authenticated
  using (customer_id = public.current_customer_id() or public.is_staff());
create policy document_reviews_read on public.document_reviews for select to authenticated using (public.is_staff());

create policy agreement_templates_read on public.agreement_templates for select to authenticated using (public.is_staff());
create policy agreements_read on public.rental_agreements for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reservations r where r.id = reservation_id and r.customer_id = public.current_customer_id()));
create policy signatures_read on public.signatures for select to authenticated
  using (public.is_staff() or exists (
    select 1 from public.rental_agreements a join public.reservations r on r.id = a.reservation_id
    where a.id = agreement_id and r.customer_id = public.current_customer_id()));

create policy payments_read on public.payments for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reservations r where r.id = reservation_id and r.customer_id = public.current_customer_id()));
create policy refunds_read on public.refunds for select to authenticated
  using (public.is_staff() or exists (
    select 1 from public.payments p join public.reservations r on r.id = p.reservation_id
    where p.id = payment_id and r.customer_id = public.current_customer_id()));
create policy deposits_read on public.deposit_authorizations for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reservations r where r.id = reservation_id and r.customer_id = public.current_customer_id()));
create policy deposit_captures_read on public.deposit_captures for select to authenticated
  using (public.is_staff() or exists (
    select 1 from public.deposit_authorizations d join public.reservations r on r.id = d.reservation_id
    where d.id = deposit_id and r.customer_id = public.current_customer_id()));

create policy inspections_read on public.vehicle_inspections for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reservations r where r.id = reservation_id and r.customer_id = public.current_customer_id()));
create policy inspection_items_read on public.inspection_items for select to authenticated
  using (public.is_staff() or exists (
    select 1 from public.vehicle_inspections i join public.reservations r on r.id = i.reservation_id
    where i.id = inspection_id and r.customer_id = public.current_customer_id()));
create policy inspection_photos_read on public.inspection_photos for select to authenticated using (public.is_staff());

-- Renters see an incident only once they have been notified of it.
create policy incidents_read on public.incidents for select to authenticated
  using (public.is_staff() or (customer_id = public.current_customer_id() and renter_notified_at is not null));
create policy incident_evidence_read on public.incident_evidence for select to authenticated using (public.is_staff());

create policy notifications_read on public.notifications for select to authenticated
  using (public.is_staff() or customer_id = public.current_customer_id());

-- ─── Staff-only ─────────────────────────────────────────────────────────
create policy internal_notes_read on public.internal_notes for select to authenticated using (public.is_staff());
create policy vehicle_registrations_read on public.vehicle_registrations for select to authenticated using (public.is_staff());
create policy audit_read on public.audit_logs for select to authenticated using (public.is_staff());
create policy stripe_events_read on public.stripe_events for select to authenticated using (public.is_owner());
create policy contact_read on public.contact_messages for select to authenticated using (public.is_staff());
create policy privacy_requests_read on public.privacy_requests for select to authenticated using (public.is_staff() or customer_id = public.current_customer_id());
create policy privacy_incidents_read on public.privacy_incidents for select to authenticated using (public.is_owner());

-- Functions callable from the browser.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_vehicle_available(uuid, timestamptz, timestamptz) to anon, authenticated;
-- Policies call these helpers, so both roles need them (they return false/null for anonymous users).
grant execute on function public.is_staff(), public.is_owner(), public.current_customer_id() to anon, authenticated;

-- ─── Storage ────────────────────────────────────────────────────────────
-- vehicle-media: public photos of the car. Everything else is private and
-- reached only through short-lived signed URLs minted by server code.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('vehicle-media', 'vehicle-media', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('renter-documents', 'renter-documents', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('incident-evidence', 'incident-evidence', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('inspection-photos', 'inspection-photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "staff manage private buckets" on storage.objects for all to authenticated
  using (bucket_id in ('renter-documents', 'incident-evidence', 'inspection-photos', 'vehicle-media') and public.is_staff())
  with check (bucket_id in ('renter-documents', 'incident-evidence', 'inspection-photos', 'vehicle-media') and public.is_staff());
-- Renter documents live under "<customer_id>/..."; the renter may read their own.
create policy "renters read own documents" on storage.objects for select to authenticated
  using (bucket_id = 'renter-documents' and (storage.foldername(name))[1] = public.current_customer_id()::text);

-- Tables added by future migrations must not inherit browser write access.
alter default privileges in schema public revoke insert, update, delete on tables from anon, authenticated;
