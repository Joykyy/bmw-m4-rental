-- Behavioural checks for constraints and RLS. Any failure raises and aborts.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'admin@example.com');
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

do $$
declare v uuid; a uuid; b uuid; r1 uuid;
begin
  select id into v from public.vehicles where slug = 'bmw-m4-competition';
  select id into a from public.customers where profile_id = '11111111-1111-1111-1111-111111111111';
  select id into b from public.customers where profile_id = '22222222-2222-2222-2222-222222222222';
  if a is null or b is null then raise exception 'signup trigger did not create customers'; end if;

  insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
  values (v, a, 'pending_approval', '2026-12-10 15:00Z', '2026-12-12 15:00Z', '2026-12-12 19:00Z') returning id into r1;

  -- Overlap must be rejected by the exclusion constraint.
  begin
    insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
    values (v, b, 'pending_approval', '2026-12-12 17:00Z', '2026-12-14 15:00Z', '2026-12-14 19:00Z');
    raise exception 'FAIL: overlapping reservation accepted';
  exception when exclusion_violation then null; end;

  -- A draft does not hold dates, so it may overlap.
  insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
  values (v, b, 'draft', '2026-12-11 15:00Z', '2026-12-13 15:00Z', '2026-12-13 19:00Z');

  -- Back-to-back after the buffer is fine.
  insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
  values (v, b, 'pending_approval', '2026-12-12 19:00Z', '2026-12-13 19:00Z', '2026-12-13 23:00Z');

  -- Availability function.
  if public.is_vehicle_available(v, '2026-12-11 10:00Z', '2026-12-11 20:00Z') then raise exception 'FAIL: availability ignores reservation'; end if;
  if not public.is_vehicle_available(v, '2026-12-20 15:00Z', '2026-12-22 15:00Z') then raise exception 'FAIL: free dates reported busy'; end if;

  -- Maintenance blocks.
  insert into public.maintenance_blocks (vehicle_id, starts_at, ends_at, reason) values (v, '2026-12-20 00:00Z', '2026-12-21 00:00Z', 'Service');
  if public.is_vehicle_available(v, '2026-12-20 15:00Z', '2026-12-22 15:00Z') then raise exception 'FAIL: availability ignores maintenance'; end if;
  begin
    insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
    values (v, a, 'confirmed', '2026-12-20 15:00Z', '2026-12-22 15:00Z', '2026-12-22 19:00Z');
    raise exception 'FAIL: reservation over maintenance accepted';
  exception when exclusion_violation then null; end;

  -- Status transitions.
  begin
    update public.reservations set status = 'completed' where id = r1;
    raise exception 'FAIL: invalid transition accepted';
  exception when invalid_parameter_value then null; end;
  update public.reservations set status = 'pending_payment' where id = r1;
  if not exists (select 1 from public.reservation_events where reservation_id = r1 and to_status = 'pending_payment') then
    raise exception 'FAIL: transition not logged'; end if;

  -- Audit log is append-only.
  insert into public.audit_logs (action, entity_type) values ('test', 'test');
  begin
    delete from public.audit_logs;
    raise exception 'FAIL: audit log deletable';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;

