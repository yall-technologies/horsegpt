-- Every number and list the Learn app and knowledge vaults go by, as Admin settings at their starting values, and their switches. Adds rows only.
-- The three AI switches start off. Undo: supabase/undo/UNDO_20261226030000_horsegpt_learn_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('learn_note_letters', '2000'::jsonb, false, false, 'How many letters one study note can hold.', 'integer', 100, 10000, null, false, 'Longest note', 'Learn', 'letters'),
  ('learn_notes_max', '2000'::jsonb, false, false, 'How many study notes and bookmarks one member can keep.', 'integer', 10, 20000, null, false, 'Notes per member', 'Learn', 'notes'),
  ('learn_notes_shared', 'true'::jsonb, false, false, 'When on, a new study note starts out shared with everybody who can open that lesson. The member can change it on each note.', 'boolean', null, null, null, false, 'Notes start shared', 'Learn', null),
  ('learn_talk_letters', '1000'::jsonb, false, false, 'How many letters one question or answer under a lesson can hold.', 'integer', 100, 4000, null, false, 'Longest lesson question', 'Learn', 'letters'),
  ('learn_talk_per_day', '50'::jsonb, false, false, 'How many questions and answers one member can post under lessons a day.', 'integer', 1, 1000, null, false, 'Lesson questions a day', 'Learn', 'posts'),
  ('learn_review_letters', '1000'::jsonb, false, false, 'How many letters a course review or its reply can hold.', 'integer', 100, 4000, null, false, 'Longest course review', 'Learn', 'letters'),
  ('learn_handouts_max', '10'::jsonb, false, false, 'How many files one lesson can hold.', 'integer', 1, 50, null, false, 'Handouts on a lesson', 'Learn', 'files'),
  ('learn_programs_max', '10'::jsonb, false, false, 'How many riding routines and conditioning programs one course can hold.', 'integer', 1, 50, null, false, 'Programs in a course', 'Learn', 'programs'),
  ('learn_certificate_percent', '80'::jsonb, false, false, 'The best quiz score a member needs, with every lesson done, to get the certificate. A course with no quiz needs only the lessons.', 'integer', 0, 100, null, false, 'Quiz score for a certificate', 'Learn', 'percent'),
  ('learn_decks_max', '100'::jsonb, false, false, 'How many decks of study cards one member can make.', 'integer', 1, 1000, null, false, 'Card decks per member', 'Learn', 'decks'),
  ('learn_deck_cards_max', '200'::jsonb, false, false, 'How many cards one deck can hold.', 'integer', 5, 1000, null, false, 'Cards in a deck', 'Learn', 'cards'),
  ('learn_recall_days', to_jsonb('1, 3, 7, 14, 30'::text), false, false, 'After each right answer a card or missed quiz question comes back after the next number of days in this list. A wrong answer starts it over.', 'text', null, null, 40, false, 'Days between reviews', 'Learn', null),
  ('learn_recall_shown', '20'::jsonb, false, false, 'How many cards one daily review shows.', 'integer', 5, 100, null, false, 'Cards in one review', 'Learn', 'cards'),
  ('learn_goal_minutes', '10'::jsonb, false, false, 'The daily learning goal a member starts with. They can change their own.', 'integer', 1, 240, null, false, 'Daily goal to start with', 'Learn', 'minutes'),
  ('learn_card_seconds', '20'::jsonb, false, false, 'How many seconds of the daily goal each answered card or quiz question counts for.', 'integer', 5, 300, null, false, 'Time a review card counts', 'Learn', 'seconds'),
  ('learn_freezes_max', '2'::jsonb, false, false, 'How many missed days a member can have saved up. A saved day keeps the streak when they miss one.', 'integer', 0, 10, null, false, 'Streak saves kept', 'Learn', 'days'),
  ('learn_freeze_every', '7'::jsonb, false, false, 'A member earns one saved day each time the streak reaches another this many days.', 'integer', 1, 60, null, false, 'Days to earn a streak save', 'Learn', 'days'),
  ('learn_day_timezone', to_jsonb('America/Denver'::text), false, false, 'Learning days and streaks turn over at midnight in this time zone.', 'timezone', null, null, null, false, 'When a learning day ends', 'Learn', null),
  ('learn_paths_max', '50'::jsonb, false, false, 'How many learning paths one member can make.', 'integer', 1, 500, null, false, 'Paths per member', 'Learn', 'paths'),
  ('learn_path_courses_max', '30'::jsonb, false, false, 'How many courses one path can hold.', 'integer', 2, 100, null, false, 'Courses on a path', 'Learn', 'courses'),
  ('learn_credentials_max', '300'::jsonb, false, false, 'How many outside levels, certificates and class hours one member can keep.', 'integer', 10, 2000, null, false, 'Levels and class hours kept', 'Learn', 'records'),
  ('learn_assign_per_day', '200'::jsonb, false, false, 'How many course assignments one barn or team can hand out a day.', 'integer', 1, 5000, null, false, 'Courses assigned a day', 'Learn', 'assignments'),
  ('learn_live_per_day', '10'::jsonb, false, false, 'How many live lessons one member can put up a day.', 'integer', 1, 100, null, false, 'Live lessons made a day', 'Learn', 'lessons'),
  ('learn_live_seats_max', '500'::jsonb, false, false, 'The most seats a live lesson can have.', 'integer', 1, 10000, null, false, 'Seats in a live lesson', 'Learn', 'seats'),
  ('learn_live_days_ahead', '365'::jsonb, false, false, 'The furthest ahead a live lesson can be set.', 'integer', 1, 730, null, false, 'How far ahead a live lesson can be', 'Learn', 'days'),
  ('learn_followers_told', '500'::jsonb, false, false, 'The most followers who get a notice in the app when a teachers course goes up.', 'integer', 0, 10000, null, false, 'Followers told about a course', 'Learn', 'people'),
  ('learn_search_shown', '30'::jsonb, false, false, 'How many results one Learn search shows.', 'integer', 5, 100, null, false, 'Learn search results', 'Learn', 'results'),
  ('learn_reports_per_day', '20'::jsonb, false, false, 'How many Learn items one member can report a day.', 'integer', 1, 200, null, false, 'Learn reports a day', 'Learn', 'reports'),
  ('learn_ai_per_day', '30'::jsonb, false, false, 'How many times a day one member can ask the lesson helper, or have it write practice questions.', 'integer', 0, 1000, null, false, 'Lesson helper answers a day', 'Learn', 'answers'),
  ('learn_ai_items', '5'::jsonb, false, false, 'How many practice questions or cards the helper writes each time.', 'integer', 1, 20, null, false, 'Questions written at once', 'Learn', 'items'),
  ('vault_docs_max', '200'::jsonb, false, false, 'How many documents one knowledge vault can hold.', 'integer', 1, 2000, null, false, 'Documents in a vault', 'Vaults', 'documents'),
  ('vault_doc_letters', '400000'::jsonb, false, false, 'How many letters of text one document in a vault can hold.', 'integer', 1000, 4000000, null, false, 'Longest vault document', 'Vaults', 'letters'),
  ('vaults_max', '50'::jsonb, false, false, 'How many knowledge vaults one member can make.', 'integer', 1, 500, null, false, 'Vaults per member', 'Vaults', 'vaults'),
  ('vault_hits', '8'::jsonb, false, false, 'How many passages a vault search shows.', 'integer', 1, 30, null, false, 'Vault search results', 'Vaults', 'passages')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, case when s.category = 'Vaults' then 'knowledge-vaults' else 'learn' end, s.category,
       case when s.value_kind = 'timezone' then 'text' else s.value_kind end,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('learn_note_letters', 'learn_notes_max', 'learn_notes_shared', 'learn_talk_letters', 'learn_talk_per_day', 'learn_review_letters', 'learn_handouts_max', 'learn_programs_max', 'learn_certificate_percent', 'learn_decks_max', 'learn_deck_cards_max', 'learn_recall_days', 'learn_recall_shown', 'learn_goal_minutes', 'learn_card_seconds', 'learn_freezes_max', 'learn_freeze_every', 'learn_day_timezone', 'learn_paths_max', 'learn_path_courses_max', 'learn_credentials_max', 'learn_assign_per_day', 'learn_live_per_day', 'learn_live_seats_max', 'learn_live_days_ahead', 'learn_followers_told', 'learn_search_shown', 'learn_reports_per_day', 'learn_ai_per_day', 'learn_ai_items', 'vault_docs_max', 'vault_doc_letters', 'vaults_max', 'vault_hits')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('learn_talk', true, false, 'Questions and answers under a lesson. Off hides them.'),
  ('learn_reviews', true, false, 'Star ratings and reviews on courses. Off hides them.'),
  ('learn_certificates', true, false, 'Certificates for finished courses. Off hides the button and the page.'),
  ('learn_streaks', true, false, 'Daily learning goal, streak and saved days. Off hides them.'),
  ('learn_live', true, false, 'Live lessons with a date, seats and a join link. Off hides them.'),
  ('learn_assign', true, false, 'Lets a barn or team manager assign courses to people on the team. Off hides it.'),
  ('learn_ai_helper', false, false, 'The AI helper on a lesson. Stays off until a real AI answer test passes.'),
  ('learn_ai_write', false, false, 'Lets the AI draft quiz questions and study cards for a person to check. Stays off until a real AI answer test passes.'),
  ('vault_ask_ai', false, false, 'Lets a member ask the AI about their own vault. Search works without it. Stays off until a real AI answer test passes.')
on conflict (key) do nothing;
