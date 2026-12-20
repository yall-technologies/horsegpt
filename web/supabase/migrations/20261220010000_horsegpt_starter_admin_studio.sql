-- Admin Studio asks ledger and policy readers (Dec 20, 2026). NOT APPLIED: waits for inspector VERIFIED and Kinnon's go.
-- One home per kind of thing:
--   limits and rule modes live in horsegpt.system_settings (Admin Settings, logged by admin_set_setting)
--   on/off guards live in horsegpt.feature_flags (the same switches PR 29 lists)
--   proof stays on PR 29 proof_runs / proof_steps; this file does not create a second proof table
--   playbooks stay on PR 29 playbooks; they are locked process steps, not a block/warn/off dial
-- Asks have no home on main or PR 29 (records.asks is missing horse fields), so starter_asks is the ask ledger.
-- Undo: supabase/undo/UNDO_20261220010000_horsegpt_starter_admin_studio.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('audit_reason_min', '5'::jsonb, false, false, 'Shortest audit reason an admin may save.', 'integer', 1, 40, null, false, 'Audit reason minimum', 'Admin Studio', 'letters'),
  ('rule_uuid_everywhere', '"block"'::jsonb, false, false, 'New tables need a UUID primary key. Modes: block, warn, off.', 'text', null, null, 5, false, 'UUID everywhere', 'Admin Studio', null),
  ('rule_no_md', '"block"'::jsonb, false, false, 'Markdown files are refused. Modes: block, warn, off.', 'text', null, null, 5, false, 'No markdown files', 'Admin Studio', null),
  ('rule_bare_numbers', '"block"'::jsonb, false, false, 'Bare-number ratchet. Modes: block, warn, off.', 'text', null, null, 5, false, 'Bare numbers', 'Admin Studio', null),
  ('rule_line_law', '"block"'::jsonb, false, false, 'Python and shell 300-line law. Modes: block, warn, off.', 'text', null, null, 5, false, 'Line law', 'Admin Studio', null)
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('guard_new_tables', true, false, 'Refuse a new table without a UUID key or row security.'),
  ('guard_no_md', true, false, 'Refuse markdown files in the repo.'),
  ('guard_bare_numbers', true, false, 'Run the bare-number ratchet.'),
  ('guard_line_law', true, false, 'Run the Python and shell line law.')
on conflict (key) do nothing;

create table horsegpt.starter_asks (
  id uuid primary key default gen_random_uuid(),
  ask_no text not null unique check (ask_no ~ '^ASK-[0-9]{8}-[0-9]{4}$'),
  raw_text text not null check (char_length(btrim(raw_text)) between 1 and 20000),
  source_link text check (source_link is null or char_length(source_link) <= 500),
  status text not null default 'open' check (status in ('open', 'accepted', 'duplicate', 'declined', 'done')),
  duplicate_of uuid references horsegpt.starter_asks (id),
  decline_reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  check (status <> 'duplicate' or duplicate_of is not null),
  check (duplicate_of is null or duplicate_of <> id)
);

create table horsegpt.starter_ask_requirements (
  id uuid primary key default gen_random_uuid(),
  ask_id uuid not null references horsegpt.starter_asks (id),
  req_no text not null check (req_no ~ '^R-[0-9]{3}$'),
  words text not null check (char_length(btrim(words)) between 1 and 2000),
  verdict text not null default 'open' check (verdict in ('open', 'met', 'partial', 'missed', 'contradicted')),
  unique (ask_id, req_no)
);

alter table horsegpt.starter_asks enable row level security;
alter table horsegpt.starter_ask_requirements enable row level security;
alter table horsegpt.starter_asks force row level security;
alter table horsegpt.starter_ask_requirements force row level security;
create policy starter_asks_admin on horsegpt.starter_asks for select to authenticated using (horsegpt.is_admin());
create policy starter_req_admin on horsegpt.starter_ask_requirements for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.starter_asks, horsegpt.starter_ask_requirements from public, anon, authenticated;
grant select on horsegpt.starter_asks, horsegpt.starter_ask_requirements to authenticated;

create or replace function horsegpt.audit_reason_min()
returns int language plpgsql stable security definer set search_path = '' as $$
declare n int := horsegpt.setting_int('audit_reason_min');
begin
  if n is null then raise exception 'HG_BAD_VALUE: audit_reason_min is missing' using errcode = '22023'; end if;
  return n;
end $$;

create or replace function horsegpt.starter_switch_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = p_key), false);
$$;

