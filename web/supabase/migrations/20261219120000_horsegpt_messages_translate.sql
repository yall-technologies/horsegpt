-- Messages (BarnLine) change file for build package W19: translate and auto-translate, and rich text (BarnLine spec
-- v2). Translation runs through the one AI connector at the moment a member asks; the translated text is shown and
-- never stored; the model call is logged as counts only (ai_usage), never the text.
--   1. dm_members.auto_translate: a language code per member per conversation (empty = off).
--   2. dm_message_texts(p_ids): the text of messages I can read, for the translate call (same access as the list).
--   3. dm_auto_translate_set / dm_auto_translate.
--   4. Settings row messages_translate_languages ("en,es"; Admin adds more). Prompt messages.translate (editable in
--      Admin, versioned). Switches messages_translate_on, messages_auto_translate_on.
-- Undo: undo/UNDO_20261219120000_horsegpt_messages_translate.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

alter table horsegpt_lockbox.dm_members add column if not exists auto_translate text;
do $$ begin -- kept if an undo left it in place, so the file can be applied again
  if not exists (select 1 from pg_constraint where conname = 'dm_members_auto_translate_check' and conrelid = 'horsegpt_lockbox.dm_members'::regclass) then
    alter table horsegpt_lockbox.dm_members add constraint dm_members_auto_translate_check check (auto_translate is null or auto_translate ~ '^[a-z]{2,3}(-[A-Z]{2})?$');
  end if;
end $$;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, nullable, label, category) values
  ('messages_translate_languages', '"en,es"'::jsonb, false, true,
   'Languages members can translate messages into, as codes separated by commas (en English, es Spanish).',
   'text', false, 'Translate languages', 'Messages')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_translate_on', true, true, 'Messages: off hides Translate on a message.'),
  ('messages_auto_translate_on', true, true, 'Messages: off hides auto-translate for a conversation.')
on conflict (key) do nothing;

insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('messages.translate', $p$You translate short chat messages between horse people for HorseGPT.
Translate each message into {{language}}. Keep names, horse names, numbers, times, emoji and @handles exactly as written.
Keep horse words as horse people say them in {{language}}. If a message is already in {{language}}, return it unchanged.
Reply with JSON only: {"items": [{"id": "<the id given>", "text": "<translation>"}]} with one item for every message given.$p$,
   'Messages W19: translate and auto-translate. Fills {{language}}.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key);

create function horsegpt.dm_message_texts(p_ids uuid[])
  returns table (id uuid, body text)
  language sql stable security definer set search_path = ''
as $$
  select d.id, coalesce(d.body, d.transcript) from horsegpt_lockbox.dm_messages d
  where d.id = any (p_ids[1:100]) and horsegpt.dm_message_ok(d.id) is not null and coalesce(d.body, d.transcript) is not null;
$$;
alter function horsegpt.dm_message_texts(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_message_texts(uuid[]) from public, anon;
grant execute on function horsegpt.dm_message_texts(uuid[]) to authenticated, service_role;

create function horsegpt.dm_auto_translate_set(p_thread uuid, p_lang text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_langs text[] := string_to_array(replace(coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'messages_translate_languages'), ''), ' ', ''), ',');
begin
  if horsegpt_lockbox.my_link() is null or not horsegpt.dm_thread_access(p_thread) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  if p_lang is not null and not (p_lang = any (v_langs)) then raise exception 'HG_BAD_LANGUAGE' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, auto_translate) values (p_thread, horsegpt_lockbox.my_link(), p_lang)
  on conflict (thread_id, link_id) do update set auto_translate = excluded.auto_translate;
end $$;
alter function horsegpt.dm_auto_translate_set(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_auto_translate_set(uuid, text) from public, anon;
grant execute on function horsegpt.dm_auto_translate_set(uuid, text) to authenticated, service_role;

create function horsegpt.dm_auto_translate(p_thread uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select m.auto_translate from horsegpt_lockbox.dm_members m
  where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link();
$$;
alter function horsegpt.dm_auto_translate(uuid) owner to postgres;
revoke all on function horsegpt.dm_auto_translate(uuid) from public, anon;
grant execute on function horsegpt.dm_auto_translate(uuid) to authenticated, service_role;
