-- Undo 20261219111500 (Corral W31). Removes comment replies, pins, photos, edits, reactions, word filters and
-- posts.comments_off; puts back the earlier comment list body.
begin;
CREATE OR REPLACE FUNCTION horsegpt.social_comments(p_post uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamp with time zone, mine boolean, hidden boolean, hidden_reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.post_id, c.author, coalesce(horsegpt.display_name(c.author), 'Member'), horsegpt.member_no_of(c.author),
         c.body, c.created_at, c.author = (select auth.uid()), c.hidden_at is not null,
         case when c.hidden_at is not null then horsegpt.social_hidden_reason('comment', c.id, c.author) end
  from horsegpt.post_comments c
  where c.post_id = p_post and horsegpt.is_member() and horsegpt.can_see_post(p_post)
    and (c.author = (select auth.uid())
         or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author))
         or horsegpt.is_admin())
  order by c.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$function$;
drop function if exists horsegpt.comment_extras(uuid);
drop trigger if exists post_comments_plus_rules on horsegpt.post_comments;
drop function if exists horsegpt.post_comments_plus_rules();
drop policy if exists post_comments_update on horsegpt.post_comments;
drop policy if exists post_comments_filtered on horsegpt.post_comments;
drop table if exists horsegpt.comment_filters;
drop table if exists horsegpt.comment_reactions;
revoke update (body, pinned_at) on horsegpt.post_comments from authenticated;
drop index if exists horsegpt.post_comments_parent;
alter table horsegpt.post_comments drop column if exists filtered_at, drop column if exists edited_at,
  drop column if exists media_ref, drop column if exists pinned_at, drop column if exists parent_id;
alter table horsegpt.posts drop column if exists comments_off;
delete from horsegpt.system_settings where key = 'social_comment_edit_minutes';
commit;
