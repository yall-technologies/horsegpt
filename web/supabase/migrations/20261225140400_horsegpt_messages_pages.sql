-- Starting chats, and a page's own messages: a member writes to a page, its owner answers as the page, with saved and automatic replies and updates to followers.
-- Copies any old BarnLine chat into Messages; the old rows stay as they are.
-- Undo: web/supabase/undo/UNDO_20261225140400_horsegpt_messages_pages.sql

-- A seller with a live ad, or someone I follow or share a team with, gets my first message straight in the list; anyone else sees it under Requests.
create or replace function horsegpt._msg_expected(p_from uuid, p_to uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.follows_member(p_to, p_from) or horsegpt.share_team(p_to, p_from)
      or exists (select 1 from horsegpt.listings l where l.seller_id = p_to and l.status = 'active' and l.expires_at > now());
$$;
create or replace function horsegpt.dm_member_request_state() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me_link uuid := horsegpt_lockbox.my_link();
begin
  if v_me_link is not null and new.link_id <> v_me_link
     and not exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = new.thread_id and t.page_id is not null)
     and not horsegpt._msg_expected((select auth.uid()), horsegpt.user_of_link(new.link_id)) then
    new.state := 'request';
    new.state_at := now();
  end if;
  return new;
end $$;

create or replace function horsegpt.dm_can_message(p_other uuid) returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt._msg_parent_off((select auth.uid()), p_other, false) then 'parent_off'
    else horsegpt.youth_message_rule((select auth.uid()), p_other) end;
$$;

create or replace function horsegpt._msg_pair(p_other uuid, p_page uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid := horsegpt._msg_link(p_other); v_t uuid;
  v_side uuid := (select horsegpt._msg_link(p.owner_id) from horsegpt.profiles p where p.id = p_page);
begin
  perform pg_advisory_xact_lock(hashtextextended(least(v_me, v_other)::text || greatest(v_me, v_other)::text || coalesce(p_page::text, ''), 0));
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
    join horsegpt_lockbox.dm_threads t on t.id = a.thread_id and t.page_id is not distinct from p_page and t.page_link is not distinct from v_side
   where a.link_id = v_me order by t.created_at limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads (page_id, page_link) values (p_page, v_side) returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me), (v_t, v_other);
  end if;
  return v_t;
end $$;

