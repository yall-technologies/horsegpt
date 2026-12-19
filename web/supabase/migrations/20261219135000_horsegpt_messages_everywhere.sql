-- Messages (BarnLine) change file M21: look, names, everywhere and storage (BarnLine spec v2 BL-36 to BL-38, B-076,
-- B-077, B-091 to B-096; build package W36).
--   1. Chat backgrounds: a list of Quiet Barn colours and images that Admin keeps (dm_themes, no gradients), or a
--      photo of my own from this chat. Anyone in the chat can change it and everyone sees it (Messenger, iMessage).
--   2. Nicknames: in a 1:1 chat either person can set what the other is called there ("Doc" for the vet). Groups keep
--      their rule (mine, or anyone's for chat admins).
--   3. No-signal fallback: when the other person in a 1:1 chat is one of my own emergency contacts, the chat knows the
--      number I saved for them, so a stuck message can open my phone's texting app (B-094). Only numbers I typed.
--   4. Storage: space my own uploads use, by chat and kind, and clearing my own uploads by kind (B-095). File size is
--      bounded by plan storage from Plans and Billing (B-096).
--   5. Switches for themes, nicknames, quick reply, share target, text fallback and the storage manager.
-- Undo: undo/UNDO_20261219135000_horsegpt_messages_everywhere.sql (restores dm_label_set, removes the new functions
-- and switches; new columns and the theme list stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Theme list (Admin) and the chat's pick.
create table if not exists horsegpt.dm_themes (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text not null check (char_length(label) between 1 and 60),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  ink text not null default '#14201F' check (ink ~ '^#[0-9A-Fa-f]{6}$'),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table horsegpt.dm_themes enable row level security;
create policy dm_themes_read on horsegpt.dm_themes for select to authenticated using (active or horsegpt.is_admin());
grant select on horsegpt.dm_themes to authenticated;

insert into horsegpt.dm_themes (key, label, color, ink, sort) values
  ('plain', 'Plain', '#FFFFFF', '#14201F', 0),
  ('barn_cream', 'Barn cream', '#F8F4EA', '#14201F', 10),
  ('pasture', 'Pasture', '#E3EFEA', '#14201F', 20),
  ('teal', 'Teal', '#0B6E66', '#FFFFFF', 30),
  ('hay', 'Hay', '#FBEFD0', '#14201F', 40),
  ('arena_sand', 'Arena sand', '#EFE6D6', '#14201F', 50),
  ('saddle', 'Saddle', '#6B4A2F', '#FFFFFF', 60),
  ('night_check', 'Night check', '#14201F', '#FFFFFF', 70)
on conflict (key) do nothing;

alter table horsegpt_lockbox.dm_threads add column if not exists theme_key text;
alter table horsegpt_lockbox.dm_threads add column if not exists theme_photo text;
alter table horsegpt_lockbox.dm_threads add column if not exists theme_by uuid;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_themes_on', true, true, 'Messages: off hides chat backgrounds (chats show plain).'),
  ('messages_nicknames_on', true, true, 'Messages: off stops new nicknames in 1:1 chats (set ones stay).'),
  ('messages_quick_reply_on', true, true, 'Messages: off hides Reply on message alerts.'),
  ('messages_share_target_on', true, true, 'Messages: off hides Share to a chat.'),
  ('messages_text_fallback_on', true, true, 'Messages: off hides Send as text when a message is stuck.'),
  ('messages_storage_manager_on', true, true, 'Messages: off hides the storage screen.')
on conflict (key) do nothing;

create function horsegpt.dm_themes_list()
  returns table (key text, label text, color text, ink text, image_path text, active boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.key, t.label, t.color, t.ink, t.image_path, t.active from horsegpt.dm_themes t
   where (select auth.uid()) is not null and (t.active or horsegpt.is_admin())
   order by t.sort, t.label;
$$;
alter function horsegpt.dm_themes_list() owner to postgres;
revoke all on function horsegpt.dm_themes_list() from public, anon;
grant execute on function horsegpt.dm_themes_list() to authenticated, service_role;

-- Admin keeps the list (logged). Colours only: the brand has no gradients.
create function horsegpt.dm_theme_save(p_key text, p_label text, p_color text, p_ink text, p_image text, p_sort integer, p_active boolean)
  returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  insert into horsegpt.dm_themes (key, label, color, ink, image_path, sort, active)
  values (p_key, btrim(p_label), p_color, coalesce(p_ink, '#14201F'), nullif(btrim(coalesce(p_image, '')), ''), coalesce(p_sort, 0), coalesce(p_active, true))
  on conflict (key) do update set label = excluded.label, color = excluded.color, ink = excluded.ink, image_path = excluded.image_path,
    sort = excluded.sort, active = excluded.active;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.theme', 'dm_theme', p_key, jsonb_build_object('label', p_label, 'color', p_color, 'active', p_active));
end $$;
alter function horsegpt.dm_theme_save(text, text, text, text, text, integer, boolean) owner to postgres;
revoke all on function horsegpt.dm_theme_save(text, text, text, text, text, integer, boolean) from public, anon;
grant execute on function horsegpt.dm_theme_save(text, text, text, text, text, integer, boolean) to authenticated, service_role;

-- Anyone in the chat sets the background: a listed theme, or a photo already uploaded to this chat's folder; null
-- for both goes back to plain.
create function horsegpt.dm_theme_set(p_thread uuid, p_key text, p_photo text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_switch_on('messages_themes_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if p_key is not null and not exists (select 1 from horsegpt.dm_themes t where t.key = p_key and t.active) then
    raise exception 'HG_BAD_THEME' using errcode = '22023';
  end if;
  if p_photo is not null and (p_photo not like p_thread::text || '/' || (select auth.uid())::text || '/%' or p_photo like '%..%') then
    raise exception 'HG_BAD_PHOTO' using errcode = '22023';
  end if;
  update horsegpt_lockbox.dm_threads set theme_key = p_key, theme_photo = p_photo, theme_by = horsegpt_lockbox.my_link() where id = p_thread;
end $$;
alter function horsegpt.dm_theme_set(uuid, text, text) owner to postgres;
revoke all on function horsegpt.dm_theme_set(uuid, text, text) from public, anon;
grant execute on function horsegpt.dm_theme_set(uuid, text, text) to authenticated, service_role;

create function horsegpt.dm_theme_get(p_thread uuid)
  returns table (key text, color text, ink text, image_path text, photo text)
  language sql stable security definer set search_path = ''
as $$
  select t.theme_key, th.color, th.ink, th.image_path, t.theme_photo
    from horsegpt_lockbox.dm_threads t left join horsegpt.dm_themes th on th.key = t.theme_key and th.active
   where t.id = p_thread and horsegpt.dm_thread_access(p_thread) and horsegpt.dm_switch_on('messages_themes_on')
     and (t.theme_key is not null or t.theme_photo is not null);
$$;
alter function horsegpt.dm_theme_get(uuid) owner to postgres;
revoke all on function horsegpt.dm_theme_get(uuid) from public, anon;
grant execute on function horsegpt.dm_theme_get(uuid) to authenticated, service_role;

-- 2. Nicknames: in a 1:1 chat either person may name the other (only the nickname; tags stay mine or an admin's).
create or replace function horsegpt.dm_label_set(p_thread uuid, p_link uuid, p_label text, p_nickname text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_who uuid := coalesce(p_link, horsegpt_lockbox.my_link());
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if v_who <> v_me and not horsegpt.dm_is_chat_admin(p_thread) then
    if not (horsegpt.dm_switch_on('messages_nicknames_on')
            and exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and t.kind = 'direct')) then
      raise exception 'HG_NOT_ALLOWED: chat admins only' using errcode = '42501';
    end if;
    update horsegpt_lockbox.dm_members set nickname = nullif(btrim(coalesce(p_nickname, '')), '')
     where thread_id = p_thread and link_id = v_who;
    if not found then raise exception 'HG_NOT_FOUND: that person has not opened this chat yet' using errcode = '22023'; end if;
    return;
  end if;
  update horsegpt_lockbox.dm_members set label = nullif(btrim(coalesce(p_label, '')), ''), nickname = nullif(btrim(coalesce(p_nickname, '')), '')
   where thread_id = p_thread and link_id = v_who;
  if not found then raise exception 'HG_NOT_FOUND: that person has not opened this chat yet' using errcode = '22023'; end if;
end $$;

-- 3. No-signal fallback: the number I saved for this person as an emergency contact, or null.
create function horsegpt.dm_text_fallback(p_thread uuid) returns text
  language plpgsql stable security definer set search_path = ''
as $$
declare v_other uuid; v_phone text;
begin
  if (select auth.uid()) is null or not horsegpt.dm_switch_on('messages_text_fallback_on') or not horsegpt.dm_thread_access(p_thread) then return null; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and t.kind = 'direct') then return null; end if;
  select horsegpt.user_of_link(m.link_id) into v_other from horsegpt_lockbox.dm_members m
   where m.thread_id = p_thread and m.link_id <> horsegpt_lockbox.my_link() limit 1;
  if v_other is null then return null; end if;
  select e.phone into v_phone
    from horsegpt_lockbox.emergency_contacts e, auth.users u
   where e.user_id = (select auth.uid()) and u.id = v_other and e.phone is not null and u.phone is not null
     and length(regexp_replace(e.phone, '[^0-9]', '', 'g')) >= 7
     and right(regexp_replace(e.phone, '[^0-9]', '', 'g'), 10) = right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 10)
   order by e.sort limit 1;
  return v_phone;
end $$;
alter function horsegpt.dm_text_fallback(uuid) owner to postgres;
revoke all on function horsegpt.dm_text_fallback(uuid) from public, anon;
grant execute on function horsegpt.dm_text_fallback(uuid) to authenticated, service_role;

-- 4. Storage: my own uploads in Messages (dm-media/<chat>/<me>/...), by chat and kind. Sizes come from the file
-- store's own record of each file.
create function horsegpt.member_storage_by_chat()
  returns table (thread_id uuid, title text, kind text, bytes bigint, files integer)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not horsegpt.dm_switch_on('messages_storage_manager_on') then return; end if;
  return query
  with mine as (
    select (storage.foldername(o.name))[1] as folder,
           case when o.metadata->>'mimetype' like 'image/%' then 'photos' when o.metadata->>'mimetype' like 'video/%' then 'videos'
                when o.metadata->>'mimetype' like 'audio/%' then 'voice' else 'files' end as k,
           coalesce((o.metadata->>'size')::bigint, 0) as size
      from storage.objects o
     where o.bucket_id = 'dm-media' and (storage.foldername(o.name))[2] = (select auth.uid())::text
  )
  select t.id, coalesce(t.title, (select string_agg(horsegpt.display_name(horsegpt.user_of_link(m.link_id)), ', ') from horsegpt_lockbox.dm_members m
                                    where m.thread_id = t.id and m.link_id <> horsegpt_lockbox.my_link())),
         mine.k, sum(mine.size)::bigint, count(*)::int
    from mine join horsegpt_lockbox.dm_threads t on t.id::text = mine.folder
   group by t.id, t.title, mine.k
   order by 4 desc;
end $$;
alter function horsegpt.member_storage_by_chat() owner to postgres;
revoke all on function horsegpt.member_storage_by_chat() from public, anon;
grant execute on function horsegpt.member_storage_by_chat() to authenticated, service_role;

-- Which of my own files to clear: one chat or all, one kind or all. The app removes them through the file store
-- (its rule lets me remove only my own folder); messages that held them show "File not available".
create function horsegpt.dm_storage_paths(p_thread uuid, p_kind text) returns setof text
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not horsegpt.dm_switch_on('messages_storage_manager_on') then return; end if;
  if p_kind is not null and p_kind not in ('photos', 'videos', 'voice', 'files') then raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
  return query
  select o.name from storage.objects o
   where o.bucket_id = 'dm-media' and (storage.foldername(o.name))[2] = (select auth.uid())::text
     and (p_thread is null or (storage.foldername(o.name))[1] = p_thread::text)
     and (p_kind is null or p_kind = case when o.metadata->>'mimetype' like 'image/%' then 'photos' when o.metadata->>'mimetype' like 'video/%' then 'videos'
                                           when o.metadata->>'mimetype' like 'audio/%' then 'voice' else 'files' end);
end $$;
alter function horsegpt.dm_storage_paths(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_storage_paths(uuid, text) from public, anon;
grant execute on function horsegpt.dm_storage_paths(uuid, text) to authenticated, service_role;
