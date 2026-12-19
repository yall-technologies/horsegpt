-- Corral (social) change file S1 + S2 + S12 (Corral spec v2, Section 6.2 and 9; Phase 3 Track A, Dec 19).
-- Additive only. Nothing in mail, fleet_ops or yalls_id. Undo: undo/UNDO_20261219110030_horsegpt_social_settings_lists.sql
--   S1  Corral's business limits as settings rows (each row carries its own range; the settings trigger refuses a
--       value outside it; admin_set_setting logs every change to audit_log) and Corral's on/off switches.
--   S2  Starting audiences for new social items (person page, page, post, group, follower list, group list), all
--       Public, edited on Admin > Visibility. Own table because posts and lists also take "followers", which the
--       horse/page visibility_defaults table does not.
--   S12 Corral's word lists (page kinds, group kinds, join rules, looking-for, reactions, page roles, post types,
--       tag kinds) as setup_lists rows, so admins edit them and code reads them.

-- S1. Settings (limits that were hard-coded in lib/social-core.ts, lib/groups-core.ts and the community forms).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_post_max_chars', '3000'::jsonb, false, false, 'Longest post a member can write (the database refuses more than 5,000).', 'integer', 1, 5000, 'Longest post', 'Social', 'letters'),
  ('social_post_max_files', '6'::jsonb, false, false, 'Most photos or videos on one post (the database refuses more than 10).', 'integer', 1, 10, 'Files per post', 'Social', 'files'),
  ('social_comment_max_chars', '1000'::jsonb, false, false, 'Longest comment.', 'integer', 1, 5000, 'Longest comment', 'Social', 'letters'),
  ('social_note_max_chars', '4000'::jsonb, false, false, 'Longest private note about a person.', 'integer', 1, 10000, 'Longest note', 'Social', 'letters'),
  ('social_group_name_max', '80'::jsonb, false, false, 'Longest group name.', 'integer', 2, 80, 'Longest group name', 'Social', 'letters'),
  ('social_group_about_max', '2000'::jsonb, false, false, 'Longest group description.', 'integer', 1, 2000, 'Longest group about', 'Social', 'letters'),
  ('social_group_post_max', '3000'::jsonb, false, false, 'Longest group post.', 'integer', 1, 3000, 'Longest group post', 'Social', 'letters'),
  ('social_announce_title_max', '120'::jsonb, false, false, 'Longest barn announcement title.', 'integer', 1, 120, 'Longest announcement title', 'Social', 'letters'),
  ('social_announce_body_max', '4000'::jsonb, false, false, 'Longest barn announcement.', 'integer', 1, 4000, 'Longest announcement', 'Social', 'letters'),
  ('social_meet_about_max', '500'::jsonb, false, false, 'Longest Meet profile text.', 'integer', 1, 2000, 'Longest Meet about', 'Social', 'letters'),
  ('social_meet_min_age', '18'::jsonb, false, false, 'Youngest age that can open Meet (never under 18: the floor is also in code).', 'integer', 18, 99, 'Meet age', 'Social', 'years'),
  ('social_feed_page_size', '20'::jsonb, false, false, 'Posts loaded at a time in the feed.', 'integer', 5, 100, 'Feed page size', 'Social', 'posts'),
  ('social_comments_page_size', '20'::jsonb, false, false, 'Comments shown at first and added by Show more.', 'integer', 5, 500, 'Comments per page', 'Social', 'comments'),
  ('social_comments_max', '200'::jsonb, false, false, 'Most comments shown on one post page.', 'integer', 5, 500, 'Most comments shown', 'Social', 'comments'),
  ('social_follower_list_max', '500'::jsonb, false, false, 'Most followers listed on a page (was a fixed 500 in the database).', 'integer', 50, 100000, 'Follower list length', 'Social', 'people'),
  ('social_daily_post_limit', '0'::jsonb, false, false, 'Most posts a member can make in a day; 0 means no limit.', 'integer', 0, 1000, 'Posts per day', 'Social', 'posts'),
  ('social_daily_report_limit', '0'::jsonb, false, false, 'Most reports a member can send in a day; 0 means no limit (was a fixed 10).', 'integer', 0, 1000, 'Reports per day', 'Social', 'reports'),
  ('social_day_one_people', '200'::jsonb, false, false, 'People a new member follows on day one (Kinnon, walkthrough 174).', 'integer', 0, 1000, 'Day-one people', 'Social', 'people'),
  ('social_day_one_businesses', '200'::jsonb, false, false, 'Businesses a new member follows on day one.', 'integer', 0, 1000, 'Day-one businesses', 'Social', 'pages'),
  ('social_share_contact_default', 'true'::jsonb, false, false, 'Following a page shares my phone and email with it unless I switch it off (Decision C1; attorney item 1).', 'boolean', null, null, 'Share contact when following', 'Social', null),
  ('social_text_opt_in_default', 'false'::jsonb, false, false, 'Texting a follower needs its own opt-in (his rule); this is the starting value of that switch.', 'boolean', null, null, 'Text opt-in starts on', 'Social', null),
  ('social_rank_followed', '40'::jsonb, false, false, 'Feed weight: posts from people and pages I follow.', 'integer', 0, 100, 'Weight: followed', 'Social feed ranking', 'points'),
  ('social_rank_interaction', '25'::jsonb, false, false, 'Feed weight: people I comment on and react to.', 'integer', 0, 100, 'Weight: interaction', 'Social feed ranking', 'points'),
  ('social_rank_recency', '20'::jsonb, false, false, 'Feed weight: newer posts.', 'integer', 0, 100, 'Weight: recency', 'Social feed ranking', 'points'),
  ('social_rank_media', '5'::jsonb, false, false, 'Feed weight: posts with photos or video.', 'integer', 0, 100, 'Weight: media', 'Social feed ranking', 'points'),
  ('social_rank_new_poster', '5'::jsonb, false, false, 'Feed weight: a member''s first posts.', 'integer', 0, 100, 'Weight: new poster', 'Social feed ranking', 'points'),
  ('social_rank_nearby', '5'::jsonb, false, false, 'Feed weight: posts from my area.', 'integer', 0, 100, 'Weight: nearby', 'Social feed ranking', 'points'),
  ('social_rank_window_hours', '72'::jsonb, false, false, 'How far back the ranked feed looks.', 'integer', 1, 720, 'Ranking window', 'Social feed ranking', 'hours'),
  ('social_new_poster_boost_posts', '3'::jsonb, false, false, 'How many first posts get the new poster weight.', 'integer', 0, 50, 'New poster posts', 'Social feed ranking', 'posts'),
  ('social_seven_friends_days', '7'::jsonb, false, false, 'Days a new member has to reach their first two-way connections (telemetry target window).', 'integer', 1, 60, 'First connections window', 'Social', 'days'),
  ('social_community_platform_cut_pct', '40'::jsonb, false, false, 'Platform share of paid community sales (catalog 359).', 'integer', 0, 100, 'Community platform share', 'Social', 'percent'),
  ('social_live_reconnect_seconds', '60'::jsonb, false, false, 'How long a live stream says Reconnecting before it ends and saves.', 'integer', 5, 600, 'Live reconnect wait', 'Social', 'seconds'),
  ('social_cold_after_days', '365'::jsonb, false, false, 'Posts older than this move to cold storage reads.', 'integer', 30, 3650, 'Cold after', 'Social', 'days'),
  ('social_feed_p95_ms', '800'::jsonb, false, false, 'Alert when the feed''s first page is slower than this for 95% of loads.', 'integer', 100, 10000, 'Feed speed alert', 'Social', 'ms'),
  ('social_donation_min_cents', '100'::jsonb, false, false, 'Smallest fundraiser gift.', 'integer', 50, 100000, 'Smallest gift', 'Social', 'cents'),
  ('social_donation_max_cents', '1000000'::jsonb, false, false, 'Largest fundraiser gift.', 'integer', 100, 100000000, 'Largest gift', 'Social', 'cents'),
  ('social_post_upload_mb', '25'::jsonb, false, false, 'Largest file attached to a post.', 'integer', 1, 500, 'Largest post file', 'Social', 'MB'),
  ('social_photo_mb', '5'::jsonb, false, false, 'Largest photo on a fundraiser or rehoming listing.', 'integer', 1, 50, 'Largest listing photo', 'Social', 'MB');

