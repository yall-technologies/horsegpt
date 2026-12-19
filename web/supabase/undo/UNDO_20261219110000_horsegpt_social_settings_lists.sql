-- Undo 20261219110000 (Corral S1, S2, S12). Removes only what that file added; no member data lives in these rows.
begin;
delete from horsegpt.setup_lists where name in ('social_page_kinds', 'social_group_kinds', 'social_join_rules', 'social_meet_looking_for',
  'social_reactions', 'social_page_roles', 'social_post_types', 'social_tag_kinds');
drop function if exists horsegpt.admin_set_social_audience_default(text, text, text);
drop function if exists horsegpt.social_audience_default(text);
drop table if exists horsegpt.social_audience_defaults;
delete from horsegpt.feature_flags where key in ('social_app', 'social_public_door', 'social_link_reader', 'social_auto_join',
  'social_day_one_follows', 'social_follower_export', 'social_meet', 'social_live', 'social_console', 'social_review_posts',
  'social_fundraisers', 'social_rehoming');
delete from horsegpt.system_settings where key like 'social\_%';
commit;
