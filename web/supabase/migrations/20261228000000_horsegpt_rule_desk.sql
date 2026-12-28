-- One place for every rule: the settings, switches, limits, prompts and defaults kept in a dozen tables, each with its plain
-- name, its allowed range, who changed it, and a way to put an old value back or plan a change for later.
-- Additive: no saved value changes. Undo: supabase/undo/UNDO_20261228000000_horsegpt_rule_desk.sql

-- What the older tables never said about a rule: a plain name, what it does, its range and its choices. A row here wins.
create table if not exists horsegpt.rule_facts (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('setting', 'switch', 'feature', 'ai', 'commerce', 'show', 'rate', 'health', 'rulebook', 'refresh', 'visibility', 'prompt')),
  rule_key text not null check (char_length(rule_key) between 2 and 80),
  label text check (char_length(label) between 2 and 120),
  about text check (char_length(about) between 2 and 600),
  min_value numeric,
  max_value numeric,
  choices text[] not null default '{}',
  owner_only boolean not null default false,
  unique (source, rule_key)
);
alter table horsegpt.rule_facts enable row level security;
alter table horsegpt.rule_facts force row level security;
revoke all on horsegpt.rule_facts from public, anon, authenticated;
comment on table horsegpt.rule_facts is 'Plain name, meaning, range and choices of a rule, where its own table has none.';

-- A change somebody asked for: one that waits for the Owner, or one set for a later time.
create table if not exists horsegpt.rule_plans (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  rule_key text not null,
  value jsonb not null,
  was jsonb,
  reason text not null check (char_length(reason) between 1 and 500),
  status text not null check (status in ('waiting', 'planned', 'done', 'declined', 'cancelled', 'failed')),
  run_at timestamptz,
  asked_by uuid references auth.users(id) on delete set null,
  asked_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  note text check (char_length(note) <= 500)
);
create index if not exists idx_rule_plans_open on horsegpt.rule_plans (run_at) where status in ('waiting', 'planned');
create index if not exists idx_rule_plans_asked_by on horsegpt.rule_plans (asked_by);
create index if not exists idx_rule_plans_decided_by on horsegpt.rule_plans (decided_by);
alter table horsegpt.rule_plans enable row level security;
alter table horsegpt.rule_plans force row level security;
revoke all on horsegpt.rule_plans from public, anon, authenticated;
comment on table horsegpt.rule_plans is 'Rule changes that wait for the Owner or for a time. Written only by the rule functions.';
create index if not exists idx_audit_log_target on horsegpt.audit_log (target_kind, target_id, id desc);

-- Most money switches let money move when they are on. A stop is the other way round: money moves when it is OFF. Any member of
-- staff can put a stop on with one press; only the Owner lifts it, with two, and no plan, batch or put-back lifts it.
alter table horsegpt.feature_flags add column if not exists money_when_off boolean not null default false;
comment on column horsegpt.feature_flags.money_when_off is 'True for a stop on money: turning it off is what lets money move, so that takes the Owner and two presses.';
update horsegpt.feature_flags set money_when_off = true where key = 'payout_freeze';

