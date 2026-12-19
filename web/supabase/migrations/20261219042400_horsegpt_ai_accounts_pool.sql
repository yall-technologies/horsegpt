-- Admin pool of Ollama accounts, their models and the branded presets members pick (Phase 2, Dec 19).
-- NOT APPLIED: waits for Kinnon's go by name, shown with its undo first. Needs 20261219042000 (settings carry their
-- own rules) applied before it. Kinnon's go (Dec 19, 02:44 and 02:46 UTC), all settled:
--  1. Members never see a model id. They pick a branded preset (HorseGPT Fast, Deep, Vision, Research, ...).
--     Admins edit each preset's name and which models stand behind it; swapping a model needs no code change.
--  2. Admins add models to an account by fetching that account's live list OR by typing a model id by hand.
--  3. Account addresses are https only and never private, loopback or cloud-metadata addresses (the app checks the
--     address it resolves to before every fetch; this file refuses anything that is not https).
--  4. Circuit breaker: after ai_account_failures_to_trip failures in a row an account cools down for
--     ai_account_cooldown_seconds and traffic skips it. One success resets the count. Both are admin settings.
-- How "priority" (model level, per preset) and "share of traffic" (account level) work together:
--  a. Take the preset's models whose model and account are on and whose account is not cooling down.
--  b. Try the lowest priority number first (1 before 2). Within one priority number, the accounts split
--     requests by share of traffic (shares 60 and 40 send about 6 in 10 and 4 in 10 requests).
--  c. If that try fails, the next try is another account at the same priority, then the next priority number.
--     At most ai_max_tries tries per answer.
-- Keys: kept in Supabase Vault (secret name horsegpt_ai_account_<id>), never in a table column. Admins can write a
-- key but never read one back; only the server (service role) reads it, through ai_pool().
-- Undo: supabase/undo/UNDO_20261219042400_horsegpt_ai_accounts_pool.sql
begin;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('ai_account_cooldown_seconds', '60'::jsonb, false, false, 'How long traffic skips an AI account after it trips.', 'integer', 5, 3600, 'Account cool-down', 'AI accounts', 'seconds'),
  ('ai_account_failures_to_trip', '1'::jsonb, false, false, 'Failures in a row before an AI account cools down.', 'integer', 1, 10, 'Failures before cool-down', 'AI accounts', 'failures'),
  ('ai_max_tries', '3'::jsonb, false, false, 'Most models one answer tries before it gives up.', 'integer', 1, 10, 'Tries per answer', 'AI accounts', 'tries'),
  ('ai_model_list_wait_seconds', '8'::jsonb, false, false, 'How long the admin model list waits for an account.', 'integer', 2, 25, 'Wait for model list', 'AI accounts', 'seconds')
on conflict (key) do nothing;

create table horsegpt.ai_accounts (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(label) between 2 and 60),
  kind text not null default 'ollama' check (kind in ('ollama')),
  base_url text not null check (base_url ~ '^https://[^/@\s]+(/[^\s]*)?$' and char_length(base_url) <= 300),
  share_of_traffic int not null default 100 check (share_of_traffic between 1 and 100),
  enabled boolean not null default true,
  has_key boolean not null default false,
  failures int not null default 0 check (failures >= 0),
  cooldown_until timestamptz,
  last_error text check (char_length(last_error) <= 300),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index ai_accounts_updated_by_idx on horsegpt.ai_accounts (updated_by);

