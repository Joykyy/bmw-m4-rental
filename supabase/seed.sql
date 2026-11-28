-- Launch data from the business brief. Specs the brief did not provide are
-- left NULL so the site shows "to be confirmed" until the owner fills them in.
insert into public.vehicles (slug, make, model, trim, transmission_fr, transmission_en, daily_rate_cents, deposit_cents, min_days, status,
  headline_fr, headline_en, is_published)
values ('bmw-m4-competition', 'BMW', 'M4', 'Competition', 'Automatique', 'Automatic', 45000, 400000, 1, 'available',
  'La performance M, sans compromis.', 'M performance, uncompromised.', true)
on conflict (slug) do nothing;

-- Bookings stay closed until the owner confirms insurance and legal review in Admin → Settings.
insert into public.settings (key, value) values ('booking', '{"bookingsEnabled": false}'::jsonb) on conflict (key) do nothing;
