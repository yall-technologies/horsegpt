-- Any AI that speaks the OpenAI-style protocol can be plugged in from Admin, with its own wait, and is saved under its own name.
-- Before: the waits were fixed in the code; the usage list said only "ollama" or "other"; a long account name could not be saved there.
-- Now: each model behind a preset can have its own wait before the next one is asked; the usual waits are four settings that start at
-- today's numbers; the usage list takes the account's whole name; and a preset and a setting exist for turning text into numbers (embeddings).
-- Adds one column, five settings and one preset. Changes two functions and two length rules. Changes no saved row. Holds no key.
-- Goes before the code of the same pull request; the code before it keeps working with this in place.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226169920_horsegpt_ai_adapter.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_first_word_seconds', '12'::jsonb, false, false, 'In chat, how long to wait for an AI to begin before the next one is asked. A model can have its own wait in AI accounts.', 'integer', 1, 60, null, false, 'Wait for the first word', 'AI jobs', 'seconds'),
  ('ai_whole_reply_seconds', '60'::jsonb, false, false, 'How long to wait for a whole reply that is not shown word by word, like an ad draft, before the next AI is asked.', 'integer', 5, 110, null, false, 'Wait for a whole reply', 'AI jobs', 'seconds'),
  ('ai_paper_reply_seconds', '55'::jsonb, false, false, 'How long to wait for an AI to read a paper or photo before the next one is asked. A model can have its own wait in AI accounts.', 'integer', 5, 110, null, false, 'Wait for a paper or photo', 'AI jobs', 'seconds'),
  ('ai_chat_answer_seconds', '100'::jsonb, false, false, 'Longest one chat answer may take, every AI tried included. The site cuts an answer off at 120 seconds.', 'integer', 20, 110, null, false, 'Longest chat answer', 'AI jobs', 'seconds'),
  ('ai_use_embed', '"own_first"'::jsonb, false, false, 'Which AI turns text into numbers for look-ups by meaning. Nothing in the app asks for this yet.', 'text', null, null, 20, false, 'Look-ups by meaning', 'AI jobs', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('ai_first_word_seconds', 'ai_whole_reply_seconds', 'ai_paper_reply_seconds', 'ai_chat_answer_seconds', 'ai_use_embed')
on conflict (key) do nothing;

insert into horsegpt.ai_presets (slug, member_label, description, sort_order) values
  ('embed', 'HorseGPT Look-up', 'Turns text into numbers for look-ups by meaning. Members never pick it.', 50)
on conflict (slug) do nothing;

alter table horsegpt.ai_preset_models add column timeout_ms integer check (timeout_ms between 500 and 110000);

-- The same bounds as ai_accounts.label (60) and ai_models.model_id (120), so the name of the AI that answered always fits.
alter table horsegpt.ai_usage drop constraint ai_usage_provider_check,
  add constraint ai_usage_provider_check check (provider is null or char_length(provider) <= 60);
alter table horsegpt.upload_log drop constraint upload_log_model_check,
  add constraint upload_log_model_check check (model is null or char_length(model) <= 120);

-- Puts a model behind a preset at a priority (1 = tried first) with its own wait (null = the usual one), or takes it off (p_priority null).
drop function horsegpt.admin_set_preset_model(text, uuid, int, text);
create or replace function horsegpt.admin_set_preset_model(p_preset text, p_model uuid, p_priority int, p_reason text, p_timeout_ms int default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform horsegpt.ai_admin_guard(p_reason);
  if p_priority is null then
    delete from horsegpt.ai_preset_models where preset_slug = p_preset and model_id = p_model;
  else
    insert into horsegpt.ai_preset_models (preset_slug, model_id, priority, timeout_ms) values (p_preset, p_model, p_priority, p_timeout_ms)
    on conflict (preset_slug, model_id) do update set priority = excluded.priority, timeout_ms = excluded.timeout_ms;
  end if;
  perform horsegpt.audit_write('ai_preset.model', 'ai_preset', p_preset, null,
    jsonb_build_object('model', p_model, 'priority', p_priority, 'timeout_ms', p_timeout_ms), p_reason);
end $$;
revoke all on function horsegpt.admin_set_preset_model(text, uuid, int, text, int) from public, anon;
grant execute on function horsegpt.admin_set_preset_model(text, uuid, int, text, int) to authenticated;

-- Server only: the healthy candidates for a preset, with keys from Vault and each one's own wait.
drop function horsegpt.ai_pool(text);
create or replace function horsegpt.ai_pool(p_preset text)
returns table (account_id uuid, account_label text, kind text, base_url text, share_of_traffic int,
  model_id text, reads_images boolean, priority int, api_key text, timeout_ms int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.kind, a.base_url, a.share_of_traffic, m.model_id, m.reads_images, pm.priority, s.decrypted_secret::text, pm.timeout_ms
       from horsegpt.ai_preset_models pm
       join horsegpt.ai_presets p on p.slug = pm.preset_slug and p.enabled
       join horsegpt.ai_models m on m.id = pm.model_id and m.enabled
       join horsegpt.ai_accounts a on a.id = m.account_id and a.enabled
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where pm.preset_slug = $1 and (a.cooldown_until is null or a.cooldown_until <= now())
      order by pm.priority, a.label'
    using p_preset;
end $$;
revoke all on function horsegpt.ai_pool(text) from public, anon, authenticated;
grant execute on function horsegpt.ai_pool(text) to service_role;
