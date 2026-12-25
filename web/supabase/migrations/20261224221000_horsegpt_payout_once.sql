-- One signed payout goes out once, for one amount, inside a daily limit, and never while payouts are frozen (SAAS-043, SAAS-045).
-- The checks before it (agreement, tax form, screening, two signatures, hold) stay exactly as they are and still run first.
-- Adds one table and two settings, and puts one function in front of the old one. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224221000_horsegpt_payout_once.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('payout_day_cents', '500000'::jsonb, false, false, 'The most one member can be paid out in 24 hours, in cents. Over it, the payout waits and admins are told.', 'integer', 0, 100000000, null, false, 'Payouts a day, most money', 'Plans and billing', 'cents'),
  ('payout_day_count', '3'::jsonb, false, false, 'How many payouts one member can release in 24 hours. Over it, the payout waits and admins are told.', 'integer', 0, 100, null, false, 'Payouts a day, how many', 'Plans and billing', 'payouts')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('payout_day_cents', 'payout_day_count')
on conflict (key) do nothing;

create table horsegpt.payout_releases (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null unique,
  owner_id uuid not null references horsegpt.accounts (user_id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  released_at timestamptz not null default now()
);
comment on table horsegpt.payout_releases is 'Each payout that was released, once, with the amount it covered.';
create index idx_payout_releases_owner on horsegpt.payout_releases (owner_id, released_at desc);
alter table horsegpt.payout_releases enable row level security;
alter table horsegpt.payout_releases force row level security;
create policy payout_releases_own on horsegpt.payout_releases for select to authenticated
  using (owner_id = (select auth.uid()) or (select horsegpt.is_admin()));
revoke all on horsegpt.payout_releases from public, anon, authenticated;
grant select on horsegpt.payout_releases to authenticated;
grant all on horsegpt.payout_releases to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('payout_releases', 'id', '{id}', 'financial_ledger_entry', 'payout_release', null, null, 'owner_id', 'belongs_to', true, false, 'Payouts released, once each')
on conflict (home_table) do nothing;
create trigger payout_releases_node after insert or delete or update of owner_id on horsegpt.payout_releases for each row execute function core.sync_node_trigger();

-- The release as it was, now only for the function below. Whoever is owed a share is its payee, or its earner where no payee is kept.
alter function horsegpt.lane4_release_payout(uuid, uuid) rename to payout_release_checks;
revoke all on function horsegpt.payout_release_checks(uuid, uuid) from public, anon, authenticated, service_role;

create function horsegpt.payout_ready_cents(p_owner uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(a.amount_cents), 0)::bigint from horsegpt.affiliate_ledger a
   where a.status = 'payable' and coalesce(to_jsonb(a) ->> 'payee_id', a.recipient_id::text) = p_owner::text
$$;

-- released, held, frozen, used (this payout already went out) or over_limit.
create function horsegpt.lane4_release_payout(p_owner uuid, p_payout uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_before bigint; v_amount bigint; v_out text; v_paid bigint; v_times integer; r record;
begin
  if not horsegpt.is_self_or_admin(p_owner) then return 'held'; end if;
  if exists (select 1 from horsegpt.feature_flags f where f.key = 'payout_freeze' and f.enabled) then return 'frozen'; end if;
  perform pg_advisory_xact_lock(hashtextextended('payout:' || p_owner::text, 0));
  if exists (select 1 from horsegpt.payout_releases x where x.payout_id = p_payout) then return 'used'; end if;
  select coalesce(sum(x.amount_cents), 0), count(*) into v_paid, v_times
    from horsegpt.payout_releases x where x.owner_id = p_owner and x.released_at > now() - interval '24 hours';
  v_before := horsegpt.payout_ready_cents(p_owner);
  begin
    v_out := horsegpt.payout_release_checks(p_owner, p_payout);
    if v_out is distinct from 'released' then return v_out; end if;
    v_amount := horsegpt.payout_ready_cents(p_owner) - v_before;
    if v_amount <= 0 then return v_out; end if;  -- nothing was due, so the payout isn't used up
    if v_times >= horsegpt.setting_int('payout_day_count') or v_paid + v_amount > horsegpt.setting_int('payout_day_cents') then
      raise exception using errcode = 'HG429', message = 'over the daily payout limit';
    end if;
    insert into horsegpt.payout_releases (payout_id, owner_id, amount_cents) values (p_payout, p_owner, v_amount);
    return v_out;
  exception when sqlstate 'HG429' then null;  -- the release above is taken back
  end;
  if not exists (select 1 from horsegpt.notifications n where n.kind = 'payout_over_limit' and n.ref_id = p_payout) then
    for r in select a.user_id from horsegpt.admins a loop
      perform horsegpt.notify(r.user_id, 'safety', 'payout_over_limit', 'A payout is waiting: it is over the daily limit',
        format('$%s was asked for. Check the member before raising the limit in Settings.', to_char(v_amount / 100.0, 'FM999,999,990.00')),
        '/admin/settings', null, 'payout', p_payout);
    end loop;
  end if;
  return 'over_limit';
end $$;
revoke all on function horsegpt.payout_ready_cents(uuid), horsegpt.lane4_release_payout(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.lane4_release_payout(uuid, uuid) to authenticated;
