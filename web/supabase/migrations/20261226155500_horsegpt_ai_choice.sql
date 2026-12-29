-- Admin says which AI may do each kind of job: our own computers, cloud accounts, or both, and in what order.
-- Before: with no account added in Admin, every job used cloud accounts and model names written in the code, and nothing in Admin could stop it.
-- Now: one switch (cloud_ai) lets cloud AI be used at all, and one setting for each kind of job says what it may use. Both are logged.
-- The switch starts OFF. Until an account on our own computer is added, no AI answers; papers wait, saved, with their tries left.
-- Adds one switch, ten settings, one column and two functions. Changes no saved row. Holds no key.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226155500_horsegpt_ai_choice.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('cloud_ai', false, false, 'Cloud AI may be used, for the jobs whose setting allows it (Settings, AI jobs). Off: only AI on our own computers is used, and web search looks at Wikipedia only.')
on conflict (key) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_use_chat', '"own_first"'::jsonb, false, false, 'Which AI answers in chat and in the page helper. Cloud counts only while the Cloud AI switch is on.', 'text', null, null, 20, false, 'Chat answers', 'AI jobs', null),
  ('ai_use_search', '"own_first"'::jsonb, false, false, 'Which web search chat may use. Only a cloud account offers one, so with cloud off chat looks at Wikipedia only.', 'text', null, null, 20, false, 'Web search', 'AI jobs', null),
  ('ai_use_papers', '"own_first"'::jsonb, false, false, 'Which AI reads papers, Coggins tests and show flyers. With none, uploaded papers wait, saved.', 'text', null, null, 20, false, 'Reading papers', 'AI jobs', null),
  ('ai_use_facts', '"own_first"'::jsonb, false, false, 'Which AI saves facts from web pages after an answer.', 'text', null, null, 20, false, 'Learning facts', 'AI jobs', null),
  ('ai_use_photos', '"own_first"'::jsonb, false, false, 'Which AI looks at ride videos and horse photos.', 'text', null, null, 20, false, 'Photo and video looks', 'AI jobs', null),
  ('ai_use_ads', '"own_first"'::jsonb, false, false, 'Which AI writes a first draft of an ad. With none, the plain draft from the facts is used.', 'text', null, null, 20, false, 'Ad writer', 'AI jobs', null),
  ('ai_builtin_model_fast', '"deepseek-v4.1-flash"'::jsonb, false, false, 'Quick model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, quick', 'AI jobs', null),
  ('ai_builtin_model_tools', '"glm-5.4"'::jsonb, false, false, 'Look-up model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, look-ups', 'AI jobs', null),
  ('ai_builtin_model_deep', '"kimi-k3.1-pro"'::jsonb, false, false, 'Deep model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, deep', 'AI jobs', null),
  ('ai_builtin_model_vision', '"gemma4:31b"'::jsonb, false, false, 'Photo and paper model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, photos', 'AI jobs', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key like 'ai\_use\_%' or s.key like 'ai\_builtin\_model\_%'
on conflict (key) do nothing;

alter table horsegpt.system_settings add constraint system_settings_ai_use
  check (key not like 'ai\_use\_%' or (value #>> '{}') in ('off', 'own', 'own_first', 'cloud_first', 'cloud'));

-- Where an account runs. Every account is a cloud one until Admin says it is our own computer; ollama.com never is.
alter table horsegpt.ai_accounts
  add column runs_on text not null default 'cloud' check (runs_on in ('own', 'cloud')),
  add constraint ai_accounts_own_not_ollama_com check (runs_on = 'cloud' or base_url !~* '^https://([^/]*\.)?ollama\.com(:|/|$)');

create or replace function horsegpt.admin_set_ai_account_place(p_id uuid, p_runs_on text, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old text;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  select a.runs_on into v_old from horsegpt.ai_accounts a where a.id = p_id for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_old = p_runs_on then return; end if;
  update horsegpt.ai_accounts set runs_on = p_runs_on, updated_by = (select auth.uid()), updated_at = now() where id = p_id;
  perform horsegpt.audit_write('ai_account.place', 'ai_account', p_id::text, jsonb_build_object('runs_on', v_old),
    jsonb_build_object('runs_on', p_runs_on), p_reason);
end $$;

-- No AI was allowed or could be reached, so nobody looked at the file: back in line with the try given back, and the
-- give-up clock (upload_reader_give_up_hours) doesn't run. That clock stays for a file an AI did take and stumbled on.
create or replace function horsegpt.extraction_wait(p_job uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_upload uuid;
begin
  update horsegpt.extraction_jobs j
     set status = 'queued', attempts = greatest(j.attempts - 1, 0), started_at = null, error = 'Waiting for an AI', ai_down_since = null,
         run_after = now() + make_interval(mins => coalesce(horsegpt.setting_int('upload_reader_wait_minutes'), 30))
   where j.id = p_job and j.status = 'running' returning j.upload_id into v_upload;
  if v_upload is null then return false; end if;
  update horsegpt.uploads u set status = 'queued' where u.id = v_upload and u.status = 'reading';
  return true;
end $$;

revoke all on function horsegpt.admin_set_ai_account_place(uuid, text, text) from public, anon;
grant execute on function horsegpt.admin_set_ai_account_place(uuid, text, text) to authenticated;
revoke all on function horsegpt.extraction_wait(uuid) from public, anon, authenticated;
grant execute on function horsegpt.extraction_wait(uuid) to service_role;
