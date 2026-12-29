-- Undo of 20261226169920_horsegpt_ai_adapter.sql. Put the older code back FIRST: the new code needs these settings.
-- Lost: the waits Admin set, and which models were put behind the look-up preset. Longer names saved meanwhile are cut to the old length.
drop function if exists horsegpt.ai_pool(text);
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
revoke all on function horsegpt.ai_pool(text) from public, anon, authenticated;
grant execute on function horsegpt.ai_pool(text) to service_role;
drop function if exists horsegpt.admin_set_preset_model(text, uuid, int, text, int);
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
revoke all on function horsegpt.admin_set_preset_model(text, uuid, int, text) from public, anon;
grant execute on function horsegpt.admin_set_preset_model(text, uuid, int, text) to authenticated;
alter table horsegpt.ai_preset_models drop column if exists timeout_ms;
delete from horsegpt.ai_presets where slug = 'embed';
update horsegpt.ai_usage set provider = left(provider, 30) where char_length(provider) > 30;
alter table horsegpt.ai_usage drop constraint if exists ai_usage_provider_check,
  add constraint ai_usage_provider_check check (provider is null or char_length(provider) <= 30);
update horsegpt.upload_log set model = left(model, 80) where char_length(model) > 80;
alter table horsegpt.upload_log drop constraint if exists upload_log_model_check,
  add constraint upload_log_model_check check (model is null or char_length(model) <= 80);
delete from horsegpt.setting_definitions where key in ('ai_first_word_seconds', 'ai_whole_reply_seconds', 'ai_paper_reply_seconds', 'ai_chat_answer_seconds', 'ai_use_embed');
delete from horsegpt.system_settings where key in ('ai_first_word_seconds', 'ai_whole_reply_seconds', 'ai_paper_reply_seconds', 'ai_chat_answer_seconds', 'ai_use_embed');
