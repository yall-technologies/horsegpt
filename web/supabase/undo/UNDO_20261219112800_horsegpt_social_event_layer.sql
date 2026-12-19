-- Undo 20261219112800 (Corral W44). Removes the event layer and puts back the W34 feed scopes.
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
    when 'hashtag' then horsegpt.hashtags_on() and exists (select 1 from horsegpt.post_hashtags h where h.post_id = p_post and h.hashtag_id = p_ref)
    when 'tags' then horsegpt.hashtags_on() and (exists (select 1 from horsegpt.post_hashtags h join horsegpt.tag_follows f on f.hashtag_id = h.hashtag_id
                             where h.post_id = p_post and f.owner = (select auth.uid()))
                     or (coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                         and exists (select 1 from horsegpt.hub_follows hf join horsegpt.hubs u on u.id = hf.hub_id and u.active
                                     join horsegpt.hashtags t on t.tag = any (u.tags) join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                     where hf.owner = (select auth.uid()) and h.post_id = p_post)))
    when 'hub' then coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'social_hubs'), true)
                    and exists (select 1 from horsegpt.hubs u join horsegpt.hashtags t on t.tag = any (u.tags)
                                join horsegpt.post_hashtags h on h.hashtag_id = t.id
                                where u.id = p_ref and u.active and h.post_id = p_post)
    else false end;
$function$;
drop table if exists horsegpt.event_invites;
drop function if exists horsegpt.event_invite_rule();
drop function if exists horsegpt.event_attendees(uuid, integer);
drop function if exists horsegpt.event_rsvp_summary(uuid);
drop function if exists horsegpt.social_rsvp(uuid, text);
commit;
