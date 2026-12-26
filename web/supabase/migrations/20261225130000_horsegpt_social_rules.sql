-- Every number and list the social feed goes by, as Admin settings at their starting values, and its switches. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225130000_horsegpt_social_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('post_length', '3000'::jsonb, false, false, 'How many letters one post can hold.', 'integer', 100, 5000, null, false, 'Longest post', 'Social', 'letters'),
  ('comment_length', '1000'::jsonb, false, false, 'How many letters one comment can hold.', 'integer', 100, 2000, null, false, 'Longest comment', 'Social', 'letters'),
  ('post_files', '10'::jsonb, false, false, 'How many photos and videos one post or story can hold.', 'integer', 1, 10, null, false, 'Photos and videos on a post', 'Social', 'files'),
  ('story_hours', '24'::jsonb, false, false, 'How long a story shows before it goes to its owner''s private archive.', 'integer', 1, 168, null, false, 'Hours a story shows', 'Social', 'hours'),
  ('stories_per_day', '50'::jsonb, false, false, 'How many stories one member can add a day.', 'integer', 1, 500, null, false, 'Stories a day', 'Social', 'stories'),
  ('post_restore_days', '30'::jsonb, false, false, 'How long a deleted post stays in Recently deleted before it is gone for good.', 'integer', 1, 365, null, false, 'Days to bring back a deleted post', 'Social', 'days'),
  ('posts_pinned_max', '3'::jsonb, false, false, 'How many posts a member, a page or a group can pin to the top.', 'integer', 0, 20, null, false, 'Pinned posts', 'Social', 'posts'),
  ('poll_choices_max', '4'::jsonb, false, false, 'How many answers a poll can offer.', 'integer', 2, 10, null, false, 'Choices in a poll', 'Social', 'choices'),
  ('poll_days_max', '14'::jsonb, false, false, 'How many days a poll can stay open.', 'integer', 1, 60, null, false, 'Longest poll', 'Social', 'days'),
  ('topics_per_post', '10'::jsonb, false, false, 'How many different hashtags in one post are counted. More can be typed, they just don''t link.', 'integer', 1, 50, null, false, 'Hashtags counted per post', 'Social', 'tags'),
  ('comment_edit_minutes', '0'::jsonb, false, false, 'How long a member can edit a comment. 0 means there is no limit. An edited comment says so.', 'integer', 0, 1440, null, false, 'Minutes to edit a comment', 'Social', 'minutes'),
  ('post_saves_max', '1000'::jsonb, false, false, 'How many posts one member can keep saved.', 'integer', 10, 10000, null, false, 'Saved posts per member', 'Social', 'posts'),
  ('social_lists_max', '20'::jsonb, false, false, 'How many lists of people one member can make, Inner Circle included.', 'integer', 1, 200, null, false, 'Lists per member', 'Social', 'lists'),
  ('social_list_people_max', '200'::jsonb, false, false, 'How many people one list can hold.', 'integer', 1, 2000, null, false, 'People on a list', 'Social', 'people'),
  ('feed_choices_max', '500'::jsonb, false, false, 'How many snoozes, hidden people, followed tags and Not interested marks one member can keep.', 'integer', 10, 5000, null, false, 'Feed choices per member', 'Social', 'choices'),
  ('snooze_days', '30'::jsonb, false, false, 'How long Snooze keeps a person or page out of the feed.', 'integer', 1, 365, null, false, 'Days a snooze lasts', 'Social', 'days'),
  ('social_friends_goal', '7'::jsonb, false, false, 'How many friends the feed encourages a new member to reach. Friends are two people who follow each other.', 'integer', 1, 100, null, false, 'Friends goal for new members', 'Social', 'friends'),
  ('social_bell_max', '500'::jsonb, false, false, 'The most people told about one new post: those with the bell on, or the members of its group.', 'integer', 1, 10000, null, false, 'People told about a new post', 'Social', 'people'),
  ('feed_look_back_days', '30'::jsonb, false, false, 'How far back For you and Explore look for posts.', 'integer', 1, 365, null, false, 'Days For you looks back', 'Social', 'days'),
  ('feed_look_at', '400'::jsonb, false, false, 'How many of the newest posts For you and Explore rank each time.', 'integer', 50, 5000, null, false, 'Posts For you ranks', 'Social', 'posts'),
  ('feed_half_life_hours', '24'::jsonb, false, false, 'For you: after this many hours a post''s score is half what it was. Lower means newer posts win.', 'integer', 1, 720, null, false, 'Hours until a post counts half', 'Social', 'hours'),
  ('feed_weight_friend', '30'::jsonb, false, false, 'Points a post gets when it is from a friend.', 'integer', 0, 1000, null, false, 'For you: from a friend', 'Social', 'points'),
  ('feed_weight_follow', '20'::jsonb, false, false, 'Points a post gets when it is from a person or page the member follows.', 'integer', 0, 1000, null, false, 'For you: from somebody I follow', 'Social', 'points'),
  ('feed_weight_topic', '15'::jsonb, false, false, 'Points a post gets for a hashtag the member follows or asked to see more of. See less takes the same points away.', 'integer', 0, 1000, null, false, 'For you: about a tag I follow', 'Social', 'points'),
  ('feed_weight_new', '10'::jsonb, false, false, 'Points for a member''s early posts, so a new person gets seen.', 'integer', 0, 1000, null, false, 'For you: from somebody new', 'Social', 'points'),
  ('feed_new_posts', '5'::jsonb, false, false, 'How many first posts of a member get the points for somebody new.', 'integer', 0, 100, null, false, 'For you: posts that count as early', 'Social', 'posts'),
  ('feed_weight_reaction', '1'::jsonb, false, false, 'Points for each reaction on a post.', 'integer', 0, 1000, null, false, 'For you: each reaction', 'Social', 'points'),
  ('feed_weight_comment', '3'::jsonb, false, false, 'Points for each comment on a post.', 'integer', 0, 1000, null, false, 'For you: each comment', 'Social', 'points'),
  ('feed_weight_save', '4'::jsonb, false, false, 'Points for each time a post was saved or reposted.', 'integer', 0, 1000, null, false, 'For you: each save', 'Social', 'points'),
  ('feed_weight_watched', '2'::jsonb, false, false, 'Points for each member who watched a post''s video to the end.', 'integer', 0, 1000, null, false, 'For you: each video watched to the end', 'Social', 'points'),
  ('feed_seen_cut', '50'::jsonb, false, false, 'How many percent of its score a post loses once the member has seen it.', 'integer', 0, 100, null, false, 'For you: cut for posts already seen', 'Social', 'percent'),
  ('trending_days', '7'::jsonb, false, false, 'How far back trending hashtags look.', 'integer', 1, 90, null, false, 'Days that count for trending', 'Social', 'days'),
  ('trending_shown', '10'::jsonb, false, false, 'How many trending hashtags Explore shows.', 'integer', 1, 50, null, false, 'Trending hashtags shown', 'Social', 'tags'),
  ('trending_people_min', '2'::jsonb, false, false, 'How many different people must use a hashtag before it can trend.', 'integer', 1, 100, null, false, 'People needed to trend', 'Social', 'people'),
  ('follow_contact_min_age', '18'::jsonb, false, false, 'How old a member must be to share a name, cell and email with a page they follow. Younger members can follow; their contact is never shared.', 'integer', 18, 21, null, false, 'Age to share contact with a page', 'Social', 'years'),
  ('group_questions_max', '5'::jsonb, false, false, 'How many questions a group can ask somebody who wants to join.', 'integer', 0, 10, null, false, 'Questions to join a group', 'Social', 'questions'),
  ('group_badge_days', '30'::jsonb, false, false, 'How far back a group looks for who is new and who posts the most.', 'integer', 1, 365, null, false, 'Days group marks look back', 'Social', 'days'),
  ('group_top_min', '5'::jsonb, false, false, 'How many posts and comments a member needs in those days to be marked as one of the most active.', 'integer', 1, 1000, null, false, 'Posts needed to be marked active', 'Social', 'posts'),
  ('group_top_shown', '3'::jsonb, false, false, 'How many members of a group can be marked as most active at once.', 'integer', 0, 50, null, false, 'Most active members marked', 'Social', 'members'),
  ('social_hubs', to_jsonb('Barrel racing: barrelracing, barrels; Roping: roping, teamroping, breakaway; Reining: reining; Cutting: cutting; Cow horse: cowhorse; Ranch horse: ranchhorse; Racing: racing; Western pleasure: westernpleasure; Halter: halter; Hunter and jumper: hunterjumper, jumper, hunter; Dressage: dressage; Eventing: eventing; Trail and endurance: trailriding, endurance; Rodeo: rodeo; Breeding and foals: breeding, foals; Horses for sale: horsesforsale'::text), false, false, 'The disciplines with a page of their own in Explore. Separate them with semicolons: the name, a colon, then the hashtags that belong to it with commas between.', 'text', null, null, 4000, true, 'Discipline pages', 'Social', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'social-feed', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('post_length', 'comment_length', 'post_files', 'story_hours', 'stories_per_day', 'post_restore_days', 'posts_pinned_max', 'poll_choices_max', 'poll_days_max', 'topics_per_post', 'comment_edit_minutes', 'post_saves_max', 'social_lists_max', 'social_list_people_max', 'feed_choices_max', 'snooze_days', 'social_friends_goal', 'social_bell_max', 'feed_look_back_days', 'feed_look_at', 'feed_half_life_hours', 'feed_weight_friend', 'feed_weight_follow', 'feed_weight_topic', 'feed_weight_new', 'feed_new_posts', 'feed_weight_reaction', 'feed_weight_comment', 'feed_weight_save', 'feed_weight_watched', 'feed_seen_cut', 'trending_days', 'trending_shown', 'trending_people_min', 'follow_contact_min_age', 'group_questions_max', 'group_badge_days', 'group_top_min', 'group_top_shown', 'social_hubs')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_stories', true, false, 'Stories that show for a day, with viewers, highlights and a private archive. Off hides the row and its buttons.'),
  ('social_videos', true, false, 'The full-screen video tab in the feed.'),
  ('social_explore', true, false, 'Explore: search in posts, hashtags, trending and a page for each discipline.'),
  ('social_page_posts', true, false, 'Lets a page''s owner and team admins post as the page.'),
  ('social_schedule', true, false, 'Lets members pick a day and time for a post. It goes up when the feed is next opened by anybody after that time.'),
  ('social_contacts', true, false, 'Lets members share their name, cell and email with a page they follow, and shows the page''s owner that list. Nothing is shared until the member says yes.'),
  ('social_contact_download', true, false, 'Lets a page''s owner download the list of followers who shared their contact.'),
  ('social_insights', true, false, 'Shows members and pages how their posts do.')
on conflict (key) do nothing;
