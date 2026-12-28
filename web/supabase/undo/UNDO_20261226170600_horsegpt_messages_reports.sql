-- Undo: take these Messages functions away. Put the older code back first. Saved reports stay.
drop trigger if exists reports_hide_barn_message on horsegpt.reports;
drop function if exists horsegpt.hide_reported_barn_message();
drop function if exists horsegpt.page_update_report(uuid, text, text);
-- The functions as they were before.
CREATE OR REPLACE FUNCTION horsegpt.admin_second_look_decide(p_id uuid, p_action text, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h horsegpt.hidden_items%rowtype; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide this' using errcode = '42501'; end if;
  if p_action not in ('restore', 'keep') then raise exception 'Unknown action' using errcode = '22023'; end if;
  update horsegpt.hidden_items set status = case p_action when 'restore' then 'restored' else 'kept' end, decided_at = now(), decided_by = (select auth.uid()), decision_note = v_note
   where id = p_id and status = 'asked' returning * into h;
  if not found then raise exception 'HG_NOT_OPEN: this is already decided' using errcode = '22023'; end if;
  if p_action = 'restore' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    case h.target_kind
      when 'profile' then update horsegpt.profiles set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'animal' then update horsegpt.animals set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'post' then update horsegpt.posts set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'comment' then update horsegpt.post_comments set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'group_post' then update horsegpt.group_posts set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'meet_profile' then update horsegpt.meet_profiles set hidden_at = null, hidden_by = null where user_id = h.target_id;
      when 'group' then update horsegpt.groups set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'barn_announcement' then update horsegpt.barn_announcements set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'message' then update horsegpt_lockbox.dm_messages set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'group_message' then update horsegpt_lockbox.group_messages set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'listing' then update horsegpt.listings set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'member' then
        update horsegpt.profiles set hidden_at = null, hidden_by = null where owner_id = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.animals set hidden_at = null, hidden_by = null where owner_id = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.posts set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.post_comments set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.group_posts set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.meet_profiles set hidden_at = null, hidden_by = null where user_id = h.target_id and hidden_at = h.hidden_at;
      else raise exception 'Unknown kind of hidden item' using errcode = '22023';
    end case;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values ((select auth.uid()), 'second_look.' || p_action, 'hidden_item', h.id::text, jsonb_build_object('action', p_action, 'report', h.report_id), v_note);
  perform horsegpt.notify(h.owner, 'safety', 'second_look_done',
    case p_action when 'restore' then 'We put your ' || horsegpt.reported_words(h.target_kind) || ' back' else 'Your ' || horsegpt.reported_words(h.target_kind) || case h.target_kind when 'member' then ' stay hidden' else ' stays hidden' end end,
    case when p_action = 'restore' and h.target_kind = 'listing' then 'You were right to ask. Your ad is off the market until you put it up again.' when p_action = 'restore' then 'You were right to ask. Members can see it again.' else 'A person looked at it again and kept the decision.' end, '/safety#hidden', null, 'hidden_item', h.id);
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: % reports a day; try again tomorrow', horsegpt.setting_int('reports_per_day', 10) using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  if p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_id and p.visibility <> 'private';
  elsif p_kind = 'animal' then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_id and a.visibility = 'members';
  elsif p_kind = 'member' then
    select a.user_id into v_owner from horsegpt.accounts a where a.user_id = p_id;
  elsif p_kind = 'post' then
    select p.author into v_owner from horsegpt.posts p
    where p.id = p_id and horsegpt.post_open(p);
  elsif p_kind = 'comment' then
    select c.author into v_owner from horsegpt.post_comments c where c.id = p_id and horsegpt.can_see_post(c.post_id);
  elsif p_kind = 'message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.dm_messages d
    where d.id = p_id and exists (select 1 from horsegpt_lockbox.dm_members m
                                  where m.thread_id = d.thread_id and m.link_id = horsegpt_lockbox.my_link());
  elsif p_kind = 'group' then
    select g.owner_id into v_owner from horsegpt.groups g where g.id = p_id and horsegpt.group_visible(g.id);
  elsif p_kind = 'group_post' then
    select p.author into v_owner from horsegpt.group_posts p where p.id = p_id and horsegpt.in_group(p.group_id);
  elsif p_kind = 'group_message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.group_messages d
    where d.id = p_id and horsegpt.in_group(d.group_id);
  elsif p_kind = 'meet_profile' then
    select mp.user_id into v_owner from horsegpt.meet_profiles mp where mp.user_id = p_id and horsegpt.meet_visible(mp.user_id);
  elsif p_kind = 'barn_announcement' then
    select b.sender_id into v_owner from horsegpt.barn_announcements b
    where b.id = p_id and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id);
  else
    raise exception 'HG_BAD_KIND: unknown thing to report' using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report yourself' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, note)
  values (v_me, p_kind, p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing
  returning id into v_report;
  -- urgent reasons alert every admin at once (pick for SOC-19)
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report',
        case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/reports', null, 'report', v_report);
    end loop;
  end if;
  return 'ok';
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.admin_reported_group_item(p_report uuid)
 RETURNS TABLE(kind text, author uuid, author_name text, body text, created_at timestamp with time zone, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported items' using errcode = '42501'; end if;
  return query
    select r.target_kind, coalesce(horsegpt.user_of_link(coalesce(gm.sender_link, k.sender_link)), mp.user_id, ba.sender_id),
           horsegpt.display_name(coalesce(horsegpt.user_of_link(coalesce(gm.sender_link, k.sender_link)), mp.user_id, ba.sender_id)),
           coalesce(gm.body, horsegpt._kept_words(k.body), mp.about, ba.title || chr(10) || ba.body),
           coalesce(gm.created_at, k.created_at, mp.updated_at, ba.created_at),
           coalesce(gm.hidden_at, k.removed_at, mp.hidden_at, ba.hidden_at) is not null
    from horsegpt.reports r
    left join horsegpt_lockbox.group_messages gm on r.target_kind = 'group_message' and gm.id = r.target_id
    left join horsegpt_lockbox.msg_removed k on r.target_kind = 'group_message' and k.message_id = r.target_id
    left join horsegpt.meet_profiles mp on r.target_kind = 'meet_profile' and mp.user_id = r.target_id
    left join horsegpt.barn_announcements ba on r.target_kind = 'barn_announcement' and ba.id = r.target_id
    where r.id = p_report and r.target_kind in ('group_message', 'meet_profile', 'barn_announcement');
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.admin_reported_message(p_report uuid)
 RETURNS TABLE(message_id uuid, sender uuid, sender_name text, body text, attachments jsonb, created_at timestamp with time zone, hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read reported messages' using errcode = '42501'; end if;
  return query
    select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.display_name(horsegpt.user_of_link(d.sender_link)),
           d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt.reports r join horsegpt_lockbox.dm_messages d on d.id = r.target_id
    where r.id = p_report and r.target_kind = 'message'
    union all
    select k.message_id, horsegpt.user_of_link(k.sender_link), horsegpt.display_name(horsegpt.user_of_link(k.sender_link)),
           horsegpt._kept_words(k.body), k.attachments, k.created_at, true
    from horsegpt.reports r join horsegpt_lockbox.msg_removed k on k.message_id = r.target_id
    where r.id = p_report and r.target_kind = 'message';
end $function$;
drop function if exists horsegpt._msg_told(uuid, text);
