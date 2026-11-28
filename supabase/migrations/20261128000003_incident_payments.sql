-- Payment requests for documented incidents (paid by the renter through Checkout).
alter table public.payments add column incident_id uuid references public.incidents (id);
alter table public.payments add constraint payments_incident_kind check ((kind = 'incident_charge') = (incident_id is not null));
create index payments_incident_idx on public.payments (incident_id) where incident_id is not null;
-- Renter has this long to respond before staff may approve a charge without a response (hours).
alter table public.incidents add column response_due_at timestamptz;
