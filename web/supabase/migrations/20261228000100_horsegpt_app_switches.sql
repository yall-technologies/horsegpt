-- Turning an app off in Admin now hides it, in one place the site asks on every page. Adds who a switch is on for (a share of
-- members, some roles, some plans), a closed-for-repairs note, and makes the payout and import stops really stop.
-- Every app switch keeps the value it has, but one: Meet. Undo: supabase/undo/UNDO_20261228000100_horsegpt_app_switches.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('maintenance_note', '"HorseGPT is closed for a short repair. Your records are safe. Please come back in a little while."'::jsonb, false, false,
   'What people read while the switch "Closed for repairs" is on.', 'text', null, null, 400, false, 'Note while the site is closed', 'Site', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'maintenance_note'
on conflict (key) do nothing;

-- Meet's switch was seeded off, but nothing read it, so Meet has been open to members 18 and over. Now that a switch really
-- closes its pages, it is set to on so members see no change. A switch somebody has set by hand is left alone.
update horsegpt.feature_flags set enabled = true where key = 'app_meet' and not enabled and changed_by is null;

-- Parts nobody can turn off: without them no one could sign in, get help, or turn anything back on.
insert into horsegpt.rule_facts (source, rule_key, label, about, choices) values
  ('switch', 'app_core', 'App: the base of the site', 'Always on.', '{true}'),
  ('switch', 'app_app_shell', 'App: menus and pages', 'Always on.', '{true}'),
  ('switch', 'app_accounts_signin', 'App: sign-in and accounts', 'Always on.', '{true}'),
  ('switch', 'app_trust_safety', 'App: safety, reports and legal pages', 'Always on.', '{true}'),
  ('switch', 'app_admin_studio', 'App: Admin', 'Always on, so a switch can always be turned back.', '{true}'),
  ('switch', 'app_admin_support', 'App: help and support', 'Always on.', '{true}')
on conflict (source, rule_key) do nothing;

-- What is closed for the person asking. Visitors get the same answer as a member with no plan and no role.
create or replace function horsegpt.app_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_staff boolean := horsegpt.is_admin(); v_roles text[]; v_plan text;
begin
  if v_me is not null and exists (select 1 from horsegpt.feature_flags f where f.enabled and (f.rollout_pct < 100 or cardinality(f.target_roles) > 0 or cardinality(f.target_plans) > 0)) then
    select a.roles into v_roles from horsegpt.accounts a where a.user_id = v_me;
    select p.plan_slug into v_plan from horsegpt.billing_plan_of(v_me) p;
  end if;
  return jsonb_build_object(
    'off', coalesce((select jsonb_agg(f.key order by f.key) from horsegpt.feature_flags f
      where f.key like 'app\_%'
        and not exists (select 1 from horsegpt.rule_facts x where x.source = 'switch' and x.rule_key = f.key and x.choices = '{true}')
        and (not f.enabled or (not v_staff and (
              (cardinality(f.target_roles) > 0 and not coalesce(v_roles && f.target_roles, false))
              or (cardinality(f.target_plans) > 0 and not coalesce(v_plan = any (f.target_plans), false))
              or (f.rollout_pct < 100 and (v_me is null or abs(hashtext(f.key || v_me::text)::bigint) % 100 >= f.rollout_pct)))))), '[]'::jsonb),
    'closed', horsegpt.flag_on('maintenance_mode') and not v_staff,
    'closed_note', (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'maintenance_note'),
    'banner', (select nullif(btrim(s.value #>> '{}'), '') from horsegpt.system_settings s where s.key = 'site_banner'));
end $$;

-- Who an app switch is on for. 100 percent with no roles and no plans means everybody.
create or replace function horsegpt.admin_switch_audience(p_key text, p_percent integer, p_roles text[], p_plans text[], p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare f horsegpt.feature_flags%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_key not like 'app\_%' then raise exception 'HG_BAD_VALUE: only an app switch can be on for some people' using errcode = '22023'; end if;
  if p_percent is null or p_percent not between 1 and 100 then raise exception 'HG_BAD_VALUE: a percent from 1 to 100' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_plans, '{}')) x where not exists (select 1 from horsegpt.plans p where p.slug = x)) then
    raise exception 'HG_BAD_VALUE: no such plan' using errcode = '22023';
  end if;
  select * into f from horsegpt.feature_flags where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: switch' using errcode = '22023'; end if;
  update horsegpt.feature_flags set rollout_pct = p_percent, target_roles = coalesce(p_roles, '{}'), target_plans = coalesce(p_plans, '{}'),
         changed_by = (select auth.uid()), changed_at = now() where key = p_key;
  perform horsegpt.audit_write('switch.audience', 'switch_audience', p_key,
    jsonb_build_object('percent', f.rollout_pct, 'roles', f.target_roles, 'plans', f.target_plans),
    jsonb_build_object('percent', p_percent, 'roles', coalesce(p_roles, '{}'), 'plans', coalesce(p_plans, '{}')), p_reason);
end $$;

create or replace function horsegpt.admin_switch_audiences()
returns table (key text, percent integer, roles text[], plans text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select f.key, f.rollout_pct, f.target_roles, f.target_plans from horsegpt.feature_flags f where f.key like 'app\_%';
end $$;

-- The payout stop: while it is on, no invite money moves from held to owed or paid, and no Learn sale is marked paid, whoever asks.
create or replace function horsegpt.payout_stop()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('payable', 'paid') and new.status is distinct from old.status and horsegpt.flag_on('payout_freeze') then
    raise exception 'HG_PAYOUTS_STOPPED: payouts are stopped in Admin' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger affiliate_ledger_payout_stop before update of status on horsegpt.affiliate_ledger for each row execute function horsegpt.payout_stop();

-- Learn money has no status: it is paid once it has a payout number or a paid date.
create or replace function horsegpt.payout_stop_learn()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if ((new.paid_out_at is not null and old.paid_out_at is null) or (new.payout_id is not null and old.payout_id is null)) and horsegpt.flag_on('payout_freeze') then
    raise exception 'HG_PAYOUTS_STOPPED: payouts are stopped in Admin' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger creator_earnings_payout_stop before update on horsegpt.creator_earnings for each row execute function horsegpt.payout_stop_learn();
create trigger learn_affiliate_earnings_payout_stop before update on horsegpt.learn_affiliate_earnings for each row execute function horsegpt.payout_stop_learn();

-- The import stop: while it is on, no import job starts.
create or replace function horsegpt.import_stop()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.flag_on('scraper_kill') then raise exception 'HG_IMPORTS_STOPPED: imports are stopped in Admin' using errcode = '55000'; end if;
  return new;
end $$;
create trigger ingest_runs_import_stop before insert on horsegpt.ingest_runs for each row execute function horsegpt.import_stop();

insert into horsegpt.rule_facts (source, rule_key, label, about) values
  ('switch', 'maintenance_mode', 'Closed for repairs', 'On: members who are signed in see the closed note instead of the site. Staff keep the whole site. Pages open to everybody, such as the front page, help and legal pages, stay open.'),
  ('switch', 'payout_freeze', 'Stop all payouts', 'On: no invite money is let go or paid, and no Learn sale is marked paid, until this is off again. Anybody on staff can turn it on. Only the Owner turns it off, with two presses.'),
  ('switch', 'scraper_kill', 'Stop all imports', 'On: no import job starts.'),
  ('switch', 'stop_ai', 'Stop all AI', 'On: every AI answer stops with a plain note. The rest of the app works.'),
  ('switch', 'pause_paid_signups', 'Stop new paid plans', 'On: nobody can buy a plan. Plans already paid keep working.')
on conflict (source, rule_key) do nothing;

revoke all on function horsegpt.app_state(), horsegpt.admin_switch_audience(text, integer, text[], text[], text), horsegpt.admin_switch_audiences(),
  horsegpt.payout_stop(), horsegpt.payout_stop_learn(), horsegpt.import_stop() from public, anon, authenticated;
grant execute on function horsegpt.app_state() to anon, authenticated;
grant execute on function horsegpt.admin_switch_audience(text, integer, text[], text[], text), horsegpt.admin_switch_audiences() to authenticated;
