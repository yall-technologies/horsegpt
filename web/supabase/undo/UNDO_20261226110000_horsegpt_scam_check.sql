-- Undo of 20261226110000_horsegpt_scam_check.sql. Undo this branch's code first. Reports about ads and staff's own warning signs are lost; ads staff hid stay withdrawn.
drop trigger if exists zz_scam_look on horsegpt.listings;
drop trigger if exists zz_scam_look on horsegpt.profiles;
drop trigger if exists zz_guard_hidden_ad on horsegpt.listings;
CREATE OR REPLACE FUNCTION "horsegpt"."admin_reports"("p_status" "text" DEFAULT 'open'::"text") RETURNS TABLE("id" "uuid", "target_kind" "text", "target_id" "uuid", "target_label" "text", "target_href" "text", "target_hidden" boolean, "reason" "text", "note" "text", "reporter_name" "text", "owner_name" "text", "status" "text", "created_at" timestamp with time zone, "resolved_at" timestamp with time zone, "same_target_open" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.target_kind, r.target_id,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select left(coalesce(po.body, '[photo or share]'), 80) from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select left(pc.body, 80) from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select 'Message: ' || left(coalesce(d.body, '[attachment]'), 60) from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select 'Group: ' || g.name from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select 'Group post: ' || left(coalesce(gp.body, '[ride card]'), 60) from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select 'Group chat: ' || left(gm.body, 60) from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select 'Meet card: ' || left(coalesce(mp.about, '(no about text)'), 60) from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select 'Announcement: ' || ba.title from horsegpt.barn_announcements ba where ba.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             when 'post' then '/posts/' || r.target_id
             when 'comment' then (select '/posts/' || pc.post_id from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then '/admin/reports/' || r.id
             when 'group' then (select '/groups/' || g.slug from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select '/groups/' || g.slug from horsegpt.group_posts gp join horsegpt.groups g on g.id = gp.group_id where gp.id = r.target_id)
             when 'group_message' then '/admin/reports/' || r.id
             when 'meet_profile' then '/admin/reports/' || r.id
             when 'barn_announcement' then '/admin/reports/' || r.id
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             when 'post' then (select po.hidden_at is not null from horsegpt.posts po where po.id = r.target_id)
             when 'comment' then (select pc.hidden_at is not null from horsegpt.post_comments pc where pc.id = r.target_id)
             when 'message' then (select d.hidden_at is not null from horsegpt_lockbox.dm_messages d where d.id = r.target_id)
             when 'group' then (select g.hidden_at is not null from horsegpt.groups g where g.id = r.target_id)
             when 'group_post' then (select gp.hidden_at is not null from horsegpt.group_posts gp where gp.id = r.target_id)
             when 'group_message' then (select gm.hidden_at is not null from horsegpt_lockbox.group_messages gm where gm.id = r.target_id)
             when 'meet_profile' then (select mp.hidden_at is not null from horsegpt.meet_profiles mp where mp.user_id = r.target_id)
             when 'barn_announcement' then (select ba.hidden_at is not null from horsegpt.barn_announcements ba where ba.id = r.target_id)
             else false end,
           r.reason, r.note,
           coalesce((select ra.first_name || ' ' || ra.last_name from horsegpt.accounts ra where ra.user_id = r.reporter), 'UNKNOWN'),
           coalesce((select oa.first_name || ' ' || oa.last_name from horsegpt.accounts oa where oa.user_id = r.target_owner), 'UNKNOWN'),
           r.status, r.created_at, r.resolved_at,
           (select count(*)::int from horsegpt.reports r2
             where r2.target_kind = r.target_kind and r2.target_id = r.target_id and r2.status = 'open')
    from horsegpt.reports r
    where r.status = coalesce(p_status, r.status)
    order by (r.status = 'open' and r.reason in ('minor', 'animal_welfare')) desc, r.created_at desc limit 500;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."admin_resolve_report"("p_report" "uuid", "p_action" "text", "p_note" "text" DEFAULT NULL::"text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); r horsegpt.reports%rowtype; v_n int;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('hide', 'no_action') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from horsegpt.reports where id = p_report for update;
  if not found or r.status <> 'open' then
    raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023';
  end if;
  if p_action = 'hide' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    if r.target_kind = 'profile' then
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'animal' then
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'post' then
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'comment' then
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'message' then
      update horsegpt_lockbox.dm_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group' then
      update horsegpt.groups set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_post' then
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'group_message' then
      update horsegpt_lockbox.group_messages set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'meet_profile' then
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'barn_announcement' then
      update horsegpt.barn_announcements set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.post_comments set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.group_posts set hidden_at = now(), hidden_by = v_me where author = r.target_id and hidden_at is null;
      update horsegpt.meet_profiles set hidden_at = now(), hidden_by = v_me where user_id = r.target_id and hidden_at is null;
    end if;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  with closed as (
    update horsegpt.reports
       set status = case when p_action = 'hide' then 'hidden' else 'no_action' end, resolved_at = now(), resolved_by = v_me
     where target_kind = r.target_kind and target_id = r.target_id and status = 'open'
     returning id)
  insert into horsegpt.report_actions (report_id, action, note, acted_by)
  select c.id, p_action, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_me from closed c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."admin_report_log"("p_limit" integer DEFAULT 100) RETURNS TABLE("acted_at" timestamp with time zone, "action" "text", "note" "text", "admin_name" "text", "target_kind" "text", "target_label" "text", "reason" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see the report log' using errcode = '42501';
  end if;
  return query
    select l.acted_at, l.action, l.note,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = l.acted_by), 'UNKNOWN'),
           r.target_kind,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           r.reason
    from horsegpt.report_actions l join horsegpt.reports r on r.id = l.report_id
    order by l.acted_at desc limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;
drop function if exists horsegpt.report_ad(uuid, text, text), horsegpt.chat_warnings(uuid), horsegpt.admin_scam_sign_save(text, text, text, text), horsegpt.admin_scam_sign_set(uuid, boolean, text),
  horsegpt.scam_look_at_ad(), horsegpt.scam_look_at_page(), horsegpt.guard_hidden_ad(), horsegpt.scam_flag(text, uuid, uuid, text, text[]),
  horsegpt.copies_verified_name(text, uuid), horsegpt.scam_reasons(text), horsegpt.scam_sign_why(text);
drop index if exists horsegpt.profiles_verified_name_idx;
drop function if exists horsegpt.name_as_read(text);
delete from horsegpt.report_actions a using horsegpt.reports r where r.id = a.report_id and (r.exact_kind is not null or r.found_by_check);
delete from horsegpt.reports where exact_kind is not null or found_by_check;
alter table horsegpt.reports drop column if exists found_by_check, drop column if exists exact_kind;
drop index if exists horsegpt.listings_live_words_idx;
drop index if exists horsegpt.listings_hidden_by_idx;
alter table horsegpt.listings drop column if exists hidden_at, drop column if exists hidden_by;
delete from core.node_sources where home_table = 'scam_signs';
drop table if exists horsegpt.scam_signs;
delete from horsegpt.setting_definitions where key in ('scam_copied_ad_letters', 'scam_copied_name_letters', 'scam_chat_messages', 'reports_list_rows', 'member_reports_rows');
delete from horsegpt.system_settings where key in ('scam_copied_ad_letters', 'scam_copied_name_letters', 'scam_chat_messages', 'reports_list_rows', 'member_reports_rows');