create table horsegpt.ai_models (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references horsegpt.ai_accounts (id) on delete cascade,
  model_id text not null check (model_id ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$'),
  source text not null check (source in ('fetched', 'typed')),
  reads_images boolean not null default false,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (account_id, model_id)
);

create table horsegpt.ai_presets (
  slug text primary key check (slug ~ '^[a-z][a-z0-9-]{1,29}$'),
  member_label text not null check (char_length(member_label) between 2 and 40),
  description text not null default '' check (char_length(description) <= 200),
  enabled boolean not null default true,
  sort_order int not null default 100 check (sort_order between 0 and 10000),
  updated_at timestamptz not null default now()
);

create table horsegpt.ai_preset_models (
  preset_slug text not null references horsegpt.ai_presets (slug) on delete cascade,
  model_id uuid not null references horsegpt.ai_models (id) on delete cascade,
  priority int not null check (priority between 1 and 9),
  primary key (preset_slug, model_id)
);
create index ai_preset_models_model_idx on horsegpt.ai_preset_models (model_id);

-- Members read preset names only (the picker). Accounts and models are admin-only.
alter table horsegpt.ai_accounts enable row level security;
alter table horsegpt.ai_accounts force row level security;
alter table horsegpt.ai_models enable row level security;
alter table horsegpt.ai_models force row level security;
alter table horsegpt.ai_presets enable row level security;
alter table horsegpt.ai_presets force row level security;
alter table horsegpt.ai_preset_models enable row level security;
alter table horsegpt.ai_preset_models force row level security;
create policy ai_accounts_admin_read on horsegpt.ai_accounts for select to authenticated using (horsegpt.is_admin());
create policy ai_models_admin_read on horsegpt.ai_models for select to authenticated using (horsegpt.is_admin());
create policy ai_preset_models_admin_read on horsegpt.ai_preset_models for select to authenticated using (horsegpt.is_admin());
create policy ai_presets_member_read on horsegpt.ai_presets for select to authenticated using (enabled or horsegpt.is_admin());
revoke all on horsegpt.ai_accounts, horsegpt.ai_models, horsegpt.ai_presets, horsegpt.ai_preset_models from public, anon, authenticated;
grant select on horsegpt.ai_accounts, horsegpt.ai_models, horsegpt.ai_preset_models to authenticated;
grant select (slug, member_label, description, enabled, sort_order) on horsegpt.ai_presets to authenticated;
grant all on horsegpt.ai_accounts, horsegpt.ai_models, horsegpt.ai_presets, horsegpt.ai_preset_models to service_role;

-- The jobs the code asks for. Names and models behind them are admin-editable; the slugs are what code names.
insert into horsegpt.ai_presets (slug, member_label, description, sort_order) values
  ('fast', 'HorseGPT Fast', 'Quick answers and small talk.', 10),
  ('tools', 'HorseGPT Research', 'Looks things up in records and on the web.', 20),
  ('deep', 'HorseGPT Deep', 'Comparisons, plans and long questions.', 30),
  ('vision', 'HorseGPT Vision', 'Reads photos and papers.', 40);

create or replace function horsegpt.ai_admin_guard(p_reason text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change AI accounts' using errcode = '42501'; end if;
  if char_length(coalesce(trim(p_reason), '')) < 5 then raise exception 'HG_NEED_REASON' using errcode = '22023'; end if;
end $$;
revoke all on function horsegpt.ai_admin_guard(text) from public, anon, authenticated;

-- Add (p_id null) or change an account. Saving also clears its cool-down. A new address never inherits the old
-- address's key: when base_url changes, the stored key is forgotten (has_key false, Vault secret removed) and the
-- admin must set a key again (the key setter runs after the save, so a new key in the same flow still lands).
create or replace function horsegpt.admin_save_ai_account(
  p_id uuid, p_label text, p_base_url text, p_share int, p_enabled boolean, p_reason text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare before jsonb; v_id uuid; v_old_url text;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  if p_id is null then
    insert into horsegpt.ai_accounts (label, base_url, share_of_traffic, enabled, updated_by)
    values (trim(p_label), trim(p_base_url), p_share, p_enabled, (select auth.uid())) returning id into v_id;
  else
    select to_jsonb(a) into before from horsegpt.ai_accounts a where a.id = p_id for update;
    if before is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
    v_old_url := before ->> 'base_url';
    if v_old_url is distinct from trim(p_base_url) and to_regclass('vault.secrets') is not null then
      execute 'delete from vault.secrets where name = $1' using 'horsegpt_ai_account_' || p_id::text;
    end if;
    update horsegpt.ai_accounts set has_key = case when v_old_url is distinct from trim(p_base_url) then false else has_key end,
      label = trim(p_label), base_url = trim(p_base_url), share_of_traffic = p_share,
      enabled = p_enabled, failures = 0, cooldown_until = null, updated_by = (select auth.uid()), updated_at = now()
     where id = p_id returning id into v_id;
  end if;
  perform horsegpt.audit_write('ai_account.save', 'ai_account', v_id::text, before,
    (select to_jsonb(a) from horsegpt.ai_accounts a where a.id = v_id), p_reason);
  return v_id;
end $$;

-- Write-only key: stored in Vault, never returned. The log records that a key changed, never the key.
create or replace function horsegpt.admin_set_ai_account_key(p_id uuid, p_key text, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_name text := 'horsegpt_ai_account_' || p_id::text; v_secret uuid;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  if not exists (select 1 from horsegpt.ai_accounts a where a.id = p_id) then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  if char_length(coalesce(p_key, '')) not between 8 and 500 then raise exception 'HG_BAD_VALUE: key length' using errcode = '22023'; end if;
  if to_regclass('vault.secrets') is null then raise exception 'HG_NO_VAULT' using errcode = '55000'; end if;
  execute 'select id from vault.secrets where name = $1' into v_secret using v_name;
  if v_secret is null then execute 'select vault.create_secret($1, $2)' using p_key, v_name;
  else execute 'select vault.update_secret($1, $2)' using v_secret, p_key; end if;
  update horsegpt.ai_accounts set has_key = true, failures = 0, cooldown_until = null, updated_by = (select auth.uid()), updated_at = now() where id = p_id;
  perform horsegpt.audit_write('ai_account.key', 'ai_account', p_id::text, null, jsonb_build_object('key', 'changed'), p_reason);
end $$;

-- Add or change one model on an account (typed by hand or picked from the fetched list).
create or replace function horsegpt.admin_save_ai_model(
  p_account uuid, p_model_id text, p_source text, p_reads_images boolean, p_enabled boolean, p_reason text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  insert into horsegpt.ai_models (account_id, model_id, source, reads_images, enabled)
  values (p_account, trim(p_model_id), p_source, p_reads_images, p_enabled)
  on conflict (account_id, model_id) do update set reads_images = excluded.reads_images, enabled = excluded.enabled, updated_at = now()
  returning id into v_id;
  perform horsegpt.audit_write('ai_model.save', 'ai_model', v_id::text, null,
    (select to_jsonb(m) from horsegpt.ai_models m where m.id = v_id), p_reason);
  return v_id;
end $$;

create or replace function horsegpt.admin_save_ai_preset(
  p_slug text, p_label text, p_description text, p_enabled boolean, p_sort int, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare before jsonb;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  select to_jsonb(p) into before from horsegpt.ai_presets p where p.slug = p_slug for update;
  insert into horsegpt.ai_presets (slug, member_label, description, enabled, sort_order)
  values (p_slug, trim(p_label), coalesce(trim(p_description), ''), p_enabled, p_sort)
  on conflict (slug) do update set member_label = excluded.member_label, description = excluded.description,
    enabled = excluded.enabled, sort_order = excluded.sort_order, updated_at = now();
  perform horsegpt.audit_write('ai_preset.save', 'ai_preset', p_slug, before,
    (select to_jsonb(p) from horsegpt.ai_presets p where p.slug = p_slug), p_reason);
end $$;

-- Puts a model behind a preset at a priority (1 = tried first), or takes it off (p_priority null).
create or replace function horsegpt.admin_set_preset_model(p_preset text, p_model uuid, p_priority int, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform horsegpt.ai_admin_guard(p_reason);
  if p_priority is null then
    delete from horsegpt.ai_preset_models where preset_slug = p_preset and model_id = p_model;
  else
    insert into horsegpt.ai_preset_models (preset_slug, model_id, priority) values (p_preset, p_model, p_priority)
    on conflict (preset_slug, model_id) do update set priority = excluded.priority;
  end if;
  perform horsegpt.audit_write('ai_preset.model', 'ai_preset', p_preset, null,
    jsonb_build_object('model', p_model, 'priority', p_priority), p_reason);
end $$;

-- Server only: the healthy candidates for a preset, with keys from Vault. Accounts with no key are left out.
create or replace function horsegpt.ai_pool(p_preset text)
returns table (account_id uuid, account_label text, kind text, base_url text, share_of_traffic int,
  model_id text, reads_images boolean, priority int, api_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.kind, a.base_url, a.share_of_traffic, m.model_id, m.reads_images, pm.priority, s.decrypted_secret::text
       from horsegpt.ai_preset_models pm
       join horsegpt.ai_presets p on p.slug = pm.preset_slug and p.enabled
       join horsegpt.ai_models m on m.id = pm.model_id and m.enabled
       join horsegpt.ai_accounts a on a.id = m.account_id and a.enabled
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where pm.preset_slug = $1 and (a.cooldown_until is null or a.cooldown_until <= now())
      order by pm.priority, a.label'
    using p_preset;
end $$;

-- Server only: the healthy accounts that can run Ollama web search (only ollama.com offers it), with keys from Vault.
-- Web search reads its key here instead of the server environment; failures report through ai_account_report.
create or replace function horsegpt.ai_search_accounts()
returns table (account_id uuid, account_label text, share_of_traffic int, api_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.share_of_traffic, s.decrypted_secret::text
       from horsegpt.ai_accounts a
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where a.enabled and a.kind = ''ollama'' and a.base_url ~ ''^https://(www\.)?ollama\.com(/|$)''
        and (a.cooldown_until is null or a.cooldown_until <= now())
      order by a.label';
end $$;

-- Server only: one account's key, for the admin "Fetch models" button (the action checks the admin first).
create or replace function horsegpt.ai_account_secret(p_account uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if to_regclass('vault.decrypted_secrets') is null then return null; end if;
  execute 'select decrypted_secret::text from vault.decrypted_secrets where name = $1' into v using 'horsegpt_ai_account_' || p_account::text;
  return v;
end $$;

-- Server only: one call per model try. A failure counts toward the trip; a success resets the count.
create or replace function horsegpt.ai_account_report(p_account uuid, p_ok boolean, p_error text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_trip int := coalesce(horsegpt.setting_int('ai_account_failures_to_trip'), 1);
        v_cool int := coalesce(horsegpt.setting_int('ai_account_cooldown_seconds'), 60);
begin
  if p_ok then
    update horsegpt.ai_accounts set failures = 0 where id = p_account and failures > 0;
  else
    update horsegpt.ai_accounts
       set failures = case when failures + 1 >= v_trip then 0 else failures + 1 end,
           cooldown_until = case when failures + 1 >= v_trip then now() + make_interval(secs => v_cool) else cooldown_until end,
           last_error = left(p_error, 300)
     where id = p_account;
  end if;
end $$;

revoke all on function horsegpt.admin_save_ai_account(uuid, text, text, int, boolean, text) from public, anon;
revoke all on function horsegpt.admin_set_ai_account_key(uuid, text, text) from public, anon;
revoke all on function horsegpt.admin_save_ai_model(uuid, text, text, boolean, boolean, text) from public, anon;
revoke all on function horsegpt.admin_save_ai_preset(text, text, text, boolean, int, text) from public, anon;
revoke all on function horsegpt.admin_set_preset_model(text, uuid, int, text) from public, anon;
revoke all on function horsegpt.ai_pool(text) from public, anon, authenticated;
revoke all on function horsegpt.ai_search_accounts() from public, anon, authenticated;
revoke all on function horsegpt.ai_account_secret(uuid) from public, anon, authenticated;
revoke all on function horsegpt.ai_account_report(uuid, boolean, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_save_ai_account(uuid, text, text, int, boolean, text) to authenticated;
grant execute on function horsegpt.admin_set_ai_account_key(uuid, text, text) to authenticated;
grant execute on function horsegpt.admin_save_ai_model(uuid, text, text, boolean, boolean, text) to authenticated;
grant execute on function horsegpt.admin_save_ai_preset(text, text, text, boolean, int, text) to authenticated;
grant execute on function horsegpt.admin_set_preset_model(text, uuid, int, text) to authenticated;
grant execute on function horsegpt.ai_pool(text) to service_role;
grant execute on function horsegpt.ai_search_accounts() to service_role;
grant execute on function horsegpt.ai_account_secret(uuid) to service_role;
grant execute on function horsegpt.ai_account_report(uuid, boolean, text) to service_role;

commit;
