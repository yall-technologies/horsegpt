-- Undo 20261219111800 (Corral W34). Removes hashtags, hubs and their follows; puts back the 20261219111600 feed scopes.
begin;
CREATE OR REPLACE FUNCTION horsegpt.social_scope_ok(p_scope text, p_post uuid, p_author uuid, p_ref uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p_scope
    when 'friends' then horsegpt.are_friends(p_author, (select auth.uid()))
    when 'favorites' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                                  where l.owner = (select auth.uid()) and l.kind = 'favorites' and m.member = p_author)
    when 'list' then exists (select 1 from horsegpt.member_lists l join horsegpt.list_members m on m.list_id = l.id
                             where l.id = p_ref and l.owner = (select auth.uid()) and m.member = p_author)
    else false end;
$function$;
drop function if exists horsegpt.tag_trending(integer, integer);
drop trigger if exists posts_hashtags on horsegpt.posts;
drop function if exists horsegpt.posts_hashtags();
drop function if exists horsegpt.hashtags_on();
drop table if exists horsegpt.hub_follows;
drop table if exists horsegpt.hubs;
drop table if exists horsegpt.tag_follows;
drop table if exists horsegpt.post_hashtags;
drop table if exists horsegpt.hashtags;
delete from horsegpt.feature_flags where key in ('social_hashtags', 'social_hubs');
delete from horsegpt.system_settings where key in ('social_hashtags_per_post', 'social_trend_days', 'social_trend_count');
commit;
