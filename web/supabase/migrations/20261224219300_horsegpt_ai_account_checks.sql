-- The site asks every AI account in use one tiny question on a timer, keeps the last answer, and tells the admins when one stops or works again.
-- The site's own scheduler (web/vercel.json) wakes the check. Additive: one table, two functions, two settings. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224219300_horsegpt_ai_account_checks.sql
create table if not exists horsegpt.ai_account_checks (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (char_length(ref) between 1 and 60),
  label text not null check (char_length(label) between 1 and 60),
  result text not null check (result in ('ok', 'payment_due', 'no_credits', 'key_refused', 'model_missing', 'timed_out', 'failed')),
  why text not null check (char_length(why) between 1 and 200),
  fails integer not null default 0 check (fails >= 0),
  told boolean not null default false,
  down_since timestamptz,
  checked_at timestamptz not null default now()
);
comment on table horsegpt.ai_account_checks is 'The last look at each AI account in use: did it answer, and if not, why. Never a key.';
alter table horsegpt.ai_account_checks enable row level security;
alter table horsegpt.ai_account_checks force row level security;
drop policy if exists ai_account_checks_admin_read on horsegpt.ai_account_checks;
create policy ai_account_checks_admin_read on horsegpt.ai_account_checks for select to authenticated using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on horsegpt.ai_account_checks from public, anon, authenticated;
grant select on horsegpt.ai_account_checks to authenticated;
grant select on horsegpt.ai_account_checks to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_check_minutes', '10'::jsonb, false, false, 'How often each AI account is asked one tiny question to see if it answers. 0 turns the check off.', 'integer', 0, 1440, null, false, 'Check the AI accounts every', 'AI accounts', 'minutes'),
  ('ai_check_tries', '2'::jsonb, false, false, 'How many checks in a row an AI account must miss before admins get a notice.', 'integer', 1, 10, null, false, 'Missed checks before a notice', 'AI accounts', 'checks')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('ai_check_minutes', 'ai_check_tries')
on conflict (key) do nothing;

-- Saves one look at every account in use. Admins get one notice when an account has missed enough checks, and one when it works again.
create or replace function horsegpt.svc_ai_accounts_checked(p_seen jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_tries integer := coalesce(horsegpt.setting_int('ai_check_tries'), 2);
  v_none_before boolean; v_none_now boolean; v_down text; v_back text; v_title text; v_body text; ad record;
begin
  if jsonb_typeof(p_seen) is distinct from 'array' then raise exception 'HG_BAD_CHECK' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('horsegpt.ai_account_checks'));
  select coalesce(bool_and(c.told), false) into v_none_before from horsegpt.ai_account_checks c;
  delete from horsegpt.ai_account_checks c where c.ref not in (select x ->> 'ref' from jsonb_array_elements(p_seen) x);
  insert into horsegpt.ai_account_checks as c (ref, label, result, why, fails, down_since)
  select x ->> 'ref', left(x ->> 'label', 60), x ->> 'result', left(x ->> 'why', 200),
         case when x ->> 'result' = 'ok' then 0 else 1 end, case when x ->> 'result' <> 'ok' then now() end
    from jsonb_array_elements(p_seen) x
  on conflict (ref) do update set label = excluded.label, result = excluded.result, why = excluded.why, checked_at = now(),
    fails = case when excluded.result = 'ok' then 0 else c.fails + 1 end,
    down_since = case when excluded.result = 'ok' then null else coalesce(c.down_since, now()) end;

  select string_agg(c.label || ': ' || c.why, ' ' order by c.label) into v_down from horsegpt.ai_account_checks c where not c.told and c.fails >= v_tries;
  select string_agg(c.label, ', ' order by c.label) into v_back from horsegpt.ai_account_checks c where c.told and c.result = 'ok';
  update horsegpt.ai_account_checks set told = (fails >= v_tries) where told is distinct from (fails >= v_tries) and (fails >= v_tries or result = 'ok');
  if v_down is null and v_back is null then return 'quiet'; end if;

  select coalesce(bool_and(c.told), false) into v_none_now from horsegpt.ai_account_checks c;
  v_title := case when v_none_now then 'The AI has stopped answering'
                  when v_none_before then 'The AI answers again'
                  when v_down is not null then 'An AI account stopped answering'
                  else 'An AI account answers again' end;
  v_body := concat_ws(' ', v_down, 'Working again: ' || v_back || '.',
    case when v_none_now then 'Members get no AI answers until one account works.' when v_down is not null then 'Another account still answers members.' end);
  for ad in select user_id from horsegpt.admins loop
    perform horsegpt.notify(ad.user_id, 'account', 'ai_account', v_title, v_body, '/admin/ai-accounts');
  end loop;
  return case when v_none_now then 'none' when v_down is not null then 'down' else 'back' end;
end $$;

-- Says whether it is time to look again. Half a minute of slack keeps a tick from being missed. Turned off means the last looks go too: an old answer must not pass for a new one.
create or replace function horsegpt.svc_ai_accounts_due()
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_minutes integer := coalesce(horsegpt.setting_int('ai_check_minutes'), 10);
begin
  if v_minutes = 0 then delete from horsegpt.ai_account_checks where true; return false; end if;
  return not exists (select 1 from horsegpt.ai_account_checks c where c.checked_at > now() - make_interval(mins => v_minutes) + interval '30 seconds');
end $$;

revoke all on function horsegpt.svc_ai_accounts_checked(jsonb), horsegpt.svc_ai_accounts_due() from public, anon, authenticated;
grant execute on function horsegpt.svc_ai_accounts_checked(jsonb), horsegpt.svc_ai_accounts_due() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ai_account_checks', 'id', '{id}', 'document_artifact', 'ai_account_check', null, null, null, 'belongs_to', true, true, 'The last look at one AI account, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists ai_account_checks_node on horsegpt.ai_account_checks;
create trigger ai_account_checks_node after delete on horsegpt.ai_account_checks for each row execute function core.sync_node_trigger();