-- Agreements: seeded draft template is active and unreviewed; one live agreement per reservation; one signature per role.
do $$ declare t uuid; r uuid; a uuid; begin
  select id into t from public.agreement_templates where is_active and name = 'standard';
  if t is null then raise exception 'FAIL: no active seeded template'; end if;
  if (select legal_reviewed from public.agreement_templates where id = t) then raise exception 'FAIL: seeded template marked reviewed'; end if;
  select id into r from public.reservations limit 1;
  insert into public.rental_agreements (reservation_id, template_id, template_version, rendered_fr, rendered_en, content_hash, status)
    values (r, t, 1, 'fr', 'en', 'h', 'sent') returning id into a;
  begin
    insert into public.rental_agreements (reservation_id, template_id, template_version, rendered_fr, rendered_en, content_hash, status) values (r, t, 1, 'fr', 'en', 'h2', 'sent');
    raise exception 'FAIL: two live agreements';
  exception when unique_violation then null; end;
  insert into public.signatures (agreement_id, signer_role, signer_name, language_signed, consent_text, content_hash) values (a, 'renter', 'X', 'fr', 'c', 'h');
  begin
    insert into public.signatures (agreement_id, signer_role, signer_name, language_signed, consent_text, content_hash) values (a, 'renter', 'Y', 'fr', 'c', 'h');
    raise exception 'FAIL: duplicate renter signature';
  exception when unique_violation then null; end;
  begin
    insert into public.agreement_templates (name, version, body_fr, body_en, is_active) values ('standard', 99, 'x', 'y', true);
    raise exception 'FAIL: two active templates';
  exception when unique_violation then null; end;
end $$;

-- Incidents: a renter cannot see an incident before being notified; payments for incidents must reference one.
do $$ declare r record; begin
  select res.id, res.vehicle_id, res.customer_id into r from public.reservations res join public.customers c on c.id = res.customer_id
    where c.profile_id = '11111111-1111-1111-1111-111111111111' limit 1;
  insert into public.incidents (reservation_id, vehicle_id, customer_id, type, description) values (r.id, r.vehicle_id, r.customer_id, 'cleaning', 'hidden draft');
  insert into public.incidents (reservation_id, vehicle_id, customer_id, type, description, renter_notified_at) values (r.id, r.vehicle_id, r.customer_id, 'fuel', 'notified', now());
  begin
    insert into public.payments (reservation_id, kind, amount_cents) values (r.id, 'incident_charge', 100);
    raise exception 'FAIL: incident payment without incident';
  exception when check_violation then null; end;
end $$;

-- RLS: Alice sees only her own reservation and customer row.
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select count(*) from public.reservations) <> 1 then raise exception 'FAIL: alice sees % reservations', (select count(*) from public.reservations); end if;
  if (select count(*) from public.customers) <> 1 then raise exception 'FAIL: alice sees other customers'; end if;
  if (select count(*) from public.maintenance_blocks) <> 0 then raise exception 'FAIL: customer sees maintenance'; end if;
  if (select count(*) from public.audit_logs) <> 0 then raise exception 'FAIL: customer sees audit log'; end if;
  if exists (select 1 from public.settings where key = 'compliance') then raise exception 'FAIL: compliance visible'; end if;
  if (select count(*) from public.incidents) <> 1 then raise exception 'FAIL: renter incident visibility %', (select count(*) from public.incidents); end if;
  if (select count(*) from public.agreement_templates) <> 0 then raise exception 'FAIL: customer sees templates'; end if;
  if (select count(*) from public.document_reviews) <> 0 then raise exception 'FAIL: customer sees document reviews'; end if;
end $$;
-- Alice cannot escalate her role or write reservations.
do $$ begin
  begin
    update public.profiles set role = 'owner' where id = auth.uid();
    raise exception 'FAIL: role escalation';
  exception when insufficient_privilege then null; end;
  begin
    update public.reservations set status = 'confirmed';
    raise exception 'FAIL: customer updated reservation';
  exception when insufficient_privilege then null; end;
  update public.profiles set full_name = 'Alice' where id = auth.uid();
end $$;

-- Admin sees everything.
set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$ begin
  if (select count(*) from public.reservations) < 3 then raise exception 'FAIL: admin cannot see reservations'; end if;
end $$;

-- Anonymous visitors: published vehicle only, no reservations.
reset role; set local role anon; set local request.jwt.claim.sub = '';
do $$ begin
  if (select count(*) from public.vehicles) <> 1 then raise exception 'FAIL: anon vehicle visibility'; end if;
  if (select count(*) from public.reservations) <> 0 then raise exception 'FAIL: anon sees reservations'; end if;
end $$;
rollback;
\echo 'ALL DATABASE TESTS PASSED'
