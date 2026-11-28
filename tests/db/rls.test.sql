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

  -- A non-blocking request may overlap (it has not taken the dates yet).
  insert into public.reservations (vehicle_id, customer_id, status, pickup_at, return_at, blocked_until)
  values (v, b, 'requested', '2026-12-11 15:00Z', '2026-12-13 15:00Z', '2026-12-13 19:00Z');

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

-- RLS: Alice sees only her own reservation and customer row.
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  if (select count(*) from public.reservations) <> 1 then raise exception 'FAIL: alice sees % reservations', (select count(*) from public.reservations); end if;
  if (select count(*) from public.customers) <> 1 then raise exception 'FAIL: alice sees other customers'; end if;
  if (select count(*) from public.maintenance_blocks) <> 0 then raise exception 'FAIL: customer sees maintenance'; end if;
  if (select count(*) from public.audit_logs) <> 0 then raise exception 'FAIL: customer sees audit log'; end if;
  if exists (select 1 from public.settings where key = 'compliance') then raise exception 'FAIL: compliance visible'; end if;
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