create or replace function horsegpt.starter_rule_mode(p_key text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select s.value #>> '{}' into v from horsegpt.system_settings s where s.key = p_key and s.value_kind = 'text';
  if v is null or v not in ('block', 'warn', 'off') then
    raise exception 'HG_BAD_VALUE: rule % is missing', p_key using errcode = '22023';
  end if;
  return v;
end $$;

create or replace function horsegpt.starter_asks_reason_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'declined' and char_length(btrim(coalesce(new.decline_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: decline needs a reason' using errcode = '22023';
  end if;
  if new.status = 'duplicate' and (new.duplicate_of is null or not exists (select 1 from horsegpt.starter_asks a where a.id = new.duplicate_of)) then
    raise exception 'HG_BAD_VALUE: duplicate needs an existing ask' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger starter_asks_reason_check before insert or update on horsegpt.starter_asks
  for each row execute function horsegpt.starter_asks_reason_check();

create or replace function horsegpt.starter_save_ask(p_raw text, p_link text default null)
returns horsegpt.starter_asks language plpgsql volatile security definer set search_path = '' as $$
declare v_day text := to_char(timezone('utc', now()), 'YYYYMMDD');
        v_n int; v_row horsegpt.starter_asks;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can save an ask' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_raw, ''))) < 1 then raise exception 'HG_BAD_VALUE: ask text is required' using errcode = '22023'; end if;
  select count(*) + 1 into v_n from horsegpt.starter_asks a where a.ask_no like 'ASK-' || v_day || '-%';
  insert into horsegpt.starter_asks (ask_no, raw_text, source_link, created_by)
  values ('ASK-' || v_day || '-' || lpad(v_n::text, 4, '0'), btrim(p_raw), nullif(btrim(coalesce(p_link, '')), ''), (select auth.uid()))
  returning * into v_row;
  perform horsegpt.audit_write('starter.ask_save', 'ask', v_row.id::text, null, jsonb_build_object('ask_no', v_row.ask_no), 'Saved an ask');
  return v_row;
end $$;

create or replace function horsegpt.starter_triage_ask(p_id uuid, p_status text, p_reason text default null, p_dup uuid default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can triage an ask' using errcode = '42501'; end if;
  if p_status not in ('accepted', 'duplicate', 'declined') then raise exception 'HG_BAD_VALUE: status' using errcode = '22023'; end if;
  if p_status = 'declined' and char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: decline needs a reason' using errcode = '22023';
  end if;
  if p_status = 'duplicate' and (p_dup is null or p_dup = p_id or not exists (select 1 from horsegpt.starter_asks a where a.id = p_dup)) then
    raise exception 'HG_BAD_VALUE: duplicate needs an existing ask' using errcode = '22023';
  end if;
  update horsegpt.starter_asks
     set status = p_status,
         decline_reason = case when p_status = 'declined' then btrim(p_reason) else decline_reason end,
         duplicate_of = case when p_status = 'duplicate' then p_dup else duplicate_of end
   where id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: ask' using errcode = '22023'; end if;
  perform horsegpt.audit_write('starter.ask_triage', 'ask', p_id::text, null, jsonb_build_object('status', p_status), coalesce(p_reason, p_status));
end $$;

create or replace function horsegpt.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.system_settings%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change settings' using errcode = '42501'; end if;
  select * into s from horsegpt.system_settings where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such setting' using errcode = '22023'; end if;
  if s.owner_only and not horsegpt.is_owner() then raise exception 'Only the Owner can change this setting' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if p_key = 'rule_uuid_everywhere' or p_key like 'rule_%' then
    if (p_value #>> '{}') not in ('block', 'warn', 'off') then
      raise exception 'HG_BAD_VALUE: mode' using errcode = '22023';
    end if;
  end if;
  update horsegpt.system_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform horsegpt.audit_write('setting.update', 'setting', p_key, jsonb_build_object('value', s.value),
                               jsonb_build_object('value', p_value), p_reason);
end $$;

create or replace function horsegpt.admin_set_flag(p_key text, p_enabled boolean, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare f horsegpt.feature_flags%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can flip switches' using errcode = '42501'; end if;
  select * into f from horsegpt.feature_flags where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such switch' using errcode = '22023'; end if;
  if p_enabled is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  if f.enabled = p_enabled then return 'unchanged'; end if;
  if p_enabled and f.touches_money then
    if not horsegpt.is_owner() then raise exception 'Only the Owner can switch on anything that touches money' using errcode = '42501'; end if;
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if p_enabled and f.touches_money then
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

revoke all on function horsegpt.audit_reason_min() from public, anon;
revoke all on function horsegpt.starter_switch_on(text) from public, anon;
revoke all on function horsegpt.starter_rule_mode(text) from public, anon;
revoke all on function horsegpt.starter_save_ask(text, text) from public, anon;
revoke all on function horsegpt.starter_triage_ask(uuid, text, text, uuid) from public, anon;
grant execute on function horsegpt.audit_reason_min() to authenticated, service_role;
grant execute on function horsegpt.starter_switch_on(text) to authenticated, service_role;
grant execute on function horsegpt.starter_rule_mode(text) to authenticated, service_role;
grant execute on function horsegpt.starter_save_ask(text, text) to authenticated;
grant execute on function horsegpt.starter_triage_ask(uuid, text, text, uuid) to authenticated;
