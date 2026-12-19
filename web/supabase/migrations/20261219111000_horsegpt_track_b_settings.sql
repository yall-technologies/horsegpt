-- Track B settings (My Horses W4, StableBook spec 9.2-9.3; Messages W5 change file M1, BarnLine spec 9.2-9.3):
-- today's fixed numbers become rows in horsegpt.system_settings, edited on the admin panel (audit_log, Zod bounds in
-- core/policy), plus each app's on/off switch in horsegpt.feature_switches. Same numbers as today, so nothing changes
-- for members until an admin edits a row. A setting left empty means no limit (BarnLine 12.3: no new caps).
-- Undo: undo/UNDO_20261219111000_horsegpt_track_b_settings.sql (restores the three function bodies, removes the rows).
--   dm_send               100 messages a day        -> messages_daily_send_limit
--   group_chat_send       200 group messages a day  -> messages_group_daily_send_limit
--   guard_hidden_and_limits (horses only) 50 a day  -> horse_add_daily_limit (pages keep 20: Corral's number)
--   screens: thread page 40, files per upload 20, file 50 MB, photo 5 MB -> messages_thread_page,
--            horse_files_per_upload, horse_file_max_mb, horse_photo_max_mb
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_daily_send_limit', '100'::jsonb, false, true, 'Private messages one member can send in 24 hours (empty: no limit).',
   'integer', 1, 100000, true, 'Messages a day (each member)', 'Messages', 'a day'),
  ('messages_group_daily_send_limit', '200'::jsonb, false, true, 'Group chat messages one member can send in 24 hours (empty: no limit).',
   'integer', 1, 100000, true, 'Group messages a day (each member)', 'Messages', 'a day'),
  ('messages_thread_page', '40'::jsonb, false, true, 'Messages shown at a time in a conversation before Older messages.',
   'integer', 10, 200, false, 'Messages per screen', 'Messages', 'messages'),
  ('horse_add_daily_limit', '50'::jsonb, false, true, 'New horses one member can add in 24 hours (empty: no limit).',
   'integer', 1, 1000, true, 'Horses added a day (each member)', 'My Horses', 'a day'),
  ('horse_files_per_upload', '20'::jsonb, false, true, 'Files a member can add to a horse in one go.',
   'integer', 1, 100, false, 'Files per upload', 'My Horses', 'files'),
  ('horse_file_max_mb', '50'::jsonb, false, true, 'Largest single file a member can add to a horse.',
   'integer', 1, 500, false, 'Largest horse file', 'My Horses', 'MB'),
  ('horse_photo_max_mb', '5'::jsonb, false, true, 'Largest horse photo after the phone shrinks it.',
   'integer', 1, 50, false, 'Largest horse photo', 'My Horses', 'MB')
on conflict (key) do nothing;

-- Each app's on/off switch (every app has one). Members can read them so screens show the paused line.
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_app_on', true, true, 'My Horses: off shows "My Horses is paused by HorseGPT. Your horses are safe." Data is never touched.'),
  ('messages_app_on', true, true, 'Messages: off shows "Messages are paused. Nothing was lost." Every message is kept.')
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION "horsegpt"."dm_send"("p_thread" "uuid", "p_body" "text", "p_attachments" "jsonb" DEFAULT '[]'::"jsonb", "p_card" "jsonb" DEFAULT NULL::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
        v_limit int := horsegpt.setting_int('messages_daily_send_limit');
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if v_limit is not null and not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
             where coalesce(a ->> 'path', '') not like p_thread::text || '/' || v_uid::text || '/%'
                or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file')) then
    raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
  end if;
  if p_card is not null and (p_card ->> 'kind' not in ('animal', 'profile') or (p_card ->> 'id') is null) then
    raise exception 'HG_BAD_CARD' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (p_thread, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb), p_card)
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  update horsegpt_lockbox.dm_members set last_read_at = now() where thread_id = p_thread and link_id = v_me;
  perform horsegpt.notify(v_other, 'messages', 'new_message', 'New message', null, '/messages/' || p_thread, v_uid, 'thread', p_thread);
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."group_chat_send"("p_group" "uuid", "p_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid; v_limit int := horsegpt.setting_int('messages_group_daily_send_limit');
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if v_limit is not null and not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % group messages a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."guard_hidden_and_limits"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      v_limit := case when tg_table_name = 'profiles' then 20 else horsegpt.setting_int('horse_add_daily_limit') end;
      if tg_table_name = 'profiles' then
        select count(*) into v_count from horsegpt.profiles p
        where p.owner_id = new.owner_id and p.created_at > now() - interval '1 day';
      else
        select count(*) into v_count from horsegpt.animals a
        where a.owner_id = new.owner_id and a.created_at > now() - interval '1 day';
      end if;
      if v_limit is not null and v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