-- The same function as before; only which way round needs the Owner now follows money_when_off.
create or replace function horsegpt.admin_set_flag(p_key text, p_enabled boolean, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare f horsegpt.feature_flags%rowtype; v_me uuid := (select auth.uid()); v_opens boolean;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can flip switches' using errcode = '42501'; end if;
  select * into f from horsegpt.feature_flags where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such switch' using errcode = '22023'; end if;
  if p_enabled is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  if f.enabled = p_enabled then return 'unchanged'; end if;
  v_opens := f.touches_money and p_enabled is distinct from f.money_when_off;
  if v_opens then
    if not horsegpt.is_owner() then raise exception 'Only the Owner can let money move' using errcode = '42501'; end if;
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if v_opens then
    if f.pending_on_by is distinct from v_me or f.pending_on_at < now() - interval '10 minutes' then
      update horsegpt.feature_flags set pending_on_by = v_me, pending_on_at = now() where key = p_key;
      perform horsegpt.audit_write('switch.confirm_requested', 'switch', p_key, null, null, p_note);
      return 'confirm_needed';
    end if;
  end if;
  update horsegpt.feature_flags
     set enabled = p_enabled, changed_by = v_me, changed_at = now(), note = left(p_note, 500), pending_on_by = null, pending_on_at = null
   where key = p_key;
  perform horsegpt.audit_write('switch.' || case when p_enabled then 'on' else 'off' end, 'switch', p_key,
                               jsonb_build_object('enabled', f.enabled), jsonb_build_object('enabled', p_enabled), p_note);
  return case when p_enabled then 'on' else 'off' end;
end $$;

-- Every rule as one list. The value is always JSON; the kind says how to show and check it.
create or replace function horsegpt.rule_rows()
returns table (source text, rule_key text, label text, about text, category text, kind text, value jsonb, min_value numeric, max_value numeric,
               max_length integer, nullable boolean, unit text, choices text[], owner_only boolean, money boolean, changed_at timestamptz, changed_by uuid, money_opens boolean)
language sql stable security definer set search_path = '' as $$
  with raw as (
    select 'setting'::text as source, s.key as rule_key, s.label, s.description as about, s.category, s.value_kind as kind, s.value, s.min_value, s.max_value,
           s.max_length, s.nullable, s.unit, s.owner_only, false as money, s.updated_at as changed_at, s.updated_by as changed_by
      from horsegpt.system_settings s
    union all
    select 'switch', f.key, null, f.description, 'Switches', 'boolean', to_jsonb(f.enabled), null, null, null, false, null, false, f.touches_money, f.changed_at, f.changed_by
      from horsegpt.feature_flags f
    union all
    select 'feature', w.key, null, w.note, 'Chat features', 'boolean', to_jsonb(w.enabled), null, null, null, false, null, false, false, w.updated_at, w.updated_by
      from horsegpt.feature_switches w
    union all
    select 'ai', a.key, a.label, null, 'AI', case when a.value_int is null then 'text' else 'integer' end, coalesce(to_jsonb(a.value_int), to_jsonb(a.value_text)),
           0, 1000000, 200, false, null, false, false, a.updated_at, null
      from horsegpt.ai_runtime_settings a
    union all
    select 'commerce', c.rule_key, c.label, c.help_text, 'Payouts and webhooks', 'integer', to_jsonb(c.value_int), 0, 100000000, null, false, null, true, true, c.updated_at, null
      from horsegpt.commerce_rules c where c.value_int is not null
    union all
    select 'show', l.rule_key, l.label, null, 'Show office', 'integer', to_jsonb(l.rule_int), 0, 100000000, null, false, null, false, false, null, null
      from horsegpt.lane2_rules l
    union all
    select 'rate', r.route_key || v.part, null, null, 'Tries in a row', 'integer', to_jsonb(case v.part when '.tries' then r.max_hits else r.window_seconds end),
           1, case v.part when '.tries' then 10000 else 86400 end, null, false, case v.part when '.tries' then 'tries' else 'seconds' end, false, false, r.updated_at, null
      from horsegpt.rate_limit_rules r cross join (values ('.tries'), ('.seconds')) v(part)
    union all
    select 'health', o.rule_key || v.part, o.label, null, 'Alerts', case v.part when '.on' then 'boolean' else 'integer' end,
           case v.part when '.on' then to_jsonb(o.enabled) else to_jsonb(o.threshold_int) end, 0, 1000000, null, false, null, false, false, null, null
      from horsegpt.slo_rules o cross join (values ('.on'), ('.limit')) v(part)
    union all
    select 'rulebook', b.key, null, b.note, 'Rulebooks', 'number', to_jsonb(b.value::numeric), 0, 100000, null, false, null, false, false, b.updated_at, null
      from horsegpt.rulebook_settings b where b.value ~ '^-?[0-9]+(\.[0-9]+)?$'
    union all
    select 'refresh', h.refresh_class, null, h.note, 'How fresh web facts must be', 'number', to_jsonb(round((extract(epoch from h.ttl) / 86400)::numeric, 4)), 0, 3650, null, true, 'days', false, false, h.updated_at, h.updated_by
      from horsegpt.refresh_rules h
    union all
    select 'visibility', d.key, d.label, null, 'Who sees new records', 'text', to_jsonb(d.default_audience), null, null, 20, false, null, false, false, d.updated_at, d.updated_by
      from horsegpt.visibility_defaults d
    union all
    select 'prompt', p.key, null, (select o.notes from horsegpt.prompts o where o.key = p.key order by o.version limit 1), 'AI instructions', 'longtext', to_jsonb(p.body), null, null, 60000, false, null, false, false, p.created_at, p.created_by
      from horsegpt.prompts p where p.active
  )
  select r.source, r.rule_key, coalesce(x.label, r.label), coalesce(x.about, r.about), r.category, r.kind, coalesce(r.value, 'null'::jsonb),
         coalesce(x.min_value, r.min_value), coalesce(x.max_value, r.max_value), r.max_length, r.nullable, r.unit, coalesce(x.choices, '{}'),
         r.owner_only or coalesce(x.owner_only, false), r.money, r.changed_at, r.changed_by,
         case when r.source = 'switch' and r.money then (select not f.money_when_off from horsegpt.feature_flags f where f.key = r.rule_key) end
    from raw r left join horsegpt.rule_facts x on x.source = r.source and x.rule_key = r.rule_key;
$$;

create or replace function horsegpt.admin_rules()
returns table (source text, rule_key text, label text, about text, category text, kind text, value jsonb, min_value numeric, max_value numeric,
               max_length integer, nullable boolean, unit text, choices text[], owner_only boolean, money boolean, changed_at timestamptz, changed_by_name text, money_opens boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select r.source, r.rule_key, r.label, r.about, r.category, r.kind, r.value, r.min_value, r.max_value, r.max_length, r.nullable, r.unit,
           r.choices, r.owner_only, r.money, r.changed_at,
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = r.changed_by), r.money_opens
      from horsegpt.rule_rows() r order by r.source, r.rule_key;
end $$;

-- Why a value can't be saved, in plain words; empty when it can.
create or replace function horsegpt.rule_problem(p_source text, p_key text, p_value jsonb)
returns text language plpgsql stable security definer set search_path = '' as $$
declare r record; v_text text := p_value #>> '{}'; v_why text; v_places text;
begin
  select * into r from horsegpt.rule_rows() x where x.source = p_source and x.rule_key = p_key;
  if not found then return 'that rule is gone'; end if;
  v_why := horsegpt.setting_problem(case r.kind when 'longtext' then 'text' else r.kind end, r.min_value, r.max_value, r.max_length, r.nullable, p_value);
  if v_why is not null then return v_why; end if;
  if cardinality(r.choices) > 0 and v_text is not null and not v_text = any (r.choices) then return 'one of: ' || array_to_string(r.choices, ', '); end if;
  if r.kind = 'longtext' and char_length(btrim(v_text)) < 20 then return 'at least 20 letters'; end if;
  -- The app fills in every {{place}} of an instruction and stops on one it doesn't know, so none may go and none may come.
  if p_source = 'prompt' then
    select string_agg('{{' || p.name || '}}', ', ' order by p.name) into v_places from (
      select m[1] as name from regexp_matches(r.value #>> '{}', '\{\{(\w+)\}\}', 'g') m except select m[1] from regexp_matches(v_text, '\{\{(\w+)\}\}', 'g') m) p;
    if v_places is not null then return 'keep ' || v_places || ' in the text, the app fills it in'; end if;
    select string_agg('{{' || p.name || '}}', ', ' order by p.name) into v_places from (
      select m[1] as name from regexp_matches(v_text, '\{\{(\w+)\}\}', 'g') m except select m[1] from regexp_matches(r.value #>> '{}', '\{\{(\w+)\}\}', 'g') m) p;
    if v_places is not null then return 'take out ' || v_places || ', the app has nothing to put there'; end if;
  end if;
  return null;
end $$;

-- The one place that writes a rule. Not open to anybody: the functions below check who asks first.
create or replace function horsegpt.rule_write(p_source text, p_key text, p_value jsonb, p_reason text, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was jsonb; v_why text := horsegpt.rule_problem(p_source, p_key, p_value); v_text text := p_value #>> '{}'; v_name text; v_part text; v_version integer;
begin
  if v_why is not null then raise exception 'HG_BAD_VALUE: %', v_why using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('horsegpt.rule:' || p_source || ':' || p_key));
  select x.value into v_was from horsegpt.rule_rows() x where x.source = p_source and x.rule_key = p_key;
  -- Money is let go only by the Owner's two presses (admin_set_flag), so no plan, ask or batch can do it here.
  if p_source = 'switch' and v_was is distinct from p_value
     and exists (select 1 from horsegpt.feature_flags f where f.key = p_key and f.touches_money and p_value = to_jsonb(not f.money_when_off)) then
    raise exception 'HG_MONEY_ON: only the Owner lets money move, with two presses' using errcode = '42501';
  end if;
  v_name := regexp_replace(p_key, '\.(tries|seconds|on|limit)$', '');
  v_part := substring(p_key from '\.(tries|seconds|on|limit)$');
  case p_source
    when 'setting' then update horsegpt.system_settings set value = p_value, updated_by = p_actor, updated_at = now() where key = p_key;
    when 'switch' then update horsegpt.feature_flags set enabled = v_text::boolean, changed_by = p_actor, changed_at = now(), note = left(p_reason, 500),
                              pending_on_by = null, pending_on_at = null where key = p_key;
    when 'feature' then update horsegpt.feature_switches set enabled = v_text::boolean, updated_by = p_actor, updated_at = now() where key = p_key;
    when 'ai' then update horsegpt.ai_runtime_settings set value_int = case when jsonb_typeof(p_value) = 'number' then v_text::integer end,
                          value_text = case when jsonb_typeof(p_value) = 'string' then v_text end, updated_at = now() where key = p_key;
    when 'commerce' then update horsegpt.commerce_rules set value_int = v_text::integer, updated_at = now() where rule_key = p_key;
    when 'show' then update horsegpt.lane2_rules set rule_int = v_text::integer where rule_key = p_key;
    when 'rate' then update horsegpt.rate_limit_rules set max_hits = case when v_part = 'tries' then v_text::integer else max_hits end,
                            window_seconds = case when v_part = 'seconds' then v_text::integer else window_seconds end, updated_at = now() where route_key = v_name;
    when 'health' then update horsegpt.slo_rules set enabled = case when v_part = 'on' then v_text::boolean else enabled end,
                              threshold_int = case when v_part = 'limit' then v_text::integer else threshold_int end where rule_key = v_name;
    when 'rulebook' then update horsegpt.rulebook_settings set value = v_text, updated_by = 'admin', updated_at = now() where key = p_key;
    when 'refresh' then update horsegpt.refresh_rules set ttl = case when v_text is null then null else make_interval(secs => (v_text::numeric * 86400)::double precision) end, updated_by = p_actor, updated_at = now() where refresh_class = p_key;
    when 'visibility' then update horsegpt.visibility_defaults set default_audience = v_text, updated_by = p_actor, updated_at = now() where key = p_key;
    when 'prompt' then
      select coalesce(max(p.version), 0) + 1 into v_version from horsegpt.prompts p where p.key = p_key;
      update horsegpt.prompts p set active = false where p.key = p_key and p.active;
      insert into horsegpt.prompts (key, version, body, active, notes, created_by)
      values (p_key, v_version, v_text, true, left(btrim(p_reason), 500), p_actor);
    else raise exception 'HG_NOT_FOUND: rule' using errcode = '22023';
  end case;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after, reason)
  values (p_actor,
          case p_source when 'setting' then 'setting.update' when 'switch' then 'switch.' || case when v_text::boolean then 'on' else 'off' end else 'rule.' || p_source end,
          case p_source when 'setting' then 'setting' when 'switch' then 'switch' else 'rule_' || p_source end, p_key,
          case p_source when 'switch' then jsonb_build_object('enabled', v_was) else jsonb_build_object('value', v_was) end,
          case p_source when 'switch' then jsonb_build_object('enabled', p_value) else jsonb_build_object('value', p_value) end, left(btrim(p_reason), 1000));
end $$;

-- Saves one rule now. p_was is what the person saw on the screen: if somebody changed it since, nothing is saved.
create or replace function horsegpt.admin_rule_set(p_source text, p_key text, p_value jsonb, p_reason text, p_was jsonb default null)
returns text language plpgsql security definer set search_path = '' as $$
declare r record; v_why text;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  select * into r from horsegpt.rule_rows() x where x.source = p_source and x.rule_key = p_key;
  if not found then raise exception 'HG_NOT_FOUND: rule' using errcode = '22023'; end if;
  if p_was is not null and r.value is distinct from p_was then raise exception 'HG_CHANGED: somebody changed it first' using errcode = '40001'; end if;
  if r.value = p_value then return 'unchanged'; end if;
  v_why := horsegpt.rule_problem(p_source, p_key, p_value);
  if v_why is not null then raise exception 'HG_BAD_VALUE: %', v_why using errcode = '22023'; end if;
  -- Stopping money stays open to every admin, for an emergency; admin_set_flag keeps letting it move for the Owner.
  if (r.owner_only or (r.money and p_source <> 'switch')) and not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
  if p_source = 'switch' then return horsegpt.admin_set_flag(p_key, (p_value #>> '{}')::boolean, p_reason); end if;
  if p_source = 'setting' then perform horsegpt.admin_set_setting(p_key, p_value, p_reason); return 'saved'; end if;
  perform horsegpt.rule_write(p_source, p_key, p_value, p_reason, (select auth.uid()));
  return 'saved';
end $$;

-- Every change ever made to one rule, newest first.
create or replace function horsegpt.admin_rule_history(p_source text, p_key text, p_limit integer default 50)
returns table (id bigint, at timestamptz, by_name text, was jsonb, became jsonb, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select l.id, l.at, coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = l.actor), 'The system'),
           coalesce(l.before -> 'value', l.before -> 'enabled', to_jsonb(l.before ->> 'audience')), coalesce(l.after -> 'value', l.after -> 'enabled', to_jsonb(l.after ->> 'audience')), l.reason
      from horsegpt.audit_log l
     where l.target_id = p_key and l.after is not null
       and l.target_kind in (case p_source when 'setting' then 'setting' when 'switch' then 'switch' else 'rule_' || p_source end,
                             case p_source when 'rulebook' then 'rulebook_setting' when 'visibility' then 'visibility_default' end)
     order by l.id desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- Puts back the value a rule had before one change in the log. It is a new change with its own line in the log.
create or replace function horsegpt.admin_rule_put_back(p_source text, p_key text, p_change bigint, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare h record;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  select * into h from horsegpt.admin_rule_history(p_source, p_key, 200) x where x.id = p_change;
  if not found or h.was is null then raise exception 'HG_NOT_FOUND: no older value' using errcode = '22023'; end if;
  if p_source = 'switch' and h.was = 'false'::jsonb and exists (select 1 from horsegpt.feature_flags f where f.key = p_key and f.touches_money and f.money_when_off) then
    raise exception 'HG_MONEY_STOP: a stop on money is lifted by the switch itself, not by putting an older value back' using errcode = '42501';
  end if;
  return horsegpt.admin_rule_set(p_source, p_key, h.was, p_reason);
end $$;

-- What every rule was at a time in the past, where that differs from now.
create or replace function horsegpt.admin_rules_since(p_at timestamptz)
returns table (source text, rule_key text, now_value jsonb, then_value jsonb, changes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    with ch as (
      select case when l.target_kind in ('setting', 'switch') then l.target_kind else substr(l.target_kind, 6) end as src, l.target_id, l.id,
             coalesce(l.before -> 'value', l.before -> 'enabled') as was
        from horsegpt.audit_log l
       where l.at > p_at and l.after is not null and (l.target_kind in ('setting', 'switch') or l.target_kind like 'rule\_%')),
    oldest as (select distinct on (c.src, c.target_id) c.src, c.target_id, c.was, count(*) over (partition by c.src, c.target_id) as n
                 from ch c order by c.src, c.target_id, c.id)
    select r.source, r.rule_key, r.value, o.was, o.n from oldest o join horsegpt.rule_rows() r on r.source = o.src and r.rule_key = o.target_id
     where o.was is not null and r.value is distinct from o.was order by r.source, r.rule_key;
end $$;

-- The Owner puts every rule back to how it was at a time. Each one gets its own line in the log.
create or replace function horsegpt.admin_rules_back_to(p_at timestamptz, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  if not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  for r in select * from horsegpt.admin_rules_since(p_at) loop
    -- Letting money move is done by itself, with its second press, never in a batch.
    continue when r.source = 'switch' and exists (select 1 from horsegpt.feature_flags f where f.key = r.rule_key and f.touches_money and r.then_value = to_jsonb(not f.money_when_off));
    perform horsegpt.rule_write(r.source, r.rule_key, r.then_value, p_reason, (select auth.uid()));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Asks for a change: for a later time, or for the Owner's yes when a helper may not make it.
create or replace function horsegpt.admin_rule_plan(p_source text, p_key text, p_value jsonb, p_reason text, p_run_at timestamptz default null)
returns text language plpgsql security definer set search_path = '' as $$
declare r record; v_why text; v_needs_owner boolean; v_status text;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  select * into r from horsegpt.rule_rows() x where x.source = p_source and x.rule_key = p_key;
  if not found then raise exception 'HG_NOT_FOUND: rule' using errcode = '22023'; end if;
  v_why := horsegpt.rule_problem(p_source, p_key, p_value);
  if v_why is not null then raise exception 'HG_BAD_VALUE: %', v_why using errcode = '22023'; end if;
  if p_run_at is not null and p_run_at < now() + interval '1 minute' then raise exception 'HG_TIME: pick a time that is still ahead' using errcode = '22023'; end if;
  if p_source = 'switch' and r.money and p_value = to_jsonb(r.money_opens) then
    raise exception 'HG_MONEY_ON: only the Owner lets money move, with two presses' using errcode = '42501';
  end if;
  v_needs_owner := (r.owner_only or r.money) and not horsegpt.is_owner();
  if not v_needs_owner and p_run_at is null then raise exception 'HG_TIME: pick a time, or save it now' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.rule_plans q where q.source = p_source and q.rule_key = p_key and q.status in ('waiting', 'planned') and q.run_at is not distinct from p_run_at) then
    raise exception 'HG_TWICE: a change for that time is already waiting' using errcode = '22023';
  end if;
  v_status := case when v_needs_owner then 'waiting' else 'planned' end;
  insert into horsegpt.rule_plans (source, rule_key, value, was, reason, status, run_at, asked_by)
  values (p_source, p_key, p_value, r.value, left(btrim(p_reason), 500), v_status, p_run_at, (select auth.uid()));
  perform horsegpt.audit_write('rule.' || case when v_needs_owner then 'asked' else 'planned' end, 'rule_plan', p_source || '/' || p_key,
                               jsonb_build_object('value', r.value), jsonb_build_object('value', p_value, 'run_at', p_run_at), p_reason);
  return v_status;
end $$;

-- The Owner says yes or no to a change that waits; anybody on staff can call off one they asked for.
create or replace function horsegpt.admin_rule_decide(p_plan uuid, p_answer text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare q horsegpt.rule_plans%rowtype; v_me uuid := (select auth.uid()); v_status text;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_answer is null or p_answer not in ('yes', 'no', 'cancel') then raise exception 'HG_BAD_VALUE: yes, no or cancel' using errcode = '22023'; end if;
  select * into q from horsegpt.rule_plans where id = p_plan for update;
  if not found or q.status not in ('waiting', 'planned') then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
  if p_answer = 'cancel' then
    if q.asked_by is distinct from v_me and not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
    v_status := 'cancelled';
  else
    if not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
    if q.status <> 'waiting' then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
    v_status := case when p_answer = 'no' then 'declined' when q.run_at > now() then 'planned' else 'done' end;
  end if;
  if v_status = 'done' then perform horsegpt.rule_write(q.source, q.rule_key, q.value, q.reason, v_me); end if;
  update horsegpt.rule_plans set status = v_status, decided_by = v_me, decided_at = now(), note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = p_plan;
  perform horsegpt.audit_write('rule.' || v_status, 'rule_plan', q.source || '/' || q.rule_key, null, jsonb_build_object('value', q.value, 'run_at', q.run_at), p_note);
  return v_status;
end $$;

create or replace function horsegpt.admin_rule_plans(p_all boolean default false)
returns table (id uuid, source text, rule_key text, label text, value jsonb, was jsonb, reason text, status text, run_at timestamptz,
               asked_by_name text, asked_by_me boolean, asked_at timestamptz, decided_by_name text, decided_at timestamptz, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select q.id, q.source, q.rule_key, r.label, q.value, q.was, q.reason, q.status, q.run_at,
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = q.asked_by), q.asked_by = (select auth.uid()), q.asked_at,
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = q.decided_by), q.decided_at, q.note
      from horsegpt.rule_plans q left join horsegpt.rule_rows() r on r.source = q.source and r.rule_key = q.rule_key
     where p_all or q.status in ('waiting', 'planned') order by (q.status = 'waiting') desc, coalesce(q.run_at, q.asked_at) limit 200;
end $$;

-- Whether a person, by name rather than by who is signed in, is still on staff and may change this rule. A plan asks it at its time.
create or replace function horsegpt.rule_may(p_user uuid, p_source text, p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.account_active(p_user), false) and exists (
    select 1 from horsegpt.admins a
     where a.user_id = p_user
       and (a.role = 'owner' or exists (select 1 from horsegpt.rule_rows() r where r.source = p_source and r.rule_key = p_key and not r.owner_only and not r.money)));
$$;

-- Makes the planned changes whose time has come. Called by the site's timer and whenever staff open Admin.
create or replace function horsegpt.svc_rule_plans_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare q record; n integer := 0;
begin
  if not horsegpt.is_admin() and coalesce((select auth.role()), '') <> 'service_role' then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  for q in select * from horsegpt.rule_plans p where p.status = 'planned' and p.run_at <= now() order by p.run_at for update skip locked loop
    begin
      -- An Owner's yes stands for the change; without one it is the person who planned it.
      if not horsegpt.rule_may(coalesce(q.decided_by, q.asked_by), q.source, q.rule_key) then
        raise exception 'the person who planned it may not change this rule anymore' using errcode = '42501';
      end if;
      perform horsegpt.rule_write(q.source, q.rule_key, q.value, q.reason, coalesce(q.decided_by, q.asked_by));
      update horsegpt.rule_plans set status = 'done' where id = q.id;
      n := n + 1;
    exception when others then
      update horsegpt.rule_plans set status = 'failed', note = left(sqlerrm, 500) where id = q.id;
      perform horsegpt.raise_alert('other', 'rule_plan:' || q.id, 'A planned change to ' || q.rule_key || ' was not made: ' || sqlerrm);
    end;
  end loop;
  return n;
end $$;

revoke all on function horsegpt.rule_rows(), horsegpt.rule_problem(text, text, jsonb), horsegpt.rule_write(text, text, jsonb, text, uuid),
  horsegpt.rule_may(uuid, text, text) from public, anon, authenticated;
revoke all on function horsegpt.admin_rules(), horsegpt.admin_rule_set(text, text, jsonb, text, jsonb), horsegpt.admin_rule_history(text, text, integer),
  horsegpt.admin_rule_put_back(text, text, bigint, text), horsegpt.admin_rules_since(timestamptz), horsegpt.admin_rules_back_to(timestamptz, text),
  horsegpt.admin_rule_plan(text, text, jsonb, text, timestamptz), horsegpt.admin_rule_decide(uuid, text, text), horsegpt.admin_rule_plans(boolean),
  horsegpt.svc_rule_plans_run() from public, anon, authenticated;
grant execute on function horsegpt.admin_rules(), horsegpt.admin_rule_set(text, text, jsonb, text, jsonb), horsegpt.admin_rule_history(text, text, integer),
  horsegpt.admin_rule_put_back(text, text, bigint, text), horsegpt.admin_rules_since(timestamptz), horsegpt.admin_rules_back_to(timestamptz, text),
  horsegpt.admin_rule_plan(text, text, jsonb, text, timestamptz), horsegpt.admin_rule_decide(uuid, text, text), horsegpt.admin_rule_plans(boolean),
  horsegpt.svc_rule_plans_run() to authenticated;
grant execute on function horsegpt.svc_rule_plans_run() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('rule_facts', 'id', '{id}', 'document_artifact', 'rule_fact', null, null, null, 'belongs_to', true, true, 'The plain name and range of one rule, made a node when first looked up'),
       ('rule_plans', 'id', '{id}', 'document_artifact', 'rule_plan', null, null, null, 'belongs_to', true, true, 'A rule change that waits, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger rule_facts_node after delete on horsegpt.rule_facts for each row execute function core.sync_node_trigger();
create trigger rule_plans_node after delete on horsegpt.rule_plans for each row execute function core.sync_node_trigger();

-- Plain names and ranges for the rules whose own table has none, or says it in words only a programmer reads.
insert into horsegpt.rule_facts (source, rule_key, label, about, min_value, max_value, choices, owner_only) values
  ('setting', 'phone_alerts', null, null, null, null, '{on,off}', false),
  ('setting', 'big_ad_needs_cell', null, null, null, null, '{on,off}', false),
  ('setting', 'auction_card_hold', null, null, null, null, '{on,off}', false),
  ('setting', 'auction_tie_check', null, null, null, null, '{flag,off}', false),
  ('setting', 'ad_photo_match', null, null, null, null, '{hold,off}', false),
  ('setting', 'payout_face_id', null, null, null, null, '{member_choice,always,never}', false),
  ('setting', 'attribution_first_or_last', 'Which invite link gets the credit', 'When somebody opened more than one invite link: the first one or the last one counts.', null, null, '{first,last}', false),
  ('setting', 'rule_uuid_everywhere', null, null, null, null, '{block,warn,off}', false),
  ('setting', 'rule_no_md', null, null, null, null, '{block,warn,off}', false),
  ('setting', 'rule_bare_numbers', null, null, null, null, '{block,warn,off}', false),
  ('setting', 'rule_line_law', null, null, null, null, '{block,warn,off}', false),
  ('ai', 'hot_path_budget_ms', 'Time to pick a helper for a question', 'Thousandths of a second. After this the chat goes on without a special helper.', 50, 5000, '{}', false),
  ('ai', 'specialist_parallel_max', 'Helpers working on one question at once', 'More is broader and costs more.', 1, 10, '{}', false),
  ('ai', 'tool_loader_app_max', 'Apps the AI opens for one question', 'How many apps'' tools the AI is given for one question.', 1, 10, '{}', false),
  ('ai', 'voice_queue_max', 'Voice notes kept while there is no signal', 'How many wait on the phone until it is back online.', 1, 200, '{}', false),
  ('ai', 'backup_model_badge', 'Note under an answer from the backup AI', 'The words shown when the first AI was down and the backup answered.', null, null, '{}', false),
  ('ai', 'incognito_default', 'New chats start as temporary', '0: chats are saved. 1: a new chat starts as one that is not saved.', 0, 1, '{}', false),
  ('ai', 'chunk_size_chars', 'Size of a rulebook piece', 'Letters in each piece a rulebook is cut into for the AI. Works for papers added after the change.', 200, 4000, '{}', false),
  ('ai', 'rrf_k', 'How word search and meaning search are mixed', 'A lower number trusts the top few finds more. 60 is the usual value.', 1, 1000, '{}', false),
  ('ai', 'knowledge_match_limit', 'Rulebook pieces given to an answer', 'How many pieces the AI reads for one question.', 1, 50, '{}', false),
  ('ai', 'ingest_timeout_ms', 'Longest wait for a source page', 'Thousandths of a second before an import gives up on one page.', 1000, 60000, '{}', false),
  ('ai', 'public_api_daily_cap', 'Questions a day from one outside app', 'For apps that have a key from us.', 0, 100000, '{}', false),
  ('ai', 'public_api_stop_check_seconds', 'How fast a stopped outside app goes quiet', 'Seconds between checks while an answer to an outside app is running.', 1, 60, '{}', false),
  ('commerce', 'nec_1099_threshold_cents', 'Tax form line for affiliates', 'Cents paid to one person in a year before a 1099-NEC tax form is flagged.', 0, 10000000, '{}', true),
  ('commerce', 'payout_dual_key_count', 'Staff who must say yes to a payout', 'How many different admins must approve before money is released.', 1, 5, '{}', true),
  ('commerce', 'webhook_backoff_base_seconds', 'Wait before a payment notice is tried again', 'Seconds. The wait doubles after each try.', 1, 600, '{}', true),
  ('commerce', 'webhook_max_attempts', 'Tries for a payment notice', 'After this many it goes to Failed Jobs for a person.', 1, 50, '{}', true),
  ('commerce', 'public_rpc_timeout_ms', 'Longest public search', 'Thousandths of a second before a public search is stopped.', 500, 60000, '{}', true),
  ('commerce', 'pool_port', 'Database door the site must use', 'A technical guard. The site refuses to start on another door.', 1, 65535, '{}', true),
  ('commerce', 'ofac_required', 'Sanctions check before each payout', '1: every payout needs a fresh check against the federal sanctions list. 0: no check.', 0, 1, '{}', true),
  ('show', 'nec_threshold_cents', 'Tax form line for show payouts', 'Cents paid to one winner in a year before a 1099-NEC tax form is flagged.', 0, 10000000, '{}', false),
  ('show', 'draw_gap_runs', 'Runs between two horses of one rider', 'Space the draw keeps so a rider can change horses.', 0, 50, '{}', false),
  ('show', 'division_four', 'Divisions in a 4D show', 'How many divisions a 4D payout has.', 2, 10, '{}', false),
  ('show', 'division_five', 'Divisions in a 5D show', 'How many divisions a 5D payout has.', 2, 10, '{}', false),
  ('show', 'd_split_seconds', 'Seconds between divisions', 'Whole seconds between one D and the next.', 0, 10, '{}', false),
  ('show', 'simulator_years', 'Years the earnings what-if looks back', 'For the backdated earnings page.', 1, 20, '{}', false),
  ('show', 'confirm_hours', 'Hours a member has to answer first', 'A suggested match waits this long for the person it names, then staff decide.', 1, 720, '{}', false),
  ('show', 'claim_invite_hour_max', 'Claim links one member can make an hour', 'Links that ask somebody to claim their own results.', 1, 500, '{}', false),
  ('rate', 'join_open.tries', 'Opening an invite: tries', 'How many times one phone or network can open the join page in the time below.', null, null, '{}', false),
  ('rate', 'join_open.seconds', 'Opening an invite: time', 'The time the tries are counted over.', null, null, '{}', false),
  ('rate', 'sms_otp_send.tries', 'Sign-in codes by text: tries', 'How many codes one phone or network can ask for in the time below.', null, null, '{}', false),
  ('rate', 'sms_otp_send.seconds', 'Sign-in codes by text: time', 'The time the tries are counted over.', null, null, '{}', false),
  ('rate', 'public_ai.tries', 'Questions without an account: tries', 'How many questions one network can ask in the time below.', null, null, '{}', false),
  ('rate', 'public_ai.seconds', 'Questions without an account: time', 'The time the tries are counted over.', null, null, '{}', false),
  ('rate', 'smart_link_open.tries', 'Opening a shared link: tries', 'How many shared links one network can open in the time below.', null, null, '{}', false),
  ('rate', 'smart_link_open.seconds', 'Opening a shared link: time', 'The time the tries are counted over.', null, null, '{}', false),
  ('rate', 'smart_link_hint.tries', 'Preview of a shared link: tries', 'How many previews one network can ask for in the time below.', null, null, '{}', false),
  ('rate', 'smart_link_hint.seconds', 'Preview of a shared link: time', 'The time the tries are counted over.', null, null, '{}', false),
  ('health', 'health_db.on', 'Alert when the database is slow or down', 'On: staff see an alert in Admin.', null, null, '{}', false),
  ('health', 'health_db.limit', 'Database: failed checks before an alert', null, 1, 100, '{}', false),
  ('health', 'health_ai.on', 'Alert when the AI budget runs out', 'On: staff see an alert once the month''s AI money is spent.', null, null, '{}', false),
  ('health', 'health_ai.limit', 'AI budget: times over before an alert', null, 1, 100, '{}', false),
  ('health', 'graph_drift.on', 'Alert when record links break', 'On: staff see an alert when links between records don''t match.', null, null, '{}', false),
  ('health', 'graph_drift.limit', 'Broken record links before an alert', null, 1, 100000, '{}', false),
  ('health', 'dlq_open.on', 'Alert when jobs fail', 'On: staff see an alert when jobs wait in Failed Jobs.', null, null, '{}', false),
  ('health', 'dlq_open.limit', 'Failed jobs before an alert', null, 1, 100000, '{}', false),
  ('health', 'api_error.on', 'Alert when AI answers fail', 'On: staff see an alert when too many AI answers fail in a day.', null, null, '{}', false),
  ('health', 'api_error.limit', 'Failed AI answers in a day before an alert', null, 1, 100000, '{}', false),
  ('rulebook', 'auto_link_min', 'How sure a rulebook link must be', 'From 0 to 1. At or above it the link counts as confirmed; below it shows as suggested.', 0, 1, '{}', false),
  ('rulebook', 'watch.every_days', 'Days between checks of a rule page', null, 1, 365, '{}', false),
  ('rulebook', 'watch.pages_per_run', 'Rule pages read in one go', null, 1, 5000, '{}', false),
  ('refresh', 'final_result', 'Final results', null, null, null, '{}', false),
  ('refresh', 'live_event', 'Shows going on now', null, null, null, '{}', false),
  ('refresh', 'upcoming_event', 'Shows coming up', null, null, null, '{}', false),
  ('refresh', 'entries_open', 'Entry lists', null, null, null, '{}', false),
  ('refresh', 'standings', 'Standings', null, null, null, '{}', false),
  ('refresh', 'news', 'News', null, null, null, '{}', false),
  ('refresh', 'pedigree', 'Pedigrees', null, null, null, '{}', false),
  ('refresh', 'rulebook', 'Rulebooks', null, null, null, '{}', false),
  ('refresh', 'reference', 'How-to and history pages', null, null, null, '{}', false),
  ('refresh', 'other', 'Everything else', null, null, null, '{}', false),
  ('visibility', 'place', null, 'Who sees it until the owner picks something else.', null, null, '{public,members,team,owner}', false),
  ('visibility', 'new_horse', null, 'Who sees it until the owner picks something else.', null, null, '{public,members,team,owner}', false),
  ('visibility', 'new_page', null, 'Who sees it until the owner picks something else.', null, null, '{public,members,team,owner}', false),
  ('prompt', 'chat.system', 'Chat: main instructions', null, null, null, '{}', true),
  ('prompt', 'chat.agent', 'Chat: doing things for a member', null, null, null, '{}', true),
  ('prompt', 'chat.shortcuts', 'Chat: event and program shortcuts', null, null, null, '{}', true),
  ('prompt', 'chat.lang_es', 'Chat: answers in Spanish', null, null, null, '{}', true),
  ('prompt', 'wiki.extract_facts', 'Horse wiki: pulling facts from pages', null, null, null, '{}', true),
  ('prompt', 'uploads.extract', 'Papers: reading a horse paper', null, null, null, '{}', true),
  ('prompt', 'uploads.flyer', 'Papers: reading an event flyer', null, null, null, '{}', true),
  ('prompt', 'uploads.coggins', 'Papers: reading a Coggins', null, null, null, '{}', true),
  ('prompt', 'chat.app_help', 'Chat: using our Help pages', null, null, null, '{}', true),
  ('prompt', 'chat.care_facts', 'Chat: using saved care facts', null, null, null, '{}', true),
  ('prompt', 'chat.no_guess', 'Chat: never fill in from memory', null, null, null, '{}', true),
  ('prompt', 'chat.parents', 'Chat: never name parents from memory', null, null, null, '{}', true),
  ('prompt', 'chat.source_rule', 'Chat: how to show a source', null, null, null, '{}', true),
  ('prompt', 'chat.write_now', 'Chat: write the answer now', null, null, null, '{}', true),
  ('prompt', 'chat.check_note', 'Answer check: words around each message', null, null, null, '{}', true),
  ('prompt', 'chat.check_look_up', 'Answer check: nothing was found', null, null, null, '{}', true),
  ('prompt', 'chat.check_looked_up', 'Answer check: what the app looked up', null, null, null, '{}', true),
  ('prompt', 'chat.check_review', 'Answer check: the second reading', null, null, null, '{}', true),
  ('prompt', 'chat.check_missing', 'Answer check: names and numbers not found', null, null, null, '{}', true),
  ('prompt', 'chat.check_unproven', 'Answer check: a line without plain words behind it', null, null, null, '{}', true),
  ('feature', 'memory', 'Notes the AI keeps about a member', null, null, null, '{}', false),
  ('feature', 'temporary_chat', 'Temporary chat', null, null, null, '{}', false),
  ('feature', 'projects', 'Chat projects', null, null, null, '{}', false),
  ('feature', 'share_links', 'Sharing an answer or a chat', null, null, null, '{}', false),
  ('feature', 'deep_answer', 'Deep answers', null, null, null, '{}', false),
  ('feature', 'morning_news', 'Morning news list', null, null, null, '{}', false),
  ('feature', 'image_making', 'Making pictures', 'Off until there is a picture AI and a budget for it.', null, null, '{}', false),
  ('feature', 'google_drive', 'Files from Google Drive', 'Off until Google''s app review has passed.', null, null, '{}', false),
  ('feature', 'empty_chat_examples', 'Example questions on an empty chat', null, null, null, '{}', false),
  ('feature', 'ai_monthly_cap_usd', 'AI money: monthly limit counted', null, null, null, '{}', true),
  ('feature', 'ai_free_share_pct', 'AI money: share for the free plan counted', null, null, null, '{}', true),
  ('feature', 'voice', 'Voice: microphone and read aloud', null, null, null, '{}', false),
  ('feature', 'camera', 'Camera in chat', null, null, null, '{}', false),
  ('feature', 'video', 'Video in chat', null, null, null, '{}', false)
on conflict (source, rule_key) do nothing;

-- The AI's instructions are changed in one place, admin_rule_set, which asks who it is, checks the text and writes the log.
-- The two older functions it replaces are closed; no screen calls them.
revoke execute on function horsegpt.prompt_publish(text, text, text), horsegpt.prompt_activate(text, integer) from public, anon, authenticated;

-- A chat feature marked for the Owner is kept for the Owner on its own table too, not only on the rules page. The site's own jobs have no person, so they pass.
create or replace function horsegpt.feature_owner_rule()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- When somebody's account is deleted, their name comes off the row; nothing else changes, so that is let through.
  if tg_op = 'UPDATE' and old.updated_by is not null and new.updated_by is null and to_jsonb(new) - 'updated_by' = to_jsonb(old) - 'updated_by' then return new; end if;
  if (select auth.uid()) is not null and not horsegpt.is_owner() and exists (
       select 1 from horsegpt.rule_facts x where x.source = 'feature' and x.owner_only
          and x.rule_key in (case when tg_op <> 'INSERT' then old.key end, case when tg_op <> 'DELETE' then new.key end)) then
    raise exception 'HG_OWNER_ONLY' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger feature_switches_owner_rule before insert or update or delete on horsegpt.feature_switches for each row execute function horsegpt.feature_owner_rule();
revoke all on function horsegpt.feature_owner_rule() from public, anon, authenticated;
