-- A payout that didn't arrive (SAAS-047). The member is told, sees why, and can ask for it to be sent again; every admin is told too.
-- No bank or wallet number is saved here, only the sender's own reference and its reason code.
-- Undo: supabase/undo/UNDO_20261224204000_horsegpt_failed_payout.sql

create table if not exists horsegpt_lockbox.payout_tries (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references horsegpt.pay_intents (id) on delete cascade,
  provider text not null check (provider ~ '^[a-z_]{2,30}$'),
  provider_ref text check (provider_ref ~ '^[A-Za-z0-9_-]{4,120}$'),
  outcome text not null check (outcome in ('asked', 'sent', 'paid', 'failed')),
  reason_code text check (reason_code ~ '^[A-Za-z0-9_]{2,60}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index if not exists payout_tries_payout_idx on horsegpt_lockbox.payout_tries (payout_id, updated_at desc);
alter table horsegpt_lockbox.payout_tries enable row level security;
alter table horsegpt_lockbox.payout_tries force row level security;
revoke all on horsegpt_lockbox.payout_tries from public, anon, authenticated;
create policy payout_tries_admin on horsegpt_lockbox.payout_tries for select to authenticated using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
comment on table horsegpt_lockbox.payout_tries is 'Each time a payout was sent or asked for again, and how it ended. Never holds a bank or wallet number.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('payout_retry_per_day', '3'::jsonb, false, false, 'How many times a day a member can ask for one failed payout to be sent again.', 'integer', 1, 20, null, false, 'Payout retries a day', 'Money', 'tries')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'payout_retry_per_day'
on conflict (key) do nothing;

-- What the sender said about one payout. Found by our own id, or by a reference it used before. Reports can come twice or late.
create or replace function horsegpt.svc_payout_result(p_provider text, p_ref text, p_outcome text, p_reason text default null, p_payout uuid default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_pay horsegpt.pay_intents%rowtype; v_old text; v_newest boolean; v_amount text;
begin
  if p_outcome not in ('sent', 'paid', 'failed') then raise exception 'Unknown outcome' using errcode = '22023'; end if;
  select i.* into v_pay from horsegpt.pay_intents i
   where i.kind = 'payout' and i.id = coalesce(p_payout, (select t.payout_id from horsegpt_lockbox.payout_tries t where t.provider = p_provider and t.provider_ref = p_ref))
   for update;
  if not found then return 'unknown'; end if;
  select t.outcome into v_old from horsegpt_lockbox.payout_tries t where t.provider = p_provider and t.provider_ref = p_ref and t.payout_id = v_pay.id;
  -- a bank can send money back after "paid", so failed is the only word that is final
  if v_old = 'failed' or v_old = p_outcome or (v_old = 'paid' and p_outcome = 'sent') then return 'already'; end if;
  insert into horsegpt_lockbox.payout_tries as t (payout_id, provider, provider_ref, outcome, reason_code, created_at)
  values (v_pay.id, p_provider, p_ref, p_outcome, case when p_outcome = 'failed' then p_reason end, clock_timestamp())
  on conflict (provider, provider_ref) do update set outcome = excluded.outcome, reason_code = excluded.reason_code, updated_at = now()
    where t.payout_id = excluded.payout_id;
  if not found then return 'unknown'; end if;
  -- an old try can't change a payout that has a newer one
  select not exists (select 1 from horsegpt_lockbox.payout_tries n join horsegpt_lockbox.payout_tries o on o.provider = p_provider and o.provider_ref = p_ref
    where n.payout_id = v_pay.id and n.created_at > o.created_at and n.id <> o.id) into v_newest;
  if not v_newest then return 'older_try'; end if;
  update horsegpt.pay_intents set status = case p_outcome when 'paid' then 'paid' when 'failed' then 'failed' else 'started' end where id = v_pay.id;
  if p_outcome <> 'failed' then return p_outcome; end if;
  v_amount := '$' || to_char(v_pay.amount_cents / 100.0, 'FM999,999,990.00');
  perform horsegpt.notify(v_pay.owner_id, 'account', 'payout_failed', 'Your ' || v_amount || ' payout did not go through',
    'The money is still yours. Open Yalls Cash to see why and send it again.', '/wallet', null, 'pay_intent', v_pay.id);
  insert into horsegpt.admin_alerts (kind, period_key, message)
  values ('payment_failed', 'payout:' || p_provider || ':' || p_ref, 'A ' || v_amount || ' payout failed (' || coalesce(p_reason, 'no reason given') || ').')
  on conflict (kind, period_key) do nothing;
  perform horsegpt.notify(a.user_id, 'account', 'payout_failed', 'A payout failed', v_amount || ' did not reach a member. Reason code: ' || coalesce(p_reason, 'none given') || '.', '/admin')
    from horsegpt.admins a where a.user_id <> v_pay.owner_id;
  return 'failed';
end $$;

-- The signed-in member's own payouts, newest first, with the last thing that happened to each.
create or replace function horsegpt.my_payouts()
returns table (id uuid, amount_cents integer, state text, reason_code text, happened_at timestamptz, tries_left integer)
language sql stable security definer set search_path = '' as $$
  select i.id, i.amount_cents, case when i.status = 'started' and t.outcome = 'asked' then 'asked' else i.status end, t.reason_code, coalesce(t.updated_at, i.created_at),
         greatest(0, horsegpt.setting_int('payout_retry_per_day') - (select count(*)::int from horsegpt_lockbox.payout_tries r
           where r.payout_id = i.id and r.outcome = 'asked' and r.created_at > now() - interval '24 hours'))
    from horsegpt.pay_intents i
    left join lateral (select x.outcome, x.reason_code, x.updated_at from horsegpt_lockbox.payout_tries x where x.payout_id = i.id order by x.created_at desc limit 1) t on true
   where i.owner_id = (select auth.uid()) and i.kind = 'payout'
   order by coalesce(t.updated_at, i.created_at) desc limit 20;
$$;

-- "Send it again". It goes back in line only when payouts are open to this member; the same locks as a first payout still apply.
create or replace function horsegpt.payout_retry(p_payout uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_pay horsegpt.pay_intents%rowtype;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select i.* into v_pay from horsegpt.pay_intents i where i.id = p_payout and i.owner_id = v_uid and i.kind = 'payout' for update;
  if not found then return 'not_found'; end if;
  if v_pay.status <> 'failed' then return 'not_failed'; end if;
  if exists (select 1 from horsegpt.feature_flags f where f.key = 'payout_freeze' and f.enabled) or not horsegpt.lane4_gate2_ready(v_uid) then return 'locked'; end if;
  if (select count(*) from horsegpt_lockbox.payout_tries r where r.payout_id = p_payout and r.outcome = 'asked' and r.created_at > now() - interval '24 hours')
     >= horsegpt.setting_int('payout_retry_per_day') then return 'too_many'; end if;
  insert into horsegpt_lockbox.payout_tries (payout_id, provider, outcome, created_at) values (p_payout, 'member', 'asked', clock_timestamp());
  update horsegpt.pay_intents set status = 'started' where id = p_payout;
  return 'asked';
end $$;

revoke all on function horsegpt.svc_payout_result(text, text, text, text, uuid), horsegpt.my_payouts(), horsegpt.payout_retry(uuid) from public, anon, authenticated;
grant execute on function horsegpt.svc_payout_result(text, text, text, text, uuid) to service_role;
grant execute on function horsegpt.my_payouts(), horsegpt.payout_retry(uuid) to authenticated;