-- S1. Switches. Every one starts on (what "off" shows is in core/policy/switches.ts and on the admin screen).
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_app', true, false, 'Corral (social) on. Off: hidden from menus and the store; links say Corral is off right now.'),
  ('social_public_door', true, false, 'Signed-out visitors see Public pages and posts. Off: they see Members only for now.'),
  ('social_link_reader', true, false, 'Links in posts show a preview card. Off: plain links.'),
  ('social_auto_join', true, false, 'Adding a horse joins its programs and stations. Off: no new joins; existing circles stay.'),
  ('social_day_one_follows', true, false, 'New members start following day-one people and pages. Off: they start with none.'),
  ('social_follower_export', true, false, 'Page owners can export opted-in followers. Off: they see the list but cannot export.'),
  ('social_meet', true, false, 'Meet (18+) open. Off: Meet closed for everyone.'),
  ('social_live', true, false, 'Go live shown. Off: Go live hidden; podcasts still play.'),
  ('social_console', true, false, 'Content console shown. Off: hidden; scheduled items still post.'),
  ('social_review_posts', true, false, 'Reviews can be shared as posts. Off: reviews stay reviews.'),
  ('social_fundraisers', true, true, 'Fundraisers take gifts. Off: fundraisers read only.'),
  ('social_rehoming', true, false, 'Rescue and rehoming listings open. Off: listings read only.');

