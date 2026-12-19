-- Undo 20261219112100 (Corral W37). Removes groups plus; puts back the earlier group post list.
begin;
CREATE OR REPLACE FUNCTION horsegpt.group_post_list(p_group uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, author uuid, author_name text, body text, share_kind text, share_snapshot jsonb, created_at timestamp with time zone, mine boolean, can_delete boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id, p.author, horsegpt.safe_name(p.author), p.body, p.share_kind, p.share_snapshot, p.created_at,
         p.author = (select auth.uid()), p.author = (select auth.uid()) or horsegpt.group_admin(p.group_id)
  from horsegpt.group_posts p
  where p.group_id = p_group and (horsegpt.in_group(p_group) or horsegpt.is_admin())
    and p.hidden_at is null and horsegpt.account_active(p.author) and not horsegpt.blocked_either(p.author)
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$function$;
drop function if exists horsegpt.group_post_list_plus(uuid, uuid, timestamptz, integer);
drop trigger if exists group_answers_auto_approve on horsegpt.group_answers;
drop function if exists horsegpt.group_answers_auto_approve();
drop trigger if exists group_posts_hold_words on horsegpt.group_posts;
drop function if exists horsegpt.group_posts_hold_words();
drop function if exists horsegpt.group_post_add_plus(uuid, text, boolean, uuid);
drop function if exists horsegpt.group_settings_plus(uuid, uuid, boolean);
drop table if exists horsegpt.group_auto_rules;
drop table if exists horsegpt.group_badges;
drop table if exists horsegpt.group_rules;
drop table if exists horsegpt.group_answers;
drop function if exists horsegpt.group_of_question(uuid);
drop table if exists horsegpt.group_questions;
alter table horsegpt.group_posts drop column if exists channel_id, drop column if exists anonymous;
drop table if exists horsegpt.group_channels;
alter table horsegpt.groups drop column if exists allow_anonymous, drop column if exists parent_id;
delete from horsegpt.feature_flags where key in ('social_group_anonymous', 'social_group_ai');
commit;