create or replace function horsegpt.dm_open(p_user uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_why text := horsegpt.dm_can_message(p_user);
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why = 'ok' and not horsegpt._msg_expected((select auth.uid()), p_user)
     and exists (select 1 from horsegpt_lockbox.msg_prefs s where s.link_id = horsegpt._msg_link(p_user) and s.who = 'people_i_know')
     and not exists (select 1 from horsegpt_lockbox.dm_members a join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id
                      join horsegpt_lockbox.dm_threads t on t.id = a.thread_id and t.page_id is null and t.page_link is null
                      where a.link_id = horsegpt_lockbox.my_link() and b.link_id = horsegpt._msg_link(p_user)) then v_why := 'people_i_know'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  return horsegpt._msg_pair(p_user, null);
end $$;

-- BarnLine was the first try at private chat. Its two functions stay while the old site is still up: they ask the same questions as any private chat,
-- and what they send lands in Messages too.
CREATE OR REPLACE FUNCTION horsegpt.barnline_open_thread(p_other uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_a uuid; v_b uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_other is null or p_other = v_uid then raise exception 'Pick another member' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_other) then
    raise exception 'Member not found' using errcode = '22023';
  end if;
  if exists (
    select 1 from horsegpt.blocks b
     where (b.blocker = v_uid and b.blocked = p_other) or (b.blocker = p_other and b.blocked = v_uid)
  ) then
    raise exception 'This chat is blocked' using errcode = '42501';
  end if;
  perform horsegpt.dm_open(p_other);
  if v_uid < p_other then v_a := v_uid; v_b := p_other; else v_a := p_other; v_b := v_uid; end if;
  insert into horsegpt.barnline_threads (member_a, member_b) values (v_a, v_b)
  on conflict (member_a, member_b) do nothing;
  select t.id into v_id from horsegpt.barnline_threads t where t.member_a = v_a and t.member_b = v_b;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.barnline_send(p_thread uuid, p_body text, p_warned boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_other uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select case when t.member_a = v_uid then t.member_b else t.member_a end into v_other
    from horsegpt.barnline_threads t where t.id = p_thread and (t.member_a = v_uid or t.member_b = v_uid);
  if v_other is null then
    raise exception 'Thread closed' using errcode = '42501';
  end if;
  if horsegpt.blocked_either(v_other) then raise exception 'This chat is blocked' using errcode = '42501'; end if;
  perform horsegpt.msg_send(horsegpt.dm_open(v_other), p_body);
  insert into horsegpt.barnline_messages (thread_id, sender_id, body, scrub_warned)
  values (p_thread, v_uid, btrim(p_body), coalesce(p_warned, false))
  returning id into v_id;
  return v_id;
end $function$;
-- A BarnLine chat somebody already has moves over with its words, times and order, into the private chat the two share.
do $$ declare r record; v_t uuid; begin
  for r in select t.id, t.created_at, horsegpt._msg_link(t.member_a) as a, horsegpt._msg_link(t.member_b) as b from horsegpt.barnline_threads t
            where exists (select 1 from horsegpt.barnline_messages m where m.thread_id = t.id) loop
    continue when r.a is null or r.b is null;
    select x.thread_id into v_t from horsegpt_lockbox.dm_members x join horsegpt_lockbox.dm_members y on y.thread_id = x.thread_id and y.link_id = r.b
      join horsegpt_lockbox.dm_threads t on t.id = x.thread_id and t.page_id is null and t.page_link is null where x.link_id = r.a order by t.created_at limit 1;
    if v_t is null then
      v_t := r.id;
      insert into horsegpt_lockbox.dm_threads (id, created_at, last_message_at) values (v_t, r.created_at, r.created_at);
      insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, r.a), (v_t, r.b);
    end if;
    insert into horsegpt_lockbox.dm_messages (id, thread_id, sender_link, body, created_at)
      select m.id, v_t, horsegpt._msg_link(m.sender_id), m.body, m.created_at from horsegpt.barnline_messages m where m.thread_id = r.id on conflict (id) do nothing;
    update horsegpt_lockbox.dm_threads t set last_message_at = greatest(t.last_message_at, (select max(m.created_at) from horsegpt.barnline_messages m where m.thread_id = r.id)) where t.id = v_t;
  end loop;
end $$;

create or replace function horsegpt.msg_open_page(p_page uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_why text;
begin
  if not horsegpt.flag_on('page_messages') then raise exception 'HG_OFF: page messages are off right now' using errcode = '42501'; end if;
  select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_page and p.claim_status in ('claimed', 'verified') and horsegpt.social_page_visible(p.id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: that page is not here' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(v_owner);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  return horsegpt._msg_pair(v_owner, p_page);
end $$;

-- A page writes first only to someone who follows it.
create or replace function horsegpt.msg_open_follower(p_page uuid, p_user uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_why text;
begin
  if not horsegpt.flag_on('page_messages') then raise exception 'HG_OFF: page messages are off right now' using errcode = '42501'; end if;
  if not horsegpt.owns_profile(p_page) then raise exception 'HG_NOT_ALLOWED: only the page owner' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.follows f where f.follower = p_user and f.target_kind = 'profile' and f.target_id = p_page) then
    raise exception 'HG_NOT_FOLLOWING: a page can write only to people who follow it' using errcode = '42501';
  end if;
  v_why := horsegpt.dm_can_message(p_user);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if (select count(*) from horsegpt_lockbox.dm_threads t where t.page_id = p_page and t.created_at > now() - interval '1 day'
        and exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = t.id and m.link_id = horsegpt_lockbox.my_link())) >= horsegpt.setting_int('page_new_chats_per_day', 50) then
    raise exception 'HG_RATE_LIMIT: %', horsegpt.setting_int('page_new_chats_per_day', 50) using errcode = '54000';
  end if;
  return horsegpt._msg_pair(p_user, p_page);
end $$;

-- A page's automatic replies: hello on the first message, an answer when a word matches, and the away note. Each at most once in the set time.
create or replace function horsegpt._msg_page_answers(p_chat uuid, p_page uuid, p_from uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; s record; v_text text; v_said text[]; v_words text := lower(coalesce(p_body, ''));
begin
  select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_page;
  if v_owner is null or v_owner = p_from then return; end if;
  select * into s from horsegpt_lockbox.page_reply_setup r where r.page_id = p_page;
  v_said := array(select d.body from horsegpt_lockbox.dm_messages d join horsegpt_lockbox.msg_extras x on x.message_id = d.id and x.automatic
    where d.thread_id = p_chat and d.created_at > now() - make_interval(hours => horsegpt.setting_int('page_auto_reply_hours', 24)));
  if s.hello is not null and (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = p_chat) = 1 then
    perform horsegpt._msg_put(v_owner, p_chat, s.hello, '{}'::jsonb, true);
  end if;
  select r.body into v_text from horsegpt_lockbox.page_replies r where r.page_id = p_page and exists (select 1 from unnest(r.words) w where position(w in v_words) > 0)
     and not (r.body = any (v_said)) order by r.created_at limit 1;
  if v_text is null and s.away_on and not (s.away = any (v_said)) then v_text := s.away; end if;
  if v_text is not null then perform horsegpt._msg_put(v_owner, p_chat, v_text, '{}'::jsonb, true); end if;
exception when insufficient_privilege then return;
end $$;

create or replace function horsegpt.page_reply_setup_get(p_page uuid) returns table (name text, slug text, hello text, away_on boolean, away text, followers int)
language sql stable security definer set search_path = '' as $$
  select p.name, p.slug, s.hello, coalesce(s.away_on, false), s.away,
         (select count(*)::int from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = p.id)
    from horsegpt.profiles p left join horsegpt_lockbox.page_reply_setup s on s.page_id = p.id where p.id = p_page and p.owner_id = (select auth.uid());
$$;
create or replace function horsegpt.page_reply_setup_save(p_page uuid, p_hello text, p_away_on boolean, p_away text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.owns_profile(p_page) then raise exception 'HG_NOT_ALLOWED: only the page owner' using errcode = '42501'; end if;
  if p_away_on and nullif(btrim(coalesce(p_away, '')), '') is null then raise exception 'HG_EMPTY: write the away note first' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.page_reply_setup (page_id, hello, away_on, away) values (p_page, nullif(left(btrim(p_hello), 1000), ''), coalesce(p_away_on, false), nullif(left(btrim(p_away), 1000), ''))
    on conflict (page_id) do update set hello = excluded.hello, away_on = excluded.away_on, away = excluded.away, changed_at = now();
end $$;
create or replace function horsegpt.page_reply_list(p_page uuid) returns table (id uuid, label text, body text, words text[]) language sql stable security definer set search_path = '' as $$
  select r.id, r.label, r.body, r.words from horsegpt_lockbox.page_replies r where r.page_id = p_page and horsegpt.owns_profile(p_page) order by r.label;
$$;
create or replace function horsegpt.page_reply_save(p_page uuid, p_id uuid, p_label text, p_body text, p_words text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_words text[] := array(select distinct lower(btrim(w)) from unnest(string_to_array(coalesce(p_words, ''), ',')) w where char_length(btrim(w)) between 2 and 40 limit 20);
begin
  if not horsegpt.owns_profile(p_page) then raise exception 'HG_NOT_ALLOWED: only the page owner' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_label, '')), '') is null or nullif(btrim(coalesce(p_body, '')), '') is null then raise exception 'HG_EMPTY: a name and the words' using errcode = '22023'; end if;
  if p_id is not null then
    update horsegpt_lockbox.page_replies set label = left(btrim(p_label), 60), body = left(btrim(p_body), 1000), words = v_words where id = p_id and page_id = p_page returning id into v_id;
  else
    if (select count(*) from horsegpt_lockbox.page_replies r where r.page_id = p_page) >= horsegpt.setting_int('page_saved_replies_max', 50) then
      raise exception 'HG_REPLY_LIMIT: %', horsegpt.setting_int('page_saved_replies_max', 50) using errcode = '54000';
    end if;
    insert into horsegpt_lockbox.page_replies (page_id, label, body, words) values (p_page, left(btrim(p_label), 60), left(btrim(p_body), 1000), v_words) returning id into v_id;
  end if;
  return v_id;
end $$;
create or replace function horsegpt.page_reply_remove(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from horsegpt_lockbox.page_replies r where r.id = p_id and horsegpt.owns_profile(r.page_id);
$$;

-- An update goes to everyone who follows the page. It is read under Updates and rings no bell; muting the page hides it.
create or replace function horsegpt.page_update_send(p_page uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.flag_on('page_updates') then raise exception 'HG_OFF: page updates are off right now' using errcode = '42501'; end if;
  if not horsegpt.owns_profile(p_page) or not horsegpt.is_member() then raise exception 'HG_NOT_ALLOWED: only the page owner' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_body, '')), '') is null then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if (select count(*) from horsegpt_lockbox.page_message_updates u where u.page_id = p_page and u.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_updates_per_day', 3) then
    raise exception 'HG_RATE_LIMIT: % updates a day', horsegpt.setting_int('page_updates_per_day', 3) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.page_message_updates (page_id, author_link, body) values (p_page, horsegpt_lockbox.my_link(), left(btrim(p_body), 2000)) returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.page_update_remove(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from horsegpt_lockbox.page_message_updates u where u.id = p_id and horsegpt.owns_profile(u.page_id);
$$;
create or replace function horsegpt.page_updates(p_page uuid default null, p_before timestamptz default null)
returns table (id uuid, page_id uuid, page_name text, slug text, photo text, body text, mine boolean, fresh boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, p.id, p.name, p.slug, p.photo_path, u.body, p.owner_id = (select auth.uid()),
         p.owner_id <> (select auth.uid()) and u.created_at > coalesce((select s.updates_seen_at from horsegpt_lockbox.msg_prefs s where s.link_id = horsegpt_lockbox.my_link()), '-infinity'), u.created_at
    from horsegpt_lockbox.page_message_updates u join horsegpt.profiles p on p.id = u.page_id
   where (p_page is null or p.id = p_page) and horsegpt.flag_on('page_updates') and horsegpt.social_page_visible(p.id) and u.created_at < coalesce(p_before, 'infinity')
     and (p.owner_id = (select auth.uid()) or (exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.id)
       and not exists (select 1 from horsegpt.mutes m where m.muter = (select auth.uid()) and m.target_kind = 'profile' and m.target_id = p.id)))
   order by u.created_at desc limit 50;
$$;
create or replace function horsegpt.page_updates_seen() returns void language sql security definer set search_path = '' as $$
  insert into horsegpt_lockbox.msg_prefs (link_id, updates_seen_at) select horsegpt_lockbox.my_link(), now() where horsegpt.is_member()
  on conflict (link_id) do update set updates_seen_at = now();
$$;
-- The pages I can answer as.
create or replace function horsegpt.msg_my_pages() returns table (id uuid, name text, slug text, waiting int) language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug, (select count(*)::int from horsegpt._msg_mine() c where c.page_id = p.id and c.kind = 'page' and c.my_page
           and exists (select 1 from horsegpt._msg_slice(c.chat, 'page', null, horsegpt._msg_last_read(c.chat, 'page'), 99) s where not s.mine))
    from horsegpt.profiles p where p.owner_id = (select auth.uid()) and horsegpt.is_member() and p.kind::text <> 'rider' order by p.name limit 100;
$$;

-- Who may call them
revoke all on function horsegpt._msg_expected(uuid, uuid), horsegpt._msg_pair(uuid, uuid), horsegpt.msg_open_page(uuid), horsegpt.msg_open_follower(uuid, uuid), horsegpt._msg_page_answers(uuid, uuid, uuid, text), horsegpt.page_reply_setup_get(uuid), horsegpt.page_reply_setup_save(uuid, text, boolean, text), horsegpt.page_reply_list(uuid), horsegpt.page_reply_save(uuid, uuid, text, text, text), horsegpt.page_reply_remove(uuid), horsegpt.page_update_send(uuid, text), horsegpt.page_update_remove(uuid), horsegpt.page_updates(uuid, timestamptz), horsegpt.page_updates_seen(), horsegpt.msg_my_pages() from public, anon, authenticated;
grant execute on function horsegpt.msg_open_page(uuid), horsegpt.msg_open_follower(uuid, uuid), horsegpt.page_reply_setup_get(uuid), horsegpt.page_reply_setup_save(uuid, text, boolean, text), horsegpt.page_reply_list(uuid), horsegpt.page_reply_save(uuid, uuid, text, text, text), horsegpt.page_reply_remove(uuid), horsegpt.page_update_send(uuid, text), horsegpt.page_update_remove(uuid), horsegpt.page_updates(uuid, timestamptz), horsegpt.page_updates_seen(), horsegpt.msg_my_pages() to authenticated;