-- S2. Starting audiences for new social items. Admin > Visibility edits them (logged). All start Public.
create table horsegpt.social_audience_defaults (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 2 and 80),
  default_audience text not null check (default_audience in ('public', 'members', 'followers', 'team', 'owner')),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table horsegpt.social_audience_defaults owner to postgres;
alter table horsegpt.social_audience_defaults enable row level security;
alter table horsegpt.social_audience_defaults force row level security;
revoke all on horsegpt.social_audience_defaults from public, anon, authenticated;
grant select on horsegpt.social_audience_defaults to authenticated;
grant all on horsegpt.social_audience_defaults to service_role;
create policy social_audience_defaults_read on horsegpt.social_audience_defaults for select to authenticated using (true);
insert into horsegpt.social_audience_defaults (key, label, default_audience) values
  ('person_page', 'A member''s own page', 'public'),
  ('page', 'A farm, business, rider or event page', 'public'),
  ('post', 'A new post', 'public'),
  ('group', 'A new group', 'public'),
  ('follower_list', 'Who follows me', 'public'),
  ('group_list', 'Groups I am in', 'public');

create function horsegpt.social_audience_default(p_key text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select d.default_audience from horsegpt.social_audience_defaults d where d.key = p_key), 'public');
$$;
alter function horsegpt.social_audience_default(text) owner to postgres;

-- Admin edit, checked and logged (the old value is kept in audit_log so Undo can write it back).
create function horsegpt.admin_set_social_audience_default(p_key text, p_audience text, p_reason text default null)
  returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change visibility defaults' using errcode = '42501'; end if;
  select d.default_audience into v_old from horsegpt.social_audience_defaults d where d.key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such default' using errcode = '22023'; end if;
  update horsegpt.social_audience_defaults set default_audience = p_audience, updated_by = (select auth.uid()), updated_at = now()
   where key = p_key;
  perform horsegpt.audit_write('social.audience_default', 'social_audience_default', p_key,
                               jsonb_build_object('audience', v_old), jsonb_build_object('audience', p_audience), p_reason);
end $$;
alter function horsegpt.admin_set_social_audience_default(text, text, text) owner to postgres;
revoke all on function horsegpt.admin_set_social_audience_default(text, text, text) from public, anon;
grant execute on function horsegpt.admin_set_social_audience_default(text, text, text) to authenticated;

-- S12. Corral's word lists as data (edited on the admin panel; code checks read the list).
insert into horsegpt.setup_lists (name, items) values
  ('social_page_kinds', '{"chips": [["farm", "Farm or ranch"], ["business", "Business"], ["rider", "Rider"], ["trainer", "Trainer"], ["event", "Event"], ["producer", "Event producer"]]}'::jsonb),
  ('social_group_kinds', '{"chips": [["club", "Club"], ["team", "Team"], ["riding_group", "Riding group"], ["ownership", "Horse owners group"], ["rescue", "Rescue"], ["therapy", "Therapy program"], ["other", "Something else"]]}'::jsonb),
  ('social_join_rules', '{"chips": [["open", "Anyone can join"], ["ask", "Ask to join"], ["invite", "Invite only"]], "default": "open"}'::jsonb),
  ('social_meet_looking_for', '{"chips": [["riding_buddy", "Riding buddies"], ["friends", "Friends"], ["dating", "Dating"]]}'::jsonb),
  ('social_reactions', '{"chips": [["like", "Like"], ["love", "Love it"], ["congrats", "Congrats"]]}'::jsonb),
  ('social_page_roles', '{"chips": [["owner", "Owner"], ["manager", "Manager"], ["staff", "Staff"], ["trainer", "Trainer"], ["client", "Client"], ["agent", "Agent"]]}'::jsonb),
  ('social_post_types', '{"chips": [["post", "Post"], ["photo", "Photo"], ["video", "Video"], ["review", "Review"], ["poll", "Poll"]]}'::jsonb),
  ('social_tag_kinds', '{"chips": [["horse", "Horse"], ["page", "Page"], ["event", "Event"], ["person", "Person"]]}'::jsonb);
