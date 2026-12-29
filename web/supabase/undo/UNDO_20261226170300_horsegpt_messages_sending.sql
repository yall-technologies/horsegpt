-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
create or replace trigger barn_messages_keep before delete on horsegpt.barn_messages for each row execute function horsegpt.keep_removed_message('barn');
drop function if exists horsegpt.keep_removed_barn_message();
-- The functions as they were before.
CREATE OR REPLACE FUNCTION horsegpt.keep_group_messages()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_team uuid[] := horsegpt._kept_for('group', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, place, minors, by_sender, created_at)
  select d.id, d.group_id, d.sender_link, d.body, 'group', v_team || horsegpt._kept_for(null, null, array[d.sender_link]), coalesce((select auth.uid()) = l.user_id, false), d.created_at
    from horsegpt_lockbox.group_messages d join horsegpt_lockbox.links l on l.link_id = d.sender_link
   where d.group_id = old.id and (v_team || horsegpt._kept_for(null, null, array[d.sender_link]) <> '{}' or d.hidden_at is not null
     or exists (select 1 from horsegpt.reports r where r.target_id = d.id and r.target_kind = 'group_message' and r.status = 'open'))
  on conflict do nothing;
  return old;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.keep_barn_messages()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_team uuid[] := horsegpt._kept_for('barn', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, to_user, place, minors, by_sender, created_at)
  select q.id, old.id, q.link_id, q.body, q.to_user_id, 'barn', q.minors, coalesce((select auth.uid()) = q.sender_id, false), q.created_at from (
    select b.*, l.link_id, case when b.to_user_id is null then v_team else '{}' end
             || horsegpt._kept_for(null, null, array[l.link_id, (select t.link_id from horsegpt_lockbox.links t where t.user_id = b.to_user_id)]) as minors
      from horsegpt.barn_messages b join horsegpt_lockbox.links l on l.user_id = b.sender_id where b.barn_id = old.id) q
   where q.minors <> '{}'
  on conflict do nothing;
  return old;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.barn_message_send(p_barn uuid, p_body text, p_to uuid DEFAULT NULL::uuid, p_animal uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt._barn_access(v_me, p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on this barn' using errcode = '42501';
  end if;
  if p_to is null then
    if not horsegpt._barn_access(v_me, p_barn, 'team') then
      raise exception 'HG_NOT_ALLOWED: the group chat is for the barn team; send a direct message instead' using errcode = '42501';
    end if;
    if horsegpt.pair_chat_rule(array(
         select x.u from (select p.owner_id as u from horsegpt.profiles p where p.id = p_barn
                          union select m.user_id from horsegpt.barn_members m where m.barn_id = p_barn) x
          where horsegpt._barn_access(x.u, p_barn, 'team'))) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  else
    if p_to = v_me or not horsegpt._barn_access(p_to, p_barn, 'any') then
      raise exception 'HG_NOT_ON_TEAM: that person is not on this barn' using errcode = '22023';
    end if;
    if exists (select 1 from horsegpt.blocks b where (b.blocker = p_to and b.blocked = v_me) or (b.blocker = v_me and b.blocked = p_to)) then
      raise exception 'HG_BLOCKED: you cannot message this person' using errcode = '42501';
    end if;
    if horsegpt.youth_message_rule(v_me, p_to) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  end if;
  if p_animal is not null and not horsegpt._horse_can(v_me, p_animal, null, false) then
    raise exception 'HG_NOT_ALLOWED: pick a horse you look after' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.barn_messages m where m.sender_id = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('barn_messages_per_day', 500) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('barn_messages_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, animal_id, body)
  values (p_barn, v_me, p_to, p_animal, left(btrim(p_body), 4000)) returning id into v_id;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_send(p_thread uuid, p_body text, p_attachments jsonb DEFAULT '[]'::jsonb, p_card jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('private_messages_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('private_messages_per_day', 100) using errcode = '54000';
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
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_send(p_group uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active')) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_chat_messages_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % group messages a day; try again tomorrow', horsegpt.setting_int('group_chat_messages_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_delete_message(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from horsegpt_lockbox.dm_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_delete(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from horsegpt_lockbox.group_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$function$;
-- Functions
-- The watch on timed jobs as it was (20261226155500): a paper waiting for an AI isn't late until its next look is due.
create or replace function horsegpt.job_work_left()
returns table (job_name text, label text, every_minutes integer, waiting_since timestamptz, drops_after interval, mark uuid)
language sql stable security definer set search_path = '' as $$
  select 'care-reminders', 'Care reminders', 5,
    (select min(n.due_at) from horsegpt.care_notifications n where n.status = 'pending' and n.due_at <= now()), null::interval, null::uuid
  union all select 'booking-reminders', 'Booking reminders', 60,
    (select min(greatest(b.starts_at - interval '24 hours', b.updated_at)) from horsegpt.offer_bookings b
      where b.status = 'confirmed' and b.reminded_at is null and b.starts_at between now() and now() + interval '24 hours'), interval '24 hours', null
  union all select 'daily-reminders', 'Invite and profile reminders', 1440,
    least((select min(greatest(i.expires_at - interval '3 days', i.created_at)) from horsegpt.invite_links i
            where i.used_at is null and i.revoked_at is null and i.expiry_reminded_at is null and i.created_by is not null
              and i.expires_at between now() and now() + interval '3 days'),
          (select min(a.remind_at) from horsegpt.add_later a where a.done_at is null and a.remind_at <= now() and a.reminded_at is null)), interval '3 days', null
  union all select 'sales-closing', 'Closing ended auctions and ads', 1,
    least((select min(l.ends_at) from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
            where l.status = 'open' and a.status = 'live' and l.ends_at <= now()),
          (select min(s.expires_at) from horsegpt.listings s where s.status = 'active' and s.expires_at <= now())), null, null
  union all select 'results-publishing', 'Publishing results on time', 10,
    (select min(u.publish_at) from horsegpt.result_uploads u where u.status = 'confirmed' and u.publish_at <= now()), null, null
  union all select 'chat-clean-up', 'Clearing old chat data', 60,
    least((select min(c.updated_at) + interval '1 day' from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day'),
          (select min(q.asked_at) + interval '2 days' from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days'),
          (select min(a.expires_at) + interval '1 day' from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day')), null, null
  union all select 'limit-clean-up', 'Clearing old limit counts', 60,
    (select min(h.hit_at) + interval '1 day' from horsegpt_lockbox.rate_hits h where h.hit_at < now() - interval '1 day'), null, null
  union all select 'search-index', 'Updating the search index', 10,
    case when k.kept then w.waiting_since when exists (select 1 from horsegpt.wiki_dirty) then now() end, null,
    case when k.kept then w.mark else (select d.row_uuid from horsegpt.wiki_dirty d limit 1) end
    from (select 1) one left join horsegpt.job_watch w on w.job_name = 'search-index'
    cross join lateral (select exists (select 1 from horsegpt.wiki_dirty d where d.row_uuid = w.mark) as kept) k
  union all select 'closed-accounts', 'Removing closed accounts', 1440,
    (select min(a.reactivate_until) from horsegpt.accounts a where a.status = 'closed' and a.reactivate_until <= now()), null, null
    where coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false)
  union all select 'paper-reading', 'Reading uploaded papers', 5,
    case when horsegpt.setting_int('upload_reader_batch') > 0 and not horsegpt.flag_on('stop_ai') then
      (select min(case when j.error = 'Waiting for an AI' then j.run_after else j.created_at end) from horsegpt.extraction_jobs j
        where (j.status = 'queued' and (j.error is distinct from 'Waiting for an AI' or j.run_after <= now())) or (j.status = 'running' and j.started_at < now() - interval '15 minutes')) end, null, null
  union all select 'emails', 'Reminder and notice emails', 5,
    case when horsegpt.member_emails_on() then
      -- A job that runs but has no key for the email service has never begun: that counts as waiting since it first ran.
      least((select e.asked_at from horsegpt_lockbox.email_start e where e.started_at is null),
            (select min(b.due_at) from horsegpt.svc_reminder_emails(1000) b),
            (select min(n.created_at + make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))
               from horsegpt.notifications n join auth.users u on u.id = n.user_id and u.email is not null
               join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
              where n.email_state = 'pending' and n.read_at is null and n.created_at > horsegpt.email_cutoff()
                and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))) end,
    now() - horsegpt.email_cutoff(), null
  union all select 'rule-pages', 'Looking at rule-book pages', 60,
    (select min(p.next_check) from horsegpt.rulebook_watch_pages p join horsegpt.ingest_scrapers s on s.slug = 'rulebook_watch' and s.enabled
      where p.active and p.next_check <= now()), null, null
  union all select 'phone-alerts', 'Alerts on phones', 1,
    case when horsegpt.phone_alerts_on() then (select min(q.next_at) from horsegpt_lockbox.push_queue q where q.next_at <= now()) end, null, null
$$;
delete from horsegpt.job_watch where job_name = 'send-later';
drop function if exists horsegpt.msg_later_state();
drop function if exists horsegpt.msg_later_round(int);
drop function if exists horsegpt.msg_later_run(int);
drop function if exists horsegpt.msg_later_cancel(uuid);
drop function if exists horsegpt.msg_later_list(uuid);
drop function if exists horsegpt.msg_later_add(uuid, text, text, timestamptz, text, uuid);
drop function if exists horsegpt.msg_prefs_save(boolean, boolean, text);
drop function if exists horsegpt.msg_set(uuid, text, text);
drop function if exists horsegpt.msg_close_poll(uuid);
drop function if exists horsegpt.msg_vote(uuid, int, boolean);
drop function if exists horsegpt.msg_mark(uuid, text, boolean);
drop function if exists horsegpt.msg_delete(uuid);
drop function if exists horsegpt._kept_extras(uuid);
drop function if exists horsegpt._kept_left(uuid, timestamptz);
drop function if exists horsegpt.msg_edit(uuid, text);
drop function if exists horsegpt.msg_react(uuid, text);
drop function if exists horsegpt.msg_send(uuid, text, jsonb);
drop function if exists horsegpt._msg_put(uuid, uuid, text, jsonb, boolean);
drop function if exists horsegpt._msg_tell(uuid, uuid, text, uuid[], boolean);
drop function if exists horsegpt._msg_card(jsonb);
drop function if exists horsegpt._msg_files(uuid, uuid, jsonb);
drop function if exists horsegpt._msg_words(jsonb, jsonb);
