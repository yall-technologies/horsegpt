-- What Learn keeps besides courses, quizzes, patterns and videos. Every table is closed: a member can read their own rows, and everything else
-- (names, other people's questions, who is due what) comes from the functions in the later files, which check who may see it. Nobody writes a table directly.
-- Undo: supabase/undo/UNDO_20261226030100_horsegpt_learn_tables.sql
alter table horsegpt.learn_courses add column if not exists told_at timestamptz;
comment on column horsegpt.learn_courses.told_at is 'When followers were told this course is up. They are told once.';
-- A short how-to belongs to a page of the app: its steps can be read aloud, and a video is a plus, not a must. HorseGPT's own have no author.
alter table horsegpt.academy_explainers
  add column if not exists page_path text check (page_path ~ '^/[a-z0-9/_-]*$' and char_length(page_path) <= 120),
  add column if not exists about text check (char_length(about) <= 300),
  add column if not exists steps text[] not null default '{}' check (cardinality(steps) <= 20),
  add column if not exists updated_at timestamptz not null default now();
alter table horsegpt.academy_explainers alter column author_id drop not null, alter column video_url drop not null;
create unique index if not exists academy_explainers_page_title_uidx on horsegpt.academy_explainers (page_path, title) where page_path is not null;

create table if not exists horsegpt.learn_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid references horsegpt.learn_lessons (id) on delete cascade,
  chunk_id uuid references horsegpt.knowledge_chunks (id) on delete cascade,
  at_seconds integer check (at_seconds between 0 and 86400),
  body text not null default '' check (char_length(body) <= 10000),
  shared boolean not null default true,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(lesson_id, chunk_id) = 1)
);
create index if not exists learn_notes_a_idx on horsegpt.learn_notes (user_id, created_at desc);
create index if not exists learn_notes_b_idx on horsegpt.learn_notes (lesson_id);
create index if not exists learn_notes_c_idx on horsegpt.learn_notes (chunk_id);
comment on table horsegpt.learn_notes is 'A member''s study notes and bookmarks on a lesson or a rulebook passage.';
create table if not exists horsegpt.learn_talk (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references horsegpt.learn_lessons (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references horsegpt.learn_talk (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  pinned_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_talk_a_idx on horsegpt.learn_talk (lesson_id, created_at);
create index if not exists learn_talk_b_idx on horsegpt.learn_talk (author_id, created_at desc);
create index if not exists learn_talk_c_idx on horsegpt.learn_talk (parent_id);
comment on table horsegpt.learn_talk is 'Questions and answers under a lesson, open to everybody who can open the lesson.';
create table if not exists horsegpt.learn_reviews (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  body text not null default '' check (char_length(body) <= 4000),
  reply text check (char_length(reply) <= 4000),
  replied_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, author_id)
);
create index if not exists learn_reviews_a_idx on horsegpt.learn_reviews (author_id);
comment on table horsegpt.learn_reviews is 'Stars and a review on a course, one per member, with the teacher''s reply.';
create table if not exists horsegpt.learn_handouts (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references horsegpt.learn_lessons (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  file_path text not null unique check (char_length(file_path) <= 300 and file_path !~ '\.\.'),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists learn_handouts_a_idx on horsegpt.learn_handouts (lesson_id);
create index if not exists learn_handouts_b_idx on horsegpt.learn_handouts (added_by);
comment on table horsegpt.learn_handouts is 'Files a teacher attached to a lesson.';
create table if not exists horsegpt.learn_programs (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  kind text not null check (kind in ('routine', 'conditioning')),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  about text not null default '' check (char_length(about) <= 1000),
  weeks smallint not null default 4 check (weeks between 1 and 52),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 60),
  position integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists learn_programs_a_idx on horsegpt.learn_programs (course_id, position);
comment on table horsegpt.learn_programs is 'Riding routines and conditioning programs that belong to a course and are sold with it.';
create table if not exists horsegpt.learn_certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid references horsegpt.learn_courses (id) on delete set null,
  course_title text not null check (char_length(course_title) <= 120),
  teacher_id uuid references auth.users (id) on delete set null,
  code text not null unique check (code ~ '^[A-Z0-9]{10}$'),
  shared boolean not null default true,
  issued_at timestamptz not null default now(),
  unique (user_id, course_id)
);
create index if not exists learn_certificates_a_idx on horsegpt.learn_certificates (course_id);
create index if not exists learn_certificates_b_idx on horsegpt.learn_certificates (teacher_id);
comment on table horsegpt.learn_certificates is 'Certificates for finished courses, each with a code anybody in the app can check.';
create table if not exists horsegpt.learn_decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid references horsegpt.learn_courses (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining', 'cutting', 'dressage', 'jumping', 'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general')),
  shared boolean not null default true,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_decks_a_idx on horsegpt.learn_decks (owner_id, created_at desc);
create index if not exists learn_decks_b_idx on horsegpt.learn_decks (course_id);
create index if not exists learn_decks_c_idx on horsegpt.learn_decks (topic) where shared and hidden_at is null;
comment on table horsegpt.learn_decks is 'Decks of study cards members make and share.';
create table if not exists horsegpt.learn_cards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references horsegpt.learn_decks (id) on delete cascade,
  position integer not null,
  front text not null check (char_length(btrim(front)) between 1 and 300),
  back text not null check (char_length(btrim(back)) between 1 and 1000)
);
create index if not exists learn_cards_a_idx on horsegpt.learn_cards (deck_id, position);
comment on table horsegpt.learn_cards is 'The cards in a deck.';
create table if not exists horsegpt.learn_recall (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_id uuid references horsegpt.learn_cards (id) on delete cascade,
  question_id uuid references horsegpt.learn_quiz_questions (id) on delete cascade,
  step smallint not null default 0 check (step >= 0),
  due_on date not null,
  answered_at timestamptz,
  right_count integer not null default 0,
  wrong_count integer not null default 0,
  check (num_nonnulls(card_id, question_id) = 1),
  unique (user_id, card_id),
  unique (user_id, question_id)
);
create index if not exists learn_recall_a_idx on horsegpt.learn_recall (user_id, due_on);
create index if not exists learn_recall_b_idx on horsegpt.learn_recall (card_id);
create index if not exists learn_recall_c_idx on horsegpt.learn_recall (question_id);
comment on table horsegpt.learn_recall is 'What a member is due to review and when: cards they study and quiz questions they missed.';
create table if not exists horsegpt.learn_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade unique,
  goal_minutes integer not null check (goal_minutes between 1 and 240),
  topics text[] not null default '{}' check (cardinality(topics) <= 15),
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  aim text check (char_length(aim) <= 200),
  set_up_at timestamptz,
  streak integer not null default 0,
  best_streak integer not null default 0,
  last_day date,
  freezes integer not null default 0 check (freezes >= 0),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.learn_habits is 'A member''s daily learning goal, what they want to learn, and their streak.';
create table if not exists horsegpt.learn_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  seconds integer not null default 0 check (seconds >= 0),
  saved boolean not null default false,
  unique (user_id, day)
);
comment on table horsegpt.learn_days is 'How long a member learned each day, and days a streak save covered.';
create table if not exists horsegpt.learn_paths (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  about text not null default '' check (char_length(about) <= 600),
  shared boolean not null default true,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_paths_a_idx on horsegpt.learn_paths (owner_id, created_at desc);
comment on table horsegpt.learn_paths is 'Courses put in order by a member, to follow one after another.';
create table if not exists horsegpt.learn_path_courses (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references horsegpt.learn_paths (id) on delete cascade,
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  position integer not null,
  unique (path_id, course_id)
);
create index if not exists learn_path_courses_a_idx on horsegpt.learn_path_courses (course_id);
comment on table horsegpt.learn_path_courses is 'The courses on a path, in order.';
create table if not exists horsegpt.learn_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('level', 'certificate', 'hours')),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  issuer text not null default '' check (char_length(issuer) <= 120),
  hours numeric(6, 2) check (hours > 0 and hours <= 2000),
  earned_on date not null,
  expires_on date,
  file_path text check (char_length(file_path) <= 300 and file_path !~ '\.\.'),
  shared boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'hours' or hours is not null),
  check (expires_on is null or expires_on >= earned_on)
);
create index if not exists learn_credentials_a_idx on horsegpt.learn_credentials (user_id, earned_on desc);
comment on table horsegpt.learn_credentials is 'Horsemanship levels, outside certificates and continuing-education hours a member keeps.';
create table if not exists horsegpt.learn_assignments (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  assigned_by uuid references auth.users (id) on delete set null,
  note text check (char_length(note) <= 400),
  due_on date,
  created_at timestamptz not null default now(),
  unique (barn_id, course_id, user_id)
);
create index if not exists learn_assignments_a_idx on horsegpt.learn_assignments (user_id);
create index if not exists learn_assignments_b_idx on horsegpt.learn_assignments (course_id);
create index if not exists learn_assignments_c_idx on horsegpt.learn_assignments (assigned_by);
comment on table horsegpt.learn_assignments is 'Courses a barn or team asked its people to take.';
create table if not exists horsegpt.learn_live (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid references horsegpt.learn_courses (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  about text not null default '' check (char_length(about) <= 1000),
  starts_at timestamptz not null,
  minutes integer not null check (minutes between 5 and 600),
  join_url text not null check (join_url ~ '^https://[^ ]+$' and char_length(join_url) <= 500),
  seats integer check (seats between 1 and 10000),
  replay_provider text check (replay_provider in ('youtube', 'vimeo')),
  replay_key text check (replay_key ~ '^[A-Za-z0-9_-]{6,20}$'),
  cancelled_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  check ((replay_provider is null) = (replay_key is null))
);
create index if not exists learn_live_a_idx on horsegpt.learn_live (starts_at);
create index if not exists learn_live_b_idx on horsegpt.learn_live (teacher_id, created_at desc);
create index if not exists learn_live_c_idx on horsegpt.learn_live (course_id);
comment on table horsegpt.learn_live is 'Live lessons: when, how many seats, the join link and the recording.';
create table if not exists horsegpt.learn_live_seats (
  id uuid primary key default gen_random_uuid(),
  live_id uuid not null references horsegpt.learn_live (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (live_id, user_id)
);
create index if not exists learn_live_seats_a_idx on horsegpt.learn_live_seats (user_id);
comment on table horsegpt.learn_live_seats is 'Who saved a seat in a live lesson.';
create table if not exists horsegpt.learn_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('course', 'video', 'pattern', 'note', 'talk', 'review', 'deck', 'path', 'live', 'vault')),
  target_id uuid not null,
  reason text not null check (reason in ('wrong', 'copied', 'unsafe', 'minor', 'harassment', 'spam', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'hidden', 'no_action')),
  closed_by uuid references auth.users (id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists learn_reports_a_idx on horsegpt.learn_reports (created_at) where status = 'open';
create index if not exists learn_reports_b_idx on horsegpt.learn_reports (target_id);
create index if not exists learn_reports_c_idx on horsegpt.learn_reports (reporter_id);
create index if not exists learn_reports_d_idx on horsegpt.learn_reports (closed_by);
comment on table horsegpt.learn_reports is 'Reports about something in Learn, for an editor to look at.';

alter table horsegpt.learn_notes enable row level security;
alter table horsegpt.learn_notes force row level security;
alter table horsegpt.learn_talk enable row level security;
alter table horsegpt.learn_talk force row level security;
alter table horsegpt.learn_reviews enable row level security;
alter table horsegpt.learn_reviews force row level security;
alter table horsegpt.learn_handouts enable row level security;
alter table horsegpt.learn_handouts force row level security;
alter table horsegpt.learn_programs enable row level security;
alter table horsegpt.learn_programs force row level security;
alter table horsegpt.learn_certificates enable row level security;
alter table horsegpt.learn_certificates force row level security;
alter table horsegpt.learn_decks enable row level security;
alter table horsegpt.learn_decks force row level security;
alter table horsegpt.learn_cards enable row level security;
alter table horsegpt.learn_cards force row level security;
alter table horsegpt.learn_recall enable row level security;
alter table horsegpt.learn_recall force row level security;
alter table horsegpt.learn_habits enable row level security;
alter table horsegpt.learn_habits force row level security;
alter table horsegpt.learn_days enable row level security;
alter table horsegpt.learn_days force row level security;
alter table horsegpt.learn_paths enable row level security;
alter table horsegpt.learn_paths force row level security;
alter table horsegpt.learn_path_courses enable row level security;
alter table horsegpt.learn_path_courses force row level security;
alter table horsegpt.learn_credentials enable row level security;
alter table horsegpt.learn_credentials force row level security;
alter table horsegpt.learn_assignments enable row level security;
alter table horsegpt.learn_assignments force row level security;
alter table horsegpt.learn_live enable row level security;
alter table horsegpt.learn_live force row level security;
alter table horsegpt.learn_live_seats enable row level security;
alter table horsegpt.learn_live_seats force row level security;
alter table horsegpt.learn_reports enable row level security;
alter table horsegpt.learn_reports force row level security;

create policy learn_notes_mine on horsegpt.learn_notes for select to authenticated using (user_id = (select auth.uid()));
create policy learn_certificates_mine on horsegpt.learn_certificates for select to authenticated using (user_id = (select auth.uid()));
create policy learn_recall_mine on horsegpt.learn_recall for select to authenticated using (user_id = (select auth.uid()));
create policy learn_habits_mine on horsegpt.learn_habits for select to authenticated using (user_id = (select auth.uid()));
create policy learn_days_mine on horsegpt.learn_days for select to authenticated using (user_id = (select auth.uid()));
create policy learn_credentials_mine on horsegpt.learn_credentials for select to authenticated using (user_id = (select auth.uid()));
create policy learn_assignments_mine on horsegpt.learn_assignments for select to authenticated using (user_id = (select auth.uid()));
create policy learn_live_seats_mine on horsegpt.learn_live_seats for select to authenticated using (user_id = (select auth.uid()));
create policy learn_reports_mine on horsegpt.learn_reports for select to authenticated using (reporter_id = (select auth.uid()));
create policy learn_talk_mine on horsegpt.learn_talk for select to authenticated using (author_id = (select auth.uid()));
create policy learn_reviews_mine on horsegpt.learn_reviews for select to authenticated using (author_id = (select auth.uid()));
create policy learn_decks_mine on horsegpt.learn_decks for select to authenticated using (owner_id = (select auth.uid()));
create policy learn_paths_mine on horsegpt.learn_paths for select to authenticated using (owner_id = (select auth.uid()));
create policy learn_live_mine on horsegpt.learn_live for select to authenticated using (teacher_id = (select auth.uid()));

revoke all on horsegpt.learn_notes, horsegpt.learn_talk, horsegpt.learn_reviews, horsegpt.learn_handouts, horsegpt.learn_programs, horsegpt.learn_certificates, horsegpt.learn_decks, horsegpt.learn_cards, horsegpt.learn_recall, horsegpt.learn_habits, horsegpt.learn_days, horsegpt.learn_paths, horsegpt.learn_path_courses, horsegpt.learn_credentials, horsegpt.learn_assignments, horsegpt.learn_live, horsegpt.learn_live_seats, horsegpt.learn_reports
  from public, anon, authenticated;
grant select on horsegpt.learn_notes, horsegpt.learn_certificates, horsegpt.learn_recall, horsegpt.learn_habits, horsegpt.learn_days, horsegpt.learn_credentials, horsegpt.learn_assignments, horsegpt.learn_live_seats, horsegpt.learn_reports, horsegpt.learn_talk, horsegpt.learn_reviews, horsegpt.learn_decks, horsegpt.learn_paths, horsegpt.learn_live to authenticated;
grant select, insert, update, delete on horsegpt.learn_notes, horsegpt.learn_talk, horsegpt.learn_reviews, horsegpt.learn_handouts, horsegpt.learn_programs, horsegpt.learn_certificates, horsegpt.learn_decks, horsegpt.learn_cards, horsegpt.learn_recall, horsegpt.learn_habits, horsegpt.learn_days, horsegpt.learn_paths, horsegpt.learn_path_courses, horsegpt.learn_credentials, horsegpt.learn_assignments, horsegpt.learn_live, horsegpt.learn_live_seats, horsegpt.learn_reports
  to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('learn_notes', 'id', '{id}', 'document_artifact', 'learn_note', null, null, 'user_id', 'belongs_to', true, true, 'A member''s study notes and bookmarks on a lesson or a rulebook passage, made a node when first looked up'),
  ('learn_talk', 'id', '{id}', 'document_artifact', 'learn_talk', null, null, 'author_id', 'belongs_to', true, true, 'Questions and answers under a lesson, open to everybody who can open the lesson, made a node when first looked up'),
  ('learn_reviews', 'id', '{id}', 'document_artifact', 'learn_review', null, null, 'author_id', 'belongs_to', true, true, 'Stars and a review on a course, one per member, with the teacher''s reply, made a node when first looked up'),
  ('learn_handouts', 'id', '{id}', 'document_artifact', 'learn_handout', null, 'title', 'added_by', 'belongs_to', true, true, 'Files a teacher attached to a lesson, made a node when first looked up'),
  ('learn_programs', 'id', '{id}', 'document_artifact', 'learn_program', null, 'title', null, 'belongs_to', true, true, 'Riding routines and conditioning programs that belong to a course and are sold with it, made a node when first looked up'),
  ('learn_certificates', 'id', '{id}', 'document_artifact', 'learn_certificate', null, 'course_title', 'user_id', 'belongs_to', true, true, 'Certificates for finished courses, each with a code anybody in the app can check, made a node when first looked up'),
  ('learn_decks', 'id', '{id}', 'document_artifact', 'learn_deck', null, 'title', 'owner_id', 'belongs_to', true, true, 'Decks of study cards members make and share, made a node when first looked up'),
  ('learn_cards', 'id', '{id}', 'document_artifact', 'learn_card', null, 'front', null, 'belongs_to', true, true, 'The cards in a deck, made a node when first looked up'),
  ('learn_recall', 'id', '{id}', 'document_artifact', 'learn_recall', null, null, 'user_id', 'belongs_to', true, true, 'What a member is due to review and when: cards they study and quiz questions they missed, made a node when first looked up'),
  ('learn_habits', 'id', '{id}', 'document_artifact', 'learn_habit', null, null, 'user_id', 'belongs_to', true, true, 'A member''s daily learning goal, what they want to learn, and their streak, made a node when first looked up'),
  ('learn_days', 'id', '{id}', 'document_artifact', 'learn_day', null, null, 'user_id', 'belongs_to', true, true, 'How long a member learned each day, and days a streak save covered, made a node when first looked up'),
  ('learn_paths', 'id', '{id}', 'document_artifact', 'learn_path', null, 'title', 'owner_id', 'belongs_to', true, true, 'Courses put in order by a member, to follow one after another, made a node when first looked up'),
  ('learn_path_courses', 'id', '{id}', 'document_artifact', 'learn_path_course', null, null, null, 'belongs_to', true, true, 'The courses on a path, in order, made a node when first looked up'),
  ('learn_credentials', 'id', '{id}', 'document_artifact', 'learn_credential', null, 'title', 'user_id', 'belongs_to', true, true, 'Horsemanship levels, outside certificates and continuing-education hours a member keeps, made a node when first looked up'),
  ('learn_assignments', 'id', '{id}', 'document_artifact', 'learn_assignment', null, null, 'user_id', 'belongs_to', true, true, 'Courses a barn or team asked its people to take, made a node when first looked up'),
  ('learn_live', 'id', '{id}', 'document_artifact', 'learn_live', null, 'title', 'teacher_id', 'belongs_to', true, true, 'Live lessons: when, how many seats, the join link and the recording, made a node when first looked up'),
  ('learn_live_seats', 'id', '{id}', 'document_artifact', 'learn_live_seat', null, null, 'user_id', 'belongs_to', true, true, 'Who saved a seat in a live lesson, made a node when first looked up'),
  ('learn_reports', 'id', '{id}', 'document_artifact', 'learn_report', null, null, 'reporter_id', 'belongs_to', true, true, 'Reports about something in Learn, for an editor to look at, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger learn_notes_node after delete on horsegpt.learn_notes for each row execute function core.sync_node_trigger();
create trigger learn_talk_node after delete on horsegpt.learn_talk for each row execute function core.sync_node_trigger();
create trigger learn_reviews_node after delete on horsegpt.learn_reviews for each row execute function core.sync_node_trigger();
create trigger learn_handouts_node after delete on horsegpt.learn_handouts for each row execute function core.sync_node_trigger();
create trigger learn_programs_node after delete on horsegpt.learn_programs for each row execute function core.sync_node_trigger();
create trigger learn_certificates_node after delete on horsegpt.learn_certificates for each row execute function core.sync_node_trigger();
create trigger learn_decks_node after delete on horsegpt.learn_decks for each row execute function core.sync_node_trigger();
create trigger learn_cards_node after delete on horsegpt.learn_cards for each row execute function core.sync_node_trigger();
create trigger learn_recall_node after delete on horsegpt.learn_recall for each row execute function core.sync_node_trigger();
create trigger learn_habits_node after delete on horsegpt.learn_habits for each row execute function core.sync_node_trigger();
create trigger learn_days_node after delete on horsegpt.learn_days for each row execute function core.sync_node_trigger();
create trigger learn_paths_node after delete on horsegpt.learn_paths for each row execute function core.sync_node_trigger();
create trigger learn_path_courses_node after delete on horsegpt.learn_path_courses for each row execute function core.sync_node_trigger();
create trigger learn_credentials_node after delete on horsegpt.learn_credentials for each row execute function core.sync_node_trigger();
create trigger learn_assignments_node after delete on horsegpt.learn_assignments for each row execute function core.sync_node_trigger();
create trigger learn_live_node after delete on horsegpt.learn_live for each row execute function core.sync_node_trigger();
create trigger learn_live_seats_node after delete on horsegpt.learn_live_seats for each row execute function core.sync_node_trigger();
create trigger learn_reports_node after delete on horsegpt.learn_reports for each row execute function core.sync_node_trigger();
