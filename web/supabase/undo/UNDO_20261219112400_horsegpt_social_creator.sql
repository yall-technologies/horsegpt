-- Undo 20261219112400 (Corral W40). Removes Fan Club, hype, partnership labels, Marketplace links, gifts
-- and puts back the W32 share rule and the W33 For you hook bodies.
begin;
CREATE OR REPLACE FUNCTION horsegpt.post_share_ok(p_post uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.posts p where p.id = p_post
    and horsegpt.post_share_row_ok(p.author, p.friends_only, p.share_list));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.social_rank_extra(p_post uuid, p_author uuid) returns numeric
  language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.social_setting_int('social_rank_topic'), 0) * horsegpt.topic_on(p_post, 'more')::int::numeric;
$$;
drop function if exists horsegpt.my_fan_counts();
drop function if exists horsegpt.my_hypes_left();
drop function if exists horsegpt.post_creator_bits(uuid[]);
drop trigger if exists creator_gift_rule on horsegpt.creator_gifts;
drop function if exists horsegpt.creator_gift_rule();
drop function if exists horsegpt.gifts_open(uuid);
drop table if exists horsegpt.creator_gifts;
drop table if exists horsegpt.creator_settings;
drop table if exists horsegpt.post_affiliate_links;
drop table if exists horsegpt.partnership_labels;
drop function if exists horsegpt.post_extra_rule();
drop table if exists horsegpt.hype_events;
drop function if exists horsegpt.hype_rule();
drop trigger if exists posts_fans_rule on horsegpt.posts;
drop function if exists horsegpt.posts_fans_rule();
drop policy if exists posts_fans_gate on horsegpt.posts;
drop function if exists horsegpt.post_fans_row_ok(uuid, boolean);
drop table if exists horsegpt.fan_members;
drop function if exists horsegpt.fan_members_rule();
drop function if exists horsegpt.is_fan(uuid);
drop table if exists horsegpt.fan_club_tiers;
alter table horsegpt.posts drop column if exists fans_only;
delete from horsegpt.feature_flags where key in ('social_fan_club', 'social_gifts', 'social_hype', 'social_partnerships', 'social_affiliate_links');
delete from horsegpt.system_settings where key in ('social_hype_free_per_week', 'social_rank_hype');
commit;
