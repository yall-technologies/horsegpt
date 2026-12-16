-- HorseGPT Wave 5: Learn (2026-12-17). Courses and lessons, progress, quizzes, the horse-words glossary, a pattern
-- library with practise mode, a video library, audio lessons and coach voice notes ("arena intercom" v1).
-- Target: Supabase project "HorseGPT APP", schema horsegpt only, plus one new PRIVATE storage bucket (learn-media).
-- Nothing here touches fleet_ops, mail or public. Reuses horsegpt.glossary_terms (adds a topic column).
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   * Courses have lessons. Members open lessons, mark them done and see how far along they are. "Continue where you
--     left off" uses the last lesson they opened. Six original HorseGPT courses are included, each with a 5-question quiz.
--   * Quizzes: questions with 2 to 5 answers. The right answers are never sent to the phone before you answer; scoring
--     happens in the database and every try is saved for that member only. There is also a horse-words quiz.
--   * Glossary: 150+ horse words in our own words, each with a topic (barrel, roping, dressage, health, colors ...).
--   * Patterns: members (and editors) add a pattern or test with the official link, their own steps, and optionally
--     their own copy of the official sheet. That copy is PRIVATE to them (we never copy official test text). A diagram
--     they drew themselves can be shared. Practise mode reads the steps aloud one at a time (done in the browser).
--   * Videos: a YouTube or Vimeo link (played without tracking cookies) or an uploaded video file.
--   * Audio lessons: a lesson can carry an audio file; every lesson can also be read aloud by the browser for free.
--   * Voice notes: a coach records a short voice note for a rider, who plays it in the arena with big buttons.
--     Same rule as messages: riders under 18 only get notes from people they follow or share a team with.
--     Live two-way intercom is NOT part of this.
--   * Anything a member makes starts private (only them, plus their farm team if they pick one). They can ask for it
--     to be shared; a HorseGPT admin checks it and publishes it to everyone. Changing a published item sends it back
--     for a check. No comments or reviews on learning items (kept simple and safe for young riders).
--   * Blocked members never see each other's items; frozen or banned members' items disappear; daily limits stop spam.
--
-- UNDO (run as the database owner; removes everything this file adds)
--   drop policy if exists horsegpt_learn_media_select on storage.objects;
--   drop policy if exists horsegpt_learn_media_insert on storage.objects;
--   drop policy if exists horsegpt_learn_media_update on storage.objects;
--   drop policy if exists horsegpt_learn_media_delete on storage.objects;
--   delete from storage.objects where bucket_id = 'learn-media'; delete from storage.buckets where id = 'learn-media';
--   drop table if exists horsegpt.learn_voice_notes, horsegpt.learn_quiz_attempts, horsegpt.learn_quiz_questions,
--     horsegpt.learn_quizzes, horsegpt.learn_progress, horsegpt.learn_lessons, horsegpt.learn_videos,
--     horsegpt.learn_patterns, horsegpt.learn_courses cascade;
--   drop function if exists horsegpt.learn_item_visible(uuid, uuid, text, timestamptz), horsegpt.learn_course_visible(uuid),
--     horsegpt.learn_course_editable(uuid), horsegpt.learn_quiz_visible(uuid), horsegpt.learn_author_name(uuid),
--     horsegpt.learn_steps_ok(text[]), horsegpt.learn_choices_ok(text[]), horsegpt.learn_guard(),
--     horsegpt.learn_lesson_guard(), horsegpt.learn_lesson_after(), horsegpt.learn_file_ok(text),
--     horsegpt.learn_courses_list(text), horsegpt.learn_continue(int), horsegpt.learn_course_get(text),
--     horsegpt.learn_lessons_list(uuid), horsegpt.learn_lesson_get(text, text), horsegpt.learn_progress_set(uuid, boolean),
--     horsegpt.learn_quiz_get(uuid), horsegpt.learn_quiz_submit(uuid, int[]), horsegpt.learn_attempt_get(uuid),
--     horsegpt.learn_question_add(uuid, text, text[], int, text), horsegpt.learn_question_delete(uuid),
--     horsegpt.learn_questions_for_editor(uuid), horsegpt.glossary_search(text, text, text, int),
--     horsegpt.learn_patterns_list(text), horsegpt.learn_pattern_get(uuid), horsegpt.learn_videos_list(text),
--     horsegpt.learn_video_get(uuid), horsegpt.learn_voice_list(), horsegpt.learn_voice_send(bigint, text, text, int),
--     horsegpt.learn_voice_played(uuid), horsegpt.learn_review_queue(), horsegpt.learn_admin_set(text, uuid, text) cascade;
--   delete from horsegpt.glossary_terms where created_at >= '2026-12-17' ;  -- only if the seeded words must go
--   alter table horsegpt.glossary_terms drop column if exists topic;

-- ===========================================================================
-- 1. TABLES
-- ===========================================================================
create table horsegpt.learn_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 400),
  topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining', 'cutting', 'dressage', 'jumping',
    'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general')),
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  -- null = an original HorseGPT course (added by the database owner)
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  sort int not null default 100 check (sort between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_courses_author_idx on horsegpt.learn_courses (author_id, created_at desc);
create index learn_courses_barn_idx on horsegpt.learn_courses (barn_id) where barn_id is not null;
create index learn_courses_status_idx on horsegpt.learn_courses (status, sort);
create index learn_courses_published_by_idx on horsegpt.learn_courses (published_by);
create index learn_courses_hidden_by_idx on horsegpt.learn_courses (hidden_by);

create table horsegpt.learn_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  position int not null check (position between 1 and 60),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  minutes int not null default 5 check (minutes between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  -- an audio lesson: a file in the learn-media bucket, in the course author's own folder
  audio_path text check (audio_path is null or (char_length(audio_path) <= 300 and audio_path !~ '\.\.')),
  -- an optional video for the lesson (YouTube / Vimeo only)
  video_provider text check (video_provider is null or video_provider in ('youtube', 'vimeo')),
  video_key text check (video_key is null or video_key ~ '^[A-Za-z0-9_-]{6,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, slug),
  constraint learn_lessons_video_pair check ((video_provider is null) = (video_key is null))
);
create index learn_lessons_course_idx on horsegpt.learn_lessons (course_id, position);
create index learn_lessons_audio_idx on horsegpt.learn_lessons (audio_path) where audio_path is not null;

create table horsegpt.learn_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id uuid not null references horsegpt.learn_lessons (id) on delete cascade,
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  opened_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (user_id, lesson_id)
);
create index learn_progress_course_idx on horsegpt.learn_progress (user_id, course_id);
create index learn_progress_opened_idx on horsegpt.learn_progress (user_id, opened_at desc);
create index learn_progress_lesson_idx on horsegpt.learn_progress (lesson_id);
create index learn_progress_course_fk_idx on horsegpt.learn_progress (course_id);

-- A quiz belongs to one course (course_id set) or is a HorseGPT quiz on its own (glossary quiz).
create table horsegpt.learn_quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid unique references horsegpt.learn_courses (id) on delete cascade,
  kind text not null default 'course' check (kind in ('course', 'glossary', 'general')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  summary text not null default '' check (char_length(summary) <= 400),
  created_at timestamptz not null default now(),
  constraint learn_quizzes_kind_course check ((kind = 'course') = (course_id is not null))
);

create or replace function horsegpt.learn_choices_ok(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p), 0) between 2 and 5
     and not exists (select 1 from unnest(p) c where c is null or char_length(btrim(c)) not between 1 and 160);
$$;

create table horsegpt.learn_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  position int not null check (position between 1 and 30),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 300),
  choices text[] not null check (horsegpt.learn_choices_ok(choices)),
  -- 0-based index of the right choice. Members cannot read this column; scoring happens in learn_quiz_submit.
  answer smallint not null check (answer >= 0 and answer < cardinality(choices)),
  explanation text not null default '' check (char_length(explanation) <= 400),
  created_at timestamptz not null default now(),
  unique (quiz_id, position)
);

create table horsegpt.learn_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  score int not null check (score >= 0),
  total int not null check (total between 0 and 30 and score <= total),
  answers smallint[] not null check (cardinality(answers) <= 30),
  created_at timestamptz not null default now()
);
create index learn_quiz_attempts_user_idx on horsegpt.learn_quiz_attempts (user_id, quiz_id, created_at desc);
create index learn_quiz_attempts_quiz_idx on horsegpt.learn_quiz_attempts (quiz_id);

create or replace function horsegpt.learn_steps_ok(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p), 0) <= 60
     and not exists (select 1 from unnest(p) s where s is null or char_length(btrim(s)) not between 1 and 300);
$$;

create table horsegpt.learn_patterns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  discipline text not null default 'other' check (discipline in ('barrel', 'pole_bending', 'reining', 'dressage',
    'horsemanship', 'showmanship', 'equitation', 'trail', 'western_riding', 'ranch_riding', 'jumping', 'eventing', 'other')),
  organization text check (organization is null or char_length(btrim(organization)) between 2 and 40),
  official_url text check (official_url is null or (official_url ~ '^https://[^ ]+$' and char_length(official_url) <= 500)),
  steps text[] not null default '{}' check (horsegpt.learn_steps_ok(steps)),
  notes text not null default '' check (char_length(notes) <= 2000),
  -- the member's own copy of the sheet or diagram (learn-media bucket, their own folder). Private unless file_shared
  -- (only for a diagram they made themselves; never an official test sheet).
  file_path text check (file_path is null or (char_length(file_path) <= 300 and file_path !~ '\.\.')),
  file_name text check (file_name is null or char_length(file_name) <= 120),
  file_shared boolean not null default false,
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_patterns_author_idx on horsegpt.learn_patterns (author_id, created_at desc);
create index learn_patterns_barn_idx on horsegpt.learn_patterns (barn_id) where barn_id is not null;
create index learn_patterns_status_idx on horsegpt.learn_patterns (status, discipline);
create index learn_patterns_file_idx on horsegpt.learn_patterns (file_path) where file_path is not null;
create index learn_patterns_published_by_idx on horsegpt.learn_patterns (published_by);
create index learn_patterns_hidden_by_idx on horsegpt.learn_patterns (hidden_by);

create table horsegpt.learn_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  about text not null default '' check (char_length(about) <= 600),
  topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining', 'cutting', 'dressage', 'jumping',
    'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general')),
  provider text not null check (provider in ('youtube', 'vimeo', 'file')),
  video_key text check (video_key is null or (video_key ~ '^[A-Za-z0-9_-]{11}$' or video_key ~ '^[0-9]{6,12}$')),
  file_path text check (file_path is null or (char_length(file_path) <= 300 and file_path !~ '\.\.')),
  course_id uuid references horsegpt.learn_courses (id) on delete set null,
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published')),
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learn_videos_source check (
    (provider = 'file' and file_path is not null and video_key is null)
    or (provider = 'youtube' and video_key ~ '^[A-Za-z0-9_-]{11}$' and file_path is null)
    or (provider = 'vimeo' and video_key ~ '^[0-9]{6,12}$' and file_path is null))
);
create index learn_videos_author_idx on horsegpt.learn_videos (author_id, created_at desc);
create index learn_videos_barn_idx on horsegpt.learn_videos (barn_id) where barn_id is not null;
create index learn_videos_status_idx on horsegpt.learn_videos (status, topic);
create index learn_videos_course_idx on horsegpt.learn_videos (course_id) where course_id is not null;
create index learn_videos_file_idx on horsegpt.learn_videos (file_path) where file_path is not null;
create index learn_videos_published_by_idx on horsegpt.learn_videos (published_by);
create index learn_videos_hidden_by_idx on horsegpt.learn_videos (hidden_by);

-- Coach voice notes ("arena intercom" v1: recorded, not live).
create table horsegpt.learn_voice_notes (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Voice note' check (char_length(btrim(title)) between 1 and 120),
  file_path text not null check (char_length(file_path) <= 300 and file_path !~ '\.\.'),
  seconds int not null check (seconds between 1 and 600),
  created_at timestamptz not null default now(),
  played_at timestamptz,
  constraint learn_voice_notes_not_self check (coach_id <> rider_id)
);
create index learn_voice_notes_rider_idx on horsegpt.learn_voice_notes (rider_id, created_at desc);
create index learn_voice_notes_coach_idx on horsegpt.learn_voice_notes (coach_id, created_at desc);
create index learn_voice_notes_file_idx on horsegpt.learn_voice_notes (file_path);

-- Glossary: one topic per word (reuses the existing table).
alter table horsegpt.glossary_terms
  add column if not exists topic text not null default 'general' check (topic in ('barrel', 'roping', 'reining',
    'cutting', 'dressage', 'jumping', 'racing', 'breeding', 'health', 'care', 'tack', 'colors', 'showing', 'safety', 'general'));
create index if not exists glossary_terms_topic_idx on horsegpt.glossary_terms (topic, lower(term));

-- ===========================================================================
-- 2. WHO-CAN-SEE-WHAT helpers
-- ===========================================================================
-- An item (course, pattern or video) is visible to: admins; its author; and, when not hidden and the author is
-- active and not blocked either way, everyone (published) or the farm team it was shared with.
create or replace function horsegpt.learn_item_visible(p_author uuid, p_barn uuid, p_status text, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or (p_author is not null and p_author = (select auth.uid()))
    or (p_hidden is null
        and (p_author is null or (horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)))
        and (p_status = 'published'
             or (p_barn is not null and (horsegpt.barn_can(p_barn, 'any') or horsegpt.is_team_member(p_barn))))));
$$;

create or replace function horsegpt.learn_course_visible(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select horsegpt.learn_item_visible(c.author_id, c.barn_id, c.status, c.hidden_at)
                   from horsegpt.learn_courses c where c.id = p_course), false);
$$;

create or replace function horsegpt.learn_course_editable(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_courses c where c.id = p_course and c.author_id = (select auth.uid())));
$$;

create or replace function horsegpt.learn_quiz_visible(p_quiz uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select case when q.course_id is null then horsegpt.is_member() else horsegpt.learn_course_visible(q.course_id) end
                   from horsegpt.learn_quizzes q where q.id = p_quiz), false);
$$;

-- The name shown on a member's item. Young riders' names are never shown.
create or replace function horsegpt.learn_author_name(p_author uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_author is null then 'HorseGPT'
              when horsegpt.is_minor_account(p_author) then 'A HorseGPT member'
              else coalesce(horsegpt.display_name(p_author), 'A HorseGPT member') end;
$$;

-- ===========================================================================
-- 3. GUARDS (who may set which fields, daily limits, own-folder files, slugs)
-- ===========================================================================
create or replace function horsegpt.learn_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := horsegpt.is_admin();
  v_count int;
  v_base text;
  v_path text;
begin
  -- the database owner / server (seed content): no member rules
  if v_uid is null then
    if tg_op = 'UPDATE' then new.updated_at := now(); end if;
    if tg_table_name = 'learn_courses' then
      if new.slug is null then
        new.slug := trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g'));
      end if;
    end if;
    return new;
  end if;
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;

  if tg_op = 'INSERT' then
    if not v_admin then
      if new.author_id is distinct from v_uid then raise exception 'HG_AUTHOR: you can only add items as yourself' using errcode = '42501'; end if;
      if new.status = 'published' or new.published_at is not null or new.published_by is not null then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      execute format('select count(*) from horsegpt.%I t where t.author_id = $1 and t.created_at > now() - interval ''1 day''',
                     tg_table_name) into v_count using v_uid;
      if v_count >= 20 then raise exception 'HG_RATE_LIMIT: 20 a day; try again tomorrow' using errcode = '54000'; end if;
    else
      new.author_id := coalesce(new.author_id, v_uid);
      if new.status = 'published' then new.published_at := now(); new.published_by := v_uid; end if;
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if tg_table_name = 'learn_courses' then
      v_base := left(trim(both '-' from regexp_replace(lower(coalesce(nullif(new.slug, ''), new.title)), '[^a-z0-9]+', '-', 'g')), 60);
      v_base := trim(both '-' from v_base);
      if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'course' else '-course' end; end if;
      new.slug := v_base;
      if exists (select 1 from horsegpt.learn_courses c where c.slug = v_base) then
        new.slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
      end if;
    end if;
  else
    if not v_admin then
      if new.author_id is distinct from old.author_id or new.published_at is distinct from old.published_at
         or new.published_by is distinct from old.published_by or new.hidden_at is distinct from old.hidden_at
         or new.hidden_by is distinct from old.hidden_by or new.created_at is distinct from old.created_at then
        raise exception 'That field cannot be changed' using errcode = '42501';
      end if;
      if new.status = 'published' and old.status <> 'published' then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      -- any change by the author to a published item sends it back for a check
      if old.status = 'published' and new.status = 'published' then new.status := 'submitted'; end if;
    else
      if new.status = 'published' and old.status <> 'published' then new.published_at := now(); new.published_by := v_uid; end if;
      if new.status <> 'published' and old.status = 'published' then new.published_at := null; new.published_by := null; end if;
    end if;
    new.updated_at := now();
  end if;

  if new.barn_id is not null and (tg_op = 'INSERT' or new.barn_id is distinct from old.barn_id)
     and not (horsegpt.barn_can(new.barn_id, 'any') or horsegpt.is_team_member(new.barn_id)) then
    raise exception 'HG_TEAM: you can only share with a farm or team you are on' using errcode = '42501';
  end if;
  -- files must be in the author's own folder (so nobody can point at someone else's private file)
  if tg_table_name in ('learn_patterns', 'learn_videos') then
    v_path := new.file_path;
    if v_path is not null and (tg_op = 'INSERT' or v_path is distinct from old.file_path)
       and split_part(v_path, '/', 1) <> coalesce(new.author_id, v_uid)::text then
      raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger learn_courses_guard before insert or update on horsegpt.learn_courses
  for each row execute function horsegpt.learn_guard();
create trigger learn_patterns_guard before insert or update on horsegpt.learn_patterns
  for each row execute function horsegpt.learn_guard();
create trigger learn_videos_guard before insert or update on horsegpt.learn_videos
  for each row execute function horsegpt.learn_guard();

create or replace function horsegpt.learn_lesson_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_author uuid; v_count int; v_base text;
begin
  if tg_op = 'UPDATE' then
    if new.course_id <> old.course_id then raise exception 'A lesson cannot move to another course' using errcode = '42501'; end if;
    new.updated_at := now();
  end if;
  if tg_op = 'INSERT' then
    if new.position is null then
      select coalesce(max(l.position), 0) + 1 into new.position from horsegpt.learn_lessons l where l.course_id = new.course_id;
    end if;
    if (select count(*) from horsegpt.learn_lessons l where l.course_id = new.course_id) >= 60 then
      raise exception 'HG_LESSON_LIMIT: a course can have up to 60 lessons' using errcode = '54000';
    end if;
  end if;
  if new.slug is null or (tg_op = 'UPDATE' and new.title is distinct from old.title and new.slug = old.slug and v_uid is not null) then
    v_base := left(trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g')), 60);
    v_base := trim(both '-' from v_base);
    if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'lesson' else '-lesson' end; end if;
    new.slug := v_base;
    if exists (select 1 from horsegpt.learn_lessons l where l.course_id = new.course_id and l.slug = v_base and l.id <> new.id) then
      new.slug := v_base || '-' || new.position;
    end if;
  end if;
  if v_uid is null then return new; end if;
  select c.author_id into v_author from horsegpt.learn_courses c where c.id = new.course_id;
  if tg_op = 'INSERT' and not horsegpt.is_admin() then
    select count(*) into v_count from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id
    where c.author_id = v_uid and l.created_at > now() - interval '1 day';
    if v_count >= 60 then raise exception 'HG_RATE_LIMIT: 60 lessons a day; try again tomorrow' using errcode = '54000'; end if;
  end if;
  if new.audio_path is not null and (tg_op = 'INSERT' or new.audio_path is distinct from old.audio_path)
     and split_part(new.audio_path, '/', 1) not in (v_uid::text, coalesce(v_author::text, '')) then
    raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger learn_lessons_guard before insert or update on horsegpt.learn_lessons
  for each row execute function horsegpt.learn_lesson_guard();

-- A member changing a published course's lessons sends the course back for a check.
create or replace function horsegpt.learn_lesson_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_course uuid := case when tg_op = 'DELETE' then old.course_id else new.course_id end;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published';
  end if;
  return null;
end $$;
create trigger learn_lessons_after after insert or update or delete on horsegpt.learn_lessons
  for each row execute function horsegpt.learn_lesson_after();

-- ===========================================================================
-- 4. ROW SECURITY
-- ===========================================================================
alter table horsegpt.learn_courses enable row level security;        alter table horsegpt.learn_courses force row level security;
alter table horsegpt.learn_lessons enable row level security;        alter table horsegpt.learn_lessons force row level security;
alter table horsegpt.learn_progress enable row level security;       alter table horsegpt.learn_progress force row level security;
alter table horsegpt.learn_quizzes enable row level security;        alter table horsegpt.learn_quizzes force row level security;
alter table horsegpt.learn_quiz_questions enable row level security; alter table horsegpt.learn_quiz_questions force row level security;
alter table horsegpt.learn_quiz_attempts enable row level security;  alter table horsegpt.learn_quiz_attempts force row level security;
alter table horsegpt.learn_patterns enable row level security;       alter table horsegpt.learn_patterns force row level security;
alter table horsegpt.learn_videos enable row level security;         alter table horsegpt.learn_videos force row level security;
alter table horsegpt.learn_voice_notes enable row level security;    alter table horsegpt.learn_voice_notes force row level security;

create policy learn_courses_select on horsegpt.learn_courses for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_courses_insert on horsegpt.learn_courses for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_courses_update on horsegpt.learn_courses for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_courses_delete on horsegpt.learn_courses for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_lessons_select on horsegpt.learn_lessons for select to authenticated
  using (horsegpt.learn_course_visible(course_id));
create policy learn_lessons_insert on horsegpt.learn_lessons for insert to authenticated
  with check (horsegpt.learn_course_editable(course_id));
create policy learn_lessons_update on horsegpt.learn_lessons for update to authenticated
  using (horsegpt.learn_course_editable(course_id)) with check (horsegpt.learn_course_editable(course_id));
create policy learn_lessons_delete on horsegpt.learn_lessons for delete to authenticated
  using (horsegpt.learn_course_editable(course_id));

create policy learn_progress_select on horsegpt.learn_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy learn_progress_delete on horsegpt.learn_progress for delete to authenticated
  using (user_id = (select auth.uid()));

create policy learn_quizzes_select on horsegpt.learn_quizzes for select to authenticated
  using (horsegpt.learn_quiz_visible(id));
create policy learn_quiz_questions_select on horsegpt.learn_quiz_questions for select to authenticated
  using (horsegpt.learn_quiz_visible(quiz_id));
create policy learn_quiz_attempts_select on horsegpt.learn_quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

create policy learn_patterns_select on horsegpt.learn_patterns for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_patterns_insert on horsegpt.learn_patterns for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_patterns_update on horsegpt.learn_patterns for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_patterns_delete on horsegpt.learn_patterns for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_videos_select on horsegpt.learn_videos for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
create policy learn_videos_insert on horsegpt.learn_videos for insert to authenticated
  with check (horsegpt.is_member() and author_id = (select auth.uid()));
create policy learn_videos_update on horsegpt.learn_videos for update to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin())
  with check ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());
create policy learn_videos_delete on horsegpt.learn_videos for delete to authenticated
  using ((author_id = (select auth.uid()) and horsegpt.is_member()) or horsegpt.is_admin());

create policy learn_voice_notes_select on horsegpt.learn_voice_notes for select to authenticated
  using (horsegpt.is_member() and (
    (coach_id = (select auth.uid()) and not horsegpt.blocked_either(rider_id))
    or (rider_id = (select auth.uid()) and not horsegpt.blocked_either(coach_id) and horsegpt.account_active(coach_id))));
create policy learn_voice_notes_delete on horsegpt.learn_voice_notes for delete to authenticated
  using (coach_id = (select auth.uid()) or rider_id = (select auth.uid()));

-- ===========================================================================
-- 5. FUNCTIONS members call (read functions run as the member, so the row rules above apply)
-- ===========================================================================
create or replace function horsegpt.learn_courses_list(p_topic text default null)
returns table (id uuid, slug text, title text, summary text, topic text, level text, status text, mine boolean,
               author_name text, lesson_count int, done_count int, minutes int, last_opened_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.title, c.summary, c.topic, c.level, c.status, c.author_id = (select auth.uid()),
         horsegpt.learn_author_name(c.author_id),
         (select count(*)::int from horsegpt.learn_lessons l where l.course_id = c.id),
         (select count(*)::int from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()) and p.done_at is not null),
         (select coalesce(sum(l.minutes), 0)::int from horsegpt.learn_lessons l where l.course_id = c.id),
         (select max(p.opened_at) from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()))
  from horsegpt.learn_courses c
  where (p_topic is null or c.topic = p_topic)
  order by (c.author_id is null) desc, c.status = 'published' desc, c.sort, c.created_at desc
  limit 300;
$$;

-- Courses started and not finished, newest first, with the next lesson to open.
create or replace function horsegpt.learn_continue(p_limit int default 3)
returns table (course_slug text, course_title text, lesson_slug text, lesson_title text, lesson_position int,
               lesson_count int, done_count int, opened_at timestamptz)
language sql stable set search_path = '' as $$
  with mine as (
    select p.course_id, max(p.opened_at) as opened_at, count(*) filter (where p.done_at is not null)::int as done
    from horsegpt.learn_progress p where p.user_id = (select auth.uid()) group by p.course_id),
  totals as (select l.course_id, count(*)::int as n from horsegpt.learn_lessons l group by l.course_id)
  select c.slug, c.title, nx.slug, nx.title, nx.position, t.n, m.done, m.opened_at
  from mine m
  join horsegpt.learn_courses c on c.id = m.course_id
  join totals t on t.course_id = c.id
  cross join lateral (
    select l.slug, l.title, l.position from horsegpt.learn_lessons l
    where l.course_id = c.id
      and not exists (select 1 from horsegpt.learn_progress p where p.lesson_id = l.id and p.user_id = (select auth.uid()) and p.done_at is not null)
    order by l.position, l.created_at limit 1) nx
  where m.done < t.n
  order by m.opened_at desc
  limit least(greatest(coalesce(p_limit, 3), 1), 20);
$$;

create or replace function horsegpt.learn_course_get(p_slug text)
returns table (id uuid, slug text, title text, summary text, topic text, level text, status text, mine boolean,
               can_edit boolean, author_name text, barn_id uuid, barn_name text, hidden boolean, quiz_id uuid,
               quiz_questions int, best_score int, best_total int, created_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.title, c.summary, c.topic, c.level, c.status, c.author_id = (select auth.uid()),
         horsegpt.learn_course_editable(c.id), horsegpt.learn_author_name(c.author_id), c.barn_id,
         (select p.name from horsegpt.profiles p where p.id = c.barn_id), c.hidden_at is not null,
         q.id, (select count(*)::int from horsegpt.learn_quiz_questions qq where qq.quiz_id = q.id),
         b.score, b.total, c.created_at
  from horsegpt.learn_courses c
  left join horsegpt.learn_quizzes q on q.course_id = c.id
  left join lateral (select a.score, a.total from horsegpt.learn_quiz_attempts a
                     where a.quiz_id = q.id and a.user_id = (select auth.uid())
                     order by a.score desc, a.created_at desc limit 1) b on true
  where c.slug = p_slug;
$$;

create or replace function horsegpt.learn_lessons_list(p_course uuid)
returns table (id uuid, slug text, "position" int, title text, minutes int, has_audio boolean, has_video boolean,
               done boolean, opened boolean)
language sql stable set search_path = '' as $$
  select l.id, l.slug, l.position, l.title, l.minutes, l.audio_path is not null, l.video_key is not null,
         coalesce(p.done_at is not null, false), p.lesson_id is not null
  from horsegpt.learn_lessons l
  left join horsegpt.learn_progress p on p.lesson_id = l.id and p.user_id = (select auth.uid())
  where l.course_id = p_course
  order by l.position, l.created_at;
$$;

create or replace function horsegpt.learn_lesson_get(p_course_slug text, p_lesson_slug text)
returns table (id uuid, course_id uuid, course_slug text, course_title text, slug text, "position" int, title text,
               minutes int, body text, audio_path text, video_provider text, video_key text, done boolean,
               lesson_number int, lesson_count int, prev_slug text, prev_title text, next_slug text, next_title text,
               can_edit boolean, quiz_id uuid)
language sql stable set search_path = '' as $$
  with c as (select c.id, c.slug, c.title from horsegpt.learn_courses c where c.slug = p_course_slug),
  ls as (select l.*, row_number() over (order by l.position, l.created_at)::int as n,
                lag(l.slug) over (order by l.position, l.created_at) as prev_slug,
                lag(l.title) over (order by l.position, l.created_at) as prev_title,
                lead(l.slug) over (order by l.position, l.created_at) as next_slug,
                lead(l.title) over (order by l.position, l.created_at) as next_title,
                count(*) over ()::int as total
         from horsegpt.learn_lessons l join c on c.id = l.course_id)
  select ls.id, c.id, c.slug, c.title, ls.slug, ls.position, ls.title, ls.minutes, ls.body, ls.audio_path,
         ls.video_provider, ls.video_key,
         exists (select 1 from horsegpt.learn_progress p where p.lesson_id = ls.id and p.user_id = (select auth.uid()) and p.done_at is not null),
         ls.n, ls.total, ls.prev_slug, ls.prev_title, ls.next_slug, ls.next_title,
         horsegpt.learn_course_editable(c.id), (select q.id from horsegpt.learn_quizzes q where q.course_id = c.id)
  from ls join c on true
  where ls.slug = p_lesson_slug;
$$;

-- Opened (p_done null), done (true) or not done (false). Only for lessons the member can see.
create or replace function horsegpt.learn_progress_set(p_lesson uuid, p_done boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_course uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select l.course_id into v_course from horsegpt.learn_lessons l where l.id = p_lesson;
  if v_course is null or not horsegpt.learn_course_visible(v_course) then
    raise exception 'HG_NOT_FOUND: that lesson is not available' using errcode = '42501';
  end if;
  insert into horsegpt.learn_progress as p (user_id, lesson_id, course_id, opened_at, done_at)
  values (v_uid, p_lesson, v_course, now(), case when p_done then now() end)
  on conflict (user_id, lesson_id) do update
    set opened_at = now(),
        done_at = case when p_done is null then p.done_at when p_done then coalesce(p.done_at, now()) else null end;
end $$;

create or replace function horsegpt.learn_quiz_get(p_quiz uuid)
returns table (id uuid, title text, summary text, kind text, course_slug text, course_title text, questions jsonb,
               best_score int, best_total int, attempts int)
language sql stable set search_path = '' as $$
  select q.id, q.title, q.summary, q.kind, c.slug, c.title,
         coalesce((select jsonb_agg(jsonb_build_object('id', qq.id, 'position', qq.position, 'prompt', qq.prompt, 'choices', qq.choices)
                                    order by qq.position)
                   from horsegpt.learn_quiz_questions qq where qq.quiz_id = q.id), '[]'::jsonb),
         b.score, b.total,
         (select count(*)::int from horsegpt.learn_quiz_attempts a where a.quiz_id = q.id and a.user_id = (select auth.uid()))
  from horsegpt.learn_quizzes q
  left join horsegpt.learn_courses c on c.id = q.course_id
  left join lateral (select a.score, a.total from horsegpt.learn_quiz_attempts a
                     where a.quiz_id = q.id and a.user_id = (select auth.uid())
                     order by a.score desc, a.created_at desc limit 1) b on true
  where q.id = p_quiz;
$$;

-- Score a try and save it. p_answers: the chosen answer per question in order (0-based; -1 = skipped).
create or replace function horsegpt.learn_quiz_submit(p_quiz uuid, p_answers int[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_total int; v_score int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if not horsegpt.learn_quiz_visible(p_quiz) then raise exception 'HG_NOT_FOUND: that quiz is not available' using errcode = '42501'; end if;
  if coalesce(cardinality(p_answers), 0) > 30 then raise exception 'Too many answers' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_quiz_attempts a where a.user_id = v_uid and a.created_at > now() - interval '1 day') >= 300 then
    raise exception 'HG_RATE_LIMIT: 300 quiz tries a day; try again tomorrow' using errcode = '54000';
  end if;
  select count(*)::int, count(*) filter (where p_answers[q.n] = q.answer)::int into v_total, v_score
  from (select qq.answer, row_number() over (order by qq.position) as n
        from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz) q;
  if v_total = 0 then raise exception 'HG_EMPTY_QUIZ: this quiz has no questions yet' using errcode = '22023'; end if;
  insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, score, total, answers)
  values (v_uid, p_quiz, v_score, v_total,
          (select coalesce(array_agg(coalesce(p_answers[i], -1)::smallint order by i), '{}')
           from generate_series(1, v_total) i))
  returning id into v_id;
  return v_id;
end $$;

-- One of the member's own tries, with the right answers and explanations (only after answering).
create or replace function horsegpt.learn_attempt_get(p_attempt uuid)
returns table (quiz_id uuid, score int, total int, created_at timestamptz, results jsonb)
language sql stable security definer set search_path = '' as $$
  select a.quiz_id, a.score, a.total, a.created_at,
         coalesce((select jsonb_agg(jsonb_build_object('position', q.n, 'prompt', q.prompt, 'choices', q.choices,
                                      'chosen', a.answers[q.n], 'correct', q.answer, 'explanation', q.explanation) order by q.n)
                   from (select qq.prompt, qq.choices, qq.answer, qq.explanation, row_number() over (order by qq.position)::int as n
                         from horsegpt.learn_quiz_questions qq where qq.quiz_id = a.quiz_id) q), '[]'::jsonb)
  from horsegpt.learn_quiz_attempts a
  where a.id = p_attempt and a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Course authors add quiz questions (the course quiz is made on the first one).
create or replace function horsegpt.learn_question_add(p_course uuid, p_prompt text, p_choices text[], p_answer int,
  p_explanation text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_quiz uuid; v_id uuid; v_pos int; v_title text;
begin
  if not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: only the course author can add questions' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
       join horsegpt.learn_courses c on c.id = q.course_id
       where c.author_id = (select auth.uid()) and qq.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 questions a day; try again tomorrow' using errcode = '54000';
  end if;
  select q.id into v_quiz from horsegpt.learn_quizzes q where q.course_id = p_course;
  if v_quiz is null then
    select c.title into v_title from horsegpt.learn_courses c where c.id = p_course;
    insert into horsegpt.learn_quizzes (course_id, kind, title) values (p_course, 'course', left('Quiz: ' || v_title, 120))
    returning id into v_quiz;
  end if;
  select coalesce(max(qq.position), 0) + 1 into v_pos from horsegpt.learn_quiz_questions qq where qq.quiz_id = v_quiz;
  if v_pos > 20 then raise exception 'HG_QUESTION_LIMIT: a quiz can have up to 20 questions' using errcode = '54000'; end if;
  insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation)
  values (v_quiz, v_pos, btrim(p_prompt), (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality u(c, o)),
          p_answer, coalesce(btrim(p_explanation), ''))
  returning id into v_id;
  if not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = p_course and status = 'published';
  end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_question_delete(p_question uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_course uuid;
begin
  select q.course_id into v_course from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
  where qq.id = p_question;
  if v_course is null and not horsegpt.is_admin() then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_course is not null and not horsegpt.learn_course_editable(v_course) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  delete from horsegpt.learn_quiz_questions where id = p_question;
  if v_course is not null and not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published';
  end if;
end $$;

-- The course author's view of their questions, with answers.
create or replace function horsegpt.learn_questions_for_editor(p_course uuid)
returns table (id uuid, "position" int, prompt text, choices text[], answer int, explanation text)
language sql stable security definer set search_path = '' as $$
  select qq.id, qq.position, qq.prompt, qq.choices, qq.answer::int, qq.explanation
  from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
  where q.course_id = p_course and horsegpt.learn_course_editable(p_course)
  order by qq.position;
$$;

create or replace function horsegpt.glossary_search(p_q text default null, p_letter text default null,
  p_topic text default null, p_limit int default 400)
returns table (id uuid, term text, meaning text, topic text, source_url text)
language sql stable set search_path = '' as $$
  select g.id, g.term, g.meaning, g.topic, g.source_url
  from horsegpt.glossary_terms g
  where g.language = 'en'
    and (p_topic is null or g.topic = p_topic)
    and (p_letter is null or upper(left(g.term, 1)) = upper(left(p_letter, 1))
         or (p_letter = '#' and left(g.term, 1) !~ '^[A-Za-z]'))
    and (nullif(btrim(p_q), '') is null
         or g.term ilike '%' || btrim(p_q) || '%' or g.meaning ilike '%' || btrim(p_q) || '%')
  order by (nullif(btrim(p_q), '') is not null and lower(g.term) = lower(btrim(p_q))) desc,
           (nullif(btrim(p_q), '') is not null and g.term ilike btrim(p_q) || '%') desc,
           lower(g.term)
  limit least(greatest(coalesce(p_limit, 400), 1), 600);
$$;

create or replace function horsegpt.learn_patterns_list(p_discipline text default null)
returns table (id uuid, title text, discipline text, organization text, official_url text, step_count int, status text,
               mine boolean, author_name text, has_file boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.title, p.discipline, p.organization, p.official_url, cardinality(p.steps), p.status,
         p.author_id = (select auth.uid()), horsegpt.learn_author_name(p.author_id), p.file_path is not null, p.created_at
  from horsegpt.learn_patterns p
  where p_discipline is null or p.discipline = p_discipline
  order by (p.author_id = (select auth.uid())) desc, (p.author_id is null) desc, p.created_at desc
  limit 300;
$$;

-- The file path is only returned to people who may open it (the author, admins, or a shared own-made diagram).
create or replace function horsegpt.learn_pattern_get(p_id uuid)
returns table (id uuid, title text, discipline text, organization text, official_url text, steps text[], notes text,
               file_path text, file_name text, file_shared boolean, status text, mine boolean, author_name text,
               barn_id uuid, barn_name text, hidden boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.title, p.discipline, p.organization, p.official_url, p.steps, p.notes,
         case when p.author_id = (select auth.uid()) or p.file_shared or horsegpt.is_admin() then p.file_path end,
         case when p.author_id = (select auth.uid()) or p.file_shared or horsegpt.is_admin() then p.file_name end,
         p.file_shared, p.status, p.author_id = (select auth.uid()), horsegpt.learn_author_name(p.author_id),
         p.barn_id, (select pr.name from horsegpt.profiles pr where pr.id = p.barn_id), p.hidden_at is not null, p.created_at
  from horsegpt.learn_patterns p where p.id = p_id;
$$;

create or replace function horsegpt.learn_videos_list(p_topic text default null)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, status text, mine boolean,
               author_name text, course_slug text, course_title text, created_at timestamptz)
language sql stable set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider, v.video_key, v.status, v.author_id = (select auth.uid()),
         horsegpt.learn_author_name(v.author_id), c.slug, c.title, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id
  where p_topic is null or v.topic = p_topic
  order by (v.author_id = (select auth.uid())) desc, v.status = 'published' desc, v.created_at desc
  limit 300;
$$;

create or replace function horsegpt.learn_video_get(p_id uuid)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, file_path text, status text,
               mine boolean, author_name text, barn_id uuid, barn_name text, course_slug text, course_title text,
               hidden boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider, v.video_key, v.file_path, v.status,
         v.author_id = (select auth.uid()), horsegpt.learn_author_name(v.author_id), v.barn_id,
         (select pr.name from horsegpt.profiles pr where pr.id = v.barn_id), c.slug, c.title, v.hidden_at is not null, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id
  where v.id = p_id;
$$;

create or replace function horsegpt.learn_voice_list()
returns table (id uuid, direction text, other_name text, other_member_no bigint, title text, file_path text,
               seconds int, created_at timestamptz, played_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, case when n.rider_id = (select auth.uid()) then 'in' else 'out' end,
         horsegpt.learn_author_name(case when n.rider_id = (select auth.uid()) then n.coach_id else n.rider_id end),
         (select a.member_no from horsegpt.accounts a
          where a.user_id = case when n.rider_id = (select auth.uid()) then n.coach_id else n.rider_id end),
         n.title, n.file_path, n.seconds, n.created_at, n.played_at
  from horsegpt.learn_voice_notes n
  where horsegpt.is_member()
    and ((n.coach_id = (select auth.uid()) and not horsegpt.blocked_either(n.rider_id))
      or (n.rider_id = (select auth.uid()) and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)))
  order by n.created_at desc
  limit 200;
$$;

-- A coach sends a recorded voice note to a rider by member number. Same rules as direct messages.
create or replace function horsegpt.learn_voice_send(p_rider_no bigint, p_title text, p_path text, p_seconds int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.dm_can_message(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  if v_rule = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: riders under 18 only get notes from people they follow or share a team with' using errcode = '42501';
  end if;
  if v_rule <> 'ok' then raise exception 'HG_UNAVAILABLE: that member cannot get notes right now' using errcode = '42501'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text or p_path ~ '\.\.'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'learn-media' and o.name = p_path) then
    raise exception 'HG_FILE: record the note again' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.learn_voice_notes n where n.coach_id = v_uid and n.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_RATE_LIMIT: 50 voice notes a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.learn_voice_notes (coach_id, rider_id, title, file_path, seconds)
  values (v_uid, v_rider, coalesce(nullif(btrim(p_title), ''), 'Voice note'), p_path, p_seconds)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.learn_voice_played(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.learn_voice_notes set played_at = coalesce(played_at, now())
  where id = p_id and rider_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Admins: items members asked to share with everyone.
create or replace function horsegpt.learn_review_queue()
returns table (kind text, id uuid, title text, author_name text, created_at timestamptz, link text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    select 'course'::text, c.id, c.title, horsegpt.learn_author_name(c.author_id), c.updated_at, '/learn/courses/' || c.slug
    from horsegpt.learn_courses c where c.status = 'submitted' and c.hidden_at is null
    union all
    select 'pattern', p.id, p.title, horsegpt.learn_author_name(p.author_id), p.updated_at, '/learn/patterns/' || p.id
    from horsegpt.learn_patterns p where p.status = 'submitted' and p.hidden_at is null
    union all
    select 'video', v.id, v.title, horsegpt.learn_author_name(v.author_id), v.updated_at, '/learn/videos/' || v.id
    from horsegpt.learn_videos v where v.status = 'submitted' and v.hidden_at is null
    order by 5
    limit 200;
end $$;

-- Admins: publish, send back to the author (unpublish), hide or show an item.
create or replace function horsegpt.learn_admin_set(p_kind text, p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_table text := case p_kind when 'course' then 'learn_courses' when 'pattern' then 'learn_patterns'
                                     when 'video' then 'learn_videos' end;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if v_table is null or p_action not in ('publish', 'unpublish', 'hide', 'show') then
    raise exception 'Unknown item or action' using errcode = '22023';
  end if;
  if p_kind = 'pattern' and p_action = 'publish'
     and exists (select 1 from horsegpt.learn_patterns p where p.id = p_id and p.official_url is null and p.organization is not null) then
    raise exception 'HG_NEEDS_LINK: add the official link before publishing' using errcode = '22023';
  end if;
  execute format(case p_action
    when 'publish' then 'update horsegpt.%I set status = ''published'' where id = $1 and status <> ''published'''
    when 'unpublish' then 'update horsegpt.%I set status = ''draft'' where id = $1'
    when 'hide' then 'update horsegpt.%I set hidden_at = now(), hidden_by = $2 where id = $1'
    else 'update horsegpt.%I set hidden_at = null, hidden_by = null where id = $1' end, v_table)
  using p_id, (select auth.uid());
  insert into horsegpt.audit_log (actor, action, target_kind, target_id)
  values ((select auth.uid()), 'learn_' || p_action, 'learn_' || p_kind, p_id::text);
end $$;

-- Storage: may the signed-in member open this learn-media file?
create or replace function horsegpt.learn_file_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_lessons l where l.audio_path = p_name and horsegpt.learn_course_visible(l.course_id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name
               and horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at))
    or exists (select 1 from horsegpt.learn_patterns p where p.file_path = p_name and p.file_shared
               and horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at))
    or exists (select 1 from horsegpt.learn_voice_notes n where n.file_path = p_name and n.rider_id = (select auth.uid())
               and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)));
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('learn-media', 'learn-media', false, 209715200,
        array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav',
              'video/mp4', 'video/quicktime', 'video/webm', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy horsegpt_learn_media_select on storage.objects for select to authenticated
  using (bucket_id = 'learn-media'
         and (((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member()) or horsegpt.learn_file_ok(name)));
create policy horsegpt_learn_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_learn_media_update on storage.objects for update to authenticated
  using (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_learn_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'learn-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===========================================================================
-- 6. STARTER CONTENT: original HorseGPT courses, lessons and quizzes (our own words; general, no medical dosing).
--    Safe to run again: every insert skips rows that are already there.
-- ===========================================================================
insert into horsegpt.learn_courses (id, slug, title, summary, topic, level, status, published_at, sort) values
('a1e40000-0000-4000-8000-000000000001', 'barrel-racing-basics', 'Barrel racing basics',
 'The cloverleaf pattern, your position, rating and the pocket, slow work, and caring for a barrel horse.', 'barrel', 'beginner', 'published', now(), 10),
('a1e40000-0000-4000-8000-000000000002', 'reading-a-pedigree', 'Reading a pedigree',
 'How to read a horse''s family tree: sire, dam and damsire, registry papers, linebreeding, and what papers can''t tell you.', 'breeding', 'beginner', 'published', now(), 20),
('a1e40000-0000-4000-8000-000000000003', 'daily-health-check', 'Daily health check',
 'A five-minute check you can do every day: eating, drinking, manure, eyes, legs, feet, vital signs, and when to call the vet.', 'health', 'beginner', 'published', now(), 30),
('a1e40000-0000-4000-8000-000000000004', 'trailer-loading-and-hauling-safety', 'Trailer loading and hauling safety',
 'Checking the trailer, teaching a calm load, tying and doors, driving with horses, and long hauls.', 'safety', 'beginner', 'published', now(), 40),
('a1e40000-0000-4000-8000-000000000005', 'feeding-basics', 'Feeding basics',
 'Forage first, water and salt, grain, changing feed safely, and reading body condition.', 'care', 'beginner', 'published', now(), 50),
('a1e40000-0000-4000-8000-000000000006', 'show-day-prep', 'Show day prep',
 'The week before, what to pack, checking in, warm-up ring manners, and taking care of your horse after your class.', 'showing', 'beginner', 'published', now(), 60)
on conflict do nothing;

insert into horsegpt.learn_lessons (id, course_id, position, slug, title, minutes, body) values
-- Barrel racing basics
('a1e40000-0000-4000-8200-000000000011', 'a1e40000-0000-4000-8000-000000000001', 1, 'the-cloverleaf-pattern', 'The cloverleaf pattern', 4, $b$Barrel racing is run on a pattern of three barrels set in a triangle. You ride around each barrel once, then run straight home. From above, your path looks like a three-leaf clover, which is why it is called the cloverleaf pattern.

You can start at either the right or the left barrel:

- **Right barrel first:** turn right around the first barrel, then cross over and turn left around the second, then turn left around the third barrel at the far end.
- **Left barrel first:** the mirror image. Turn left at the first barrel, then right at the second and right at the third.

After the third barrel you run straight down the middle of the arena and back across the timer line. The clock starts and stops when you cross that line, usually by breaking an electric-eye beam.

Two rules to know from the start. Going off pattern (for example, circling a barrel the wrong way) usually means no time. Knocking a barrel over usually adds a penalty, often five seconds. Each association writes its own rules, so read the rulebook for the races you enter.$b$),
('a1e40000-0000-4000-8200-000000000012', 'a1e40000-0000-4000-8000-000000000001', 2, 'your-position-in-the-saddle', 'Your position in the saddle', 4, $b$A balanced rider makes it easier for the horse to run and turn.

- **Sit deep and centered.** Keep your weight in the middle of the saddle, with your heels down and your legs under you, not pushed forward.
- **Look where you are going.** Your eyes lead your body. Look at the spot past the barrel where you want to finish the turn, not at the barrel itself.
- **Hold the horn in the turn.** Many riders hold the saddle horn with the outside hand during the turn so they stay square and don't pull the horse off balance.
- **Use your inside hand low and wide.** Guide the horse's nose around the turn without pulling it into the barrel.
- **Stay quiet up the alley and between barrels.** Let the horse run in a straight line; don't sway or kick every stride.

Ride the pattern slowly at first and check yourself: are you sitting square when you start each turn? Ask a trainer or a friend to video a slow run so you can see your position from the side.$b$),
('a1e40000-0000-4000-8200-000000000013', 'a1e40000-0000-4000-8000-000000000001', 3, 'rating-and-the-pocket', 'Rating and the pocket', 5, $b$Two words come up in every barrel lesson: **rate** and **pocket**.

**Rate** is when the horse gathers itself and shortens its stride before the turn. A horse that rates well slows down just enough to turn tight without stopping. A horse that doesn't rate runs past the barrel and has to come back for it, which costs time.

The **pocket** is the space you leave between your horse and the barrel as you start the turn. You aim for a spot a little to the side of the barrel, so the horse has room to bend around it. Too little room and you are more likely to knock the barrel. Too much and the turn is wide and slow.

How riders help a horse rate:

- Sit down in the saddle as you get close to the barrel.
- Say a quiet word, such as "whoa" or "easy", the same way every time.
- Pick up the inside rein just before the turn, then release when the horse is bending around.

Practice the pocket at a walk and trot first. Speed comes later, once the horse knows the shape of the turn.$b$),
('a1e40000-0000-4000-8200-000000000014', 'a1e40000-0000-4000-8000-000000000001', 4, 'slow-work-builds-fast-runs', 'Slow work builds fast runs', 4, $b$Most barrel training happens slowly. Running the pattern at full speed every ride makes many horses nervous and sloppy, and it is hard on their legs.

Good slow work includes:

- **Walking and trotting the pattern** so the horse learns each turn and stays soft in your hands.
- **Circles and bending** away from the barrels to keep the horse supple on both sides.
- **Stops and backing up** so the horse listens when you sit down.
- **Long trotting outside** to build fitness and wind without pounding on the pattern.

A common plan is to make most rides slow and save full runs for competitions and the odd tune-up. Every horse is different, so work with a trainer on how often your horse should run.

Keep notes about each ride: what you worked on, how the horse felt, and any problems. Over a few weeks the notes show you what helps your horse most.$b$),
('a1e40000-0000-4000-8200-000000000015', 'a1e40000-0000-4000-8000-000000000001', 5, 'caring-for-a-barrel-horse', 'Caring for a barrel horse', 4, $b$Barrel horses sprint, turn hard and haul a lot. A few habits help keep them sound and happy.

- **Warm up and cool down.** Walk and trot for several minutes before you lope or run, and walk until the horse's breathing is back to normal afterward.
- **Check legs every day.** Feel for heat, swelling or cuts, especially after a run. Know what your horse's legs feel like on a normal day.
- **Protect the legs.** Many riders use splint boots and bell boots when running. Make sure boots fit and are clean.
- **Keep up with the farrier.** Turning on hard ground is tough on feet. Ask your farrier how often your horse needs trimming or shoes.
- **Watch the ground.** Deep, hard or uneven arena ground raises the risk of injury.
- **Give days off.** Rest days and turnout help the body and mind.

If your horse suddenly runs worse, refuses a turn or seems sore, it may be pain, not attitude. Ask your vet to check before you push harder.$b$),

-- Reading a pedigree
('a1e40000-0000-4000-8200-000000000021', 'a1e40000-0000-4000-8000-000000000002', 1, 'what-a-pedigree-shows', 'What a pedigree shows', 4, $b$A pedigree is a horse's family tree. It shows the horse's parents, grandparents and older ancestors, usually going back three to five generations.

Most pedigrees are drawn sideways:

- The horse itself is on the left.
- The **sire** (father) is on the top branch.
- The **dam** (mother) is on the bottom branch.
- Each branch then splits again into that horse's own sire and dam.

So the top half of a pedigree is the sire's family, and the bottom half is the dam's family.

People read pedigrees to learn what a horse was bred to do. A horse whose family has many good cutting horses was likely bred for cutting. A horse with many racing ancestors was probably bred for speed.

In HorseGPT, open any horse and look at its pedigree. Tap a name to jump to that ancestor's own record.$b$),
('a1e40000-0000-4000-8200-000000000022', 'a1e40000-0000-4000-8000-000000000002', 2, 'sire-dam-and-damsire', 'Sire, dam and damsire', 4, $b$Three names on a pedigree get the most attention.

- **Sire:** the father. A stallion may have hundreds of foals, so there is often a lot of information about what his foals have done.
- **Dam:** the mother. A mare usually has far fewer foals, so each one says a lot about her.
- **Damsire** (also called the **broodmare sire**): the father of the dam. People pay attention to the damsire because some stallions are known for siring daughters who become very good mothers.

When someone says a horse is "by" a stallion, they mean the stallion is its sire. When they say a horse is "out of" a mare, they mean the mare is its dam. So "by Sample Stallion, out of Sample Mare" names both parents.

The **produce record** is the list of a mare's foals and what they did. A mare with several winning foals is often called a good producer.$b$),
('a1e40000-0000-4000-8200-000000000023', 'a1e40000-0000-4000-8000-000000000002', 3, 'names-numbers-and-registries', 'Names, numbers and registries', 4, $b$Breed registries keep the official records for their breed. In the US that includes groups such as the American Quarter Horse Association, the American Paint Horse Association and The Jockey Club for Thoroughbreds.

When a foal is registered, it gets:

- A **registered name**, often a mix of its parents' names. Registered names are usually limited in length and must be unique in that registry.
- A **registration number**.
- Recorded **color, markings, sex and foaling date**.

Around the barn a horse usually has a shorter **barn name**. "Rio" might be registered as something much longer.

Many registries count every horse's age from January 1, whatever its real birthday. So a foal born in May becomes a yearling the next January 1.

Always check names carefully. Two horses can have very similar names, and spelling matters when you look up records.$b$),
('a1e40000-0000-4000-8200-000000000024', 'a1e40000-0000-4000-8000-000000000002', 4, 'looking-for-patterns', 'Looking for patterns', 5, $b$Once you can read a pedigree, look for names that show up more than once.

**Linebreeding** means the same ancestor appears more than once in a horse's pedigree, usually a few generations back. Breeders do this to try to keep traits of a famous horse. When the same horse appears very close up (for example, as a grandparent on both sides), people call it **inbreeding**, which carries more risk of passing on problems.

Some useful questions:

- Which stallions appear on both the sire's side and the dam's side?
- Are there famous performers in the first two or three generations?
- Did the dam's other foals do well?

Some breeds also have known genetic conditions. For example, there are DNA tests for several conditions in stock horse breeds. If you are buying or breeding, ask the seller for test results and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000025', 'a1e40000-0000-4000-8000-000000000002', 5, 'what-a-pedigree-cant-tell-you', 'What a pedigree can''t tell you', 3, $b$A pedigree tells you what a horse was bred for. It does not tell you what the horse is like.

Things a pedigree can't show:

- Whether the horse is sound and healthy today.
- How it was trained and handled.
- Its temperament and whether it suits your riding.
- How it moves and whether its build suits your sport.

A horse with famous parents can be ordinary, and a horse with a plain pedigree can be a champion. Use the pedigree as one piece of the picture, together with the horse's own record, a vet check, and riding the horse yourself.

When HorseGPT shows facts about a horse, such as earnings or results, it shows where each fact came from. Tap the source to check it.$b$),

-- Daily health check
('a1e40000-0000-4000-8200-000000000031', 'a1e40000-0000-4000-8000-000000000003', 1, 'why-a-daily-check-matters', 'Why a daily check matters', 3, $b$Horses can't tell you when something is wrong, and some problems get worse quickly. A short check every day helps you notice changes early.

The most important thing is knowing what is **normal for your horse**. Every horse is a little different: how much it usually eats, how it stands, how its legs feel. Once you know normal, anything different stands out.

A good daily check takes about five minutes:

1. Look at the horse from a distance first. Is it standing and acting like usual?
2. Check feed, water and manure.
3. Look at the eyes, nose and coat.
4. Run your hands down each leg and pick out the feet.

Do the check at the same time every day, such as at feeding. Write down anything unusual with the date. You can keep these notes on your horse's record in HorseGPT and share them with your vet.$b$),
('a1e40000-0000-4000-8200-000000000032', 'a1e40000-0000-4000-8000-000000000003', 2, 'eating-drinking-and-manure', 'Eating, drinking and manure', 4, $b$What goes in and what comes out tells you a lot.

**Eating.** Did the horse finish its feed and hay like usual? A horse that leaves food it normally eats may be sick or in pain.

**Drinking.** Check that water is clean and that the level has gone down. An adult horse often drinks around 5 to 10 gallons a day, and more in hot weather or hard work. Learn how much your own horse usually drinks.

**Manure.** Look at the amount, shape and wetness. Healthy manure usually forms balls that break apart. Watch for:

- Much less manure than usual, or none.
- Very dry, hard balls.
- Watery diarrhea.

Less manure, together with not eating, pawing, rolling or looking at the belly, can be signs of colic. Colic can be serious. Call your vet right away if you see these signs.$b$),
('a1e40000-0000-4000-8200-000000000033', 'a1e40000-0000-4000-8000-000000000003', 3, 'eyes-nose-and-attitude', 'Eyes, nose and attitude', 3, $b$Next, look at the head and how the horse is acting.

- **Eyes:** should be clear and open. Watch for squinting, swelling, cloudiness or a lot of tearing. Eye problems can get worse fast, so call your vet if you see these.
- **Nose:** a small amount of clear discharge can be normal. Thick yellow or green discharge, a cough, or swelling under the jaw can mean infection.
- **Coat and skin:** look for cuts, bumps, bite marks, or patches of hair loss.
- **Attitude:** is the horse bright and interested, or dull and standing apart? A change in attitude is often the first sign that something is wrong.

If a horse has a fever, cough or nose discharge, keep it away from other horses until your vet says it is safe. Some infections spread easily between horses.$b$),
('a1e40000-0000-4000-8200-000000000034', 'a1e40000-0000-4000-8000-000000000003', 4, 'legs-and-feet', 'Legs and feet', 4, $b$Run your hand down each leg from the knee or hock to the hoof. Compare the left and right legs.

Feel for:

- **Heat** that wasn't there yesterday.
- **Swelling or puffiness**, especially around tendons and joints.
- **Cuts or scrapes**, which are easy to miss under mud.

Then pick up each foot and clean it out with a hoof pick, working from heel to toe. Look for:

- Stones or nails stuck in the sole.
- A bad smell or black, crumbly tissue in the grooves of the frog, which can be thrush.
- Loose or shifted shoes and cracks in the hoof wall.

You can also feel the **digital pulse** at the back of the fetlock. On a normal day it is faint. A strong, pounding pulse can mean pain in the foot, such as an abscess or laminitis. Ask your vet or farrier to show you where to feel it.

If the horse is lame (moving unevenly or limping), don't ride it. Call your vet.$b$),
('a1e40000-0000-4000-8200-000000000035', 'a1e40000-0000-4000-8000-000000000003', 5, 'vital-signs-learn-your-horses-normal', 'Vital signs: learn your horse''s normal', 5, $b$Vital signs are temperature, pulse and breathing rate. People often call them TPR. Learn your horse's normal numbers when it is calm and healthy, so you have something to compare with.

Rough ranges often given for a resting adult horse:

- **Temperature:** about 99 to 101 °F (37.2 to 38.3 °C), taken with a thermometer in the rectum.
- **Pulse:** about 28 to 44 beats a minute. Feel it under the jaw or listen with a stethoscope behind the left elbow.
- **Breathing:** about 10 to 24 breaths a minute. Watch the flank go in and out; one in-and-out is one breath.

Foals, very old horses, and horses that just worked or are hot or excited can be different. Your vet can tell you what is normal for your horse.

Write the numbers down with the date. If your horse seems sick, take its vital signs before you call the vet. The numbers help your vet decide how urgent it is.$b$),
('a1e40000-0000-4000-8200-000000000036', 'a1e40000-0000-4000-8000-000000000003', 6, 'when-to-call-the-vet', 'When to call the vet', 3, $b$When in doubt, call. Vets would rather hear from you early than too late.

Call your vet right away for:

- Signs of colic: pawing, rolling, looking at the belly, sweating, not eating, little or no manure.
- Sudden lameness or not wanting to put weight on a leg.
- A deep cut, a cut near a joint, or bleeding that won't stop.
- Eye injuries or a swollen, squinting eye.
- Trouble breathing, or food and saliva coming out of the nose (possible choke).
- A high temperature, or a horse that is very dull or won't get up.

While you wait, keep the horse somewhere safe and quiet, write down what you saw and when, and take vital signs if you can do it safely. Don't give any medicine unless your vet tells you to.

Save your vet's phone number in your phone and on the barn wall. HorseGPT can store your vet and farrier on your horse's record.$b$),

-- Trailer loading and hauling safety
('a1e40000-0000-4000-8200-000000000041', 'a1e40000-0000-4000-8000-000000000004', 1, 'before-you-load-trailer-check', 'Before you load: trailer check', 4, $b$Check the trailer and truck before every trip, even a short one.

- **Hitch:** the trailer is latched onto the ball or gooseneck and locked. Safety chains are attached (crossed under the tongue on a bumper-pull trailer).
- **Breakaway brake:** the cable is connected to the truck and the battery is charged.
- **Lights:** brake lights, turn signals and running lights all work.
- **Tires:** both truck and trailer tires have the right pressure and good tread. Carry a spare and a jack that fit the trailer.
- **Floor:** check under the mats now and then for soft or rotten boards or rust.
- **Inside:** no wasp nests, loose bolts or sharp edges. Hay net tied high enough that a horse can't get a leg in it.

Pack a kit with water, a bucket, a first-aid kit, a flashlight, extra halter and lead rope, and your horse's papers such as a current Coggins test and health certificate if you cross state lines.$b$),
('a1e40000-0000-4000-8200-000000000042', 'a1e40000-0000-4000-8000-000000000004', 2, 'teaching-a-calm-load', 'Teaching a calm load', 5, $b$Loading goes best when you teach it at home, with lots of time, before you ever need to go somewhere.

- **Groundwork first.** The horse should lead forward, stop and back up when asked, and move away from light pressure.
- **Make the trailer easy.** Park it on level ground, open it up so it is bright inside, and make sure it won't move.
- **Small steps.** Reward the horse for each try: sniffing the floor, one foot in, two feet in. Release pressure and let it rest when it tries.
- **Stay safe.** Never stand directly behind the horse, and never wrap the lead rope around your hand. Wear gloves and boots.
- **End on a good note.** Stop the session after a good try, even if the horse isn't all the way in yet.

Horses that load in a panic often had a bad trip before. If your horse is scared or dangerous to load, get help from an experienced trainer.$b$),
('a1e40000-0000-4000-8200-000000000043', 'a1e40000-0000-4000-8000-000000000004', 3, 'tying-dividers-and-doors', 'Tying, dividers and doors', 4, $b$The order you do things in the trailer matters.

**Loading (straight-load trailer):**

1. Lead the horse in.
2. Close the butt bar or rear door behind the horse first.
3. Then tie the head.

**Unloading:**

1. Untie the head first.
2. Then open the butt bar or door.

If a horse is tied and the back is open, it may pull back, find nothing behind it, panic and get hurt. Doing it in this order prevents that.

Tie with a quick-release knot or a breakaway tie, at about the height of the horse's withers, long enough that it can balance but not turn around or get its head under the divider.

In slant-load trailers, close the divider before tying, and untie before opening the divider. Always know where you will step if the horse moves suddenly.$b$),
('a1e40000-0000-4000-8200-000000000044', 'a1e40000-0000-4000-8000-000000000004', 4, 'on-the-road', 'On the road', 4, $b$Horses balance the whole trip, so drive as if you have a full glass of water on the dash.

- **Start and stop slowly.** Brake early and gently.
- **Take turns wide and slow.** The trailer cuts the corner more than the truck.
- **Leave extra space** to the vehicle in front. A loaded trailer needs much more distance to stop.
- **Watch the weather.** Horses get hot fast in a closed trailer. Open vents for airflow, but don't let horses hang their heads out of windows at speed.
- **Check on the horses** at every stop. Look for sweating, a shifted blanket, or a horse that is down or stuck.

Know your truck's towing limits and don't go over them. Your truck's manual lists the towing and hitch weights.

If you are a young rider, the adult driving is in charge. Remind them about the trailer check and make sure someone has the horse's papers.$b$),
('a1e40000-0000-4000-8200-000000000045', 'a1e40000-0000-4000-8000-000000000004', 5, 'long-hauls-and-arriving', 'Long hauls and arriving', 4, $b$Long trips are tiring for horses. Plan them like you would plan your own.

- **Stop every few hours** to check on the horses and offer water. Many horses drink less on the road, so offer water often.
- **Keep hay in front of them** to keep the gut moving, unless your vet says otherwise.
- **Don't unload on the side of the road** except in an emergency. A loose horse near traffic is very dangerous.
- **Plan overnight stops** at barns or fairgrounds that take travelling horses.

When you arrive:

- Let the horse walk and stretch.
- Check its legs and temperature. A fever after a long haul can be a sign of shipping fever, a lung infection. Call a vet if your horse has a fever, cough or is dull after a trip.
- Keep it away from strange horses' water buckets to lower the risk of picking up an infection.

HorseGPT can keep your haul plans and stops on the calendar so the whole team knows where you are.$b$),

-- Feeding basics
('a1e40000-0000-4000-8200-000000000051', 'a1e40000-0000-4000-8000-000000000005', 1, 'forage-first', 'Forage first', 4, $b$Horses are built to eat plants slowly for most of the day. Their stomach is small and their gut works best when food keeps moving through.

**Forage** means hay and pasture. It should be most of what a horse eats. A common rule of thumb is that horses eat roughly 1.5 to 2.5 percent of their body weight in feed each day, and most of that should be forage. Ask your vet or an equine nutritionist what is right for your horse.

Tips:

- Feed hay at least two or three times a day, or use a slow feeder so the horse can eat for longer.
- Look at your hay. Good hay smells sweet and has no mold, dust or weeds. Don't feed moldy hay.
- Weigh hay with a hanging scale once or twice so you know what a flake really weighs. Flakes vary a lot.
- Introduce lush spring pasture slowly. Too much rich grass too fast can cause colic or laminitis in some horses.$b$),
('a1e40000-0000-4000-8200-000000000052', 'a1e40000-0000-4000-8000-000000000005', 2, 'water-and-salt', 'Water and salt', 3, $b$Water is the most important nutrient. A horse needs clean, fresh water all the time.

- Clean buckets and troughs often. Algae, dead bugs and old feed make water less appealing.
- In winter, keep water from freezing. Horses often drink less when water is very cold, which raises the risk of impaction colic.
- In summer, and after hard work, horses can drink much more than usual.

**Salt** helps horses want to drink and replaces what they lose in sweat. Most horses should have a plain salt block or loose salt available. Horses that sweat a lot in hot weather or hard work may need more; ask your vet before adding electrolytes.

A simple check for drinking: note the water level at the same time each day. A sudden drop in how much your horse drinks is worth paying attention to.$b$),
('a1e40000-0000-4000-8200-000000000053', 'a1e40000-0000-4000-8000-000000000005', 3, 'grain-and-concentrates', 'Grain and concentrates', 4, $b$**Concentrates** are feeds like grain, pellets and textured feeds. They pack more energy into a small amount. Many horses that are in light work and on good hay don't need much, if any.

When a horse does get concentrates:

- **Feed by weight, not by scoop.** A scoop of one feed can weigh very different from a scoop of another. Weigh it once.
- **Split it into small meals.** Large grain meals can upset the gut.
- **Follow the label.** Commercial feeds list how much to feed for the horse's weight and work. Too little may not give the vitamins and minerals the feed is designed to supply.
- **Store feed safely.** Keep grain in a closed bin a horse can't get into. A horse that breaks in and eats a lot of grain is an emergency; call your vet right away.

A **ration balancer** is a small-serving feed that adds vitamins, minerals and protein without many calories. It can suit easy keepers. Ask your vet or nutritionist.$b$),
('a1e40000-0000-4000-8200-000000000054', 'a1e40000-0000-4000-8000-000000000005', 4, 'making-feed-changes', 'Making feed changes', 3, $b$The bacteria in a horse's gut need time to adjust to a new feed. Sudden changes can cause colic or diarrhea.

- **Change slowly**, usually over 7 to 10 days or longer. Mix a little of the new feed or hay with the old, and increase the new each day.
- **New hay counts too.** A new load of hay, even of the same type, can be different. Mix old and new for several days.
- **Keep a routine.** Horses do best with meals at about the same times each day.
- **Change one thing at a time** so you can tell what caused a change in your horse.

Write down each change with the date in your horse's feed plan. If your horse goes off its feed or has loose manure after a change, go back to the old feed and talk to your vet.$b$),
('a1e40000-0000-4000-8200-000000000055', 'a1e40000-0000-4000-8000-000000000005', 5, 'reading-body-condition', 'Reading body condition', 4, $b$**Body condition score** is a way to rate how much fat a horse carries. A widely used scale runs from 1 (very thin) to 9 (very fat). A score of about 5 is moderate: you can feel the ribs easily but not see them, and the back is flat.

Places to look and feel:

- **Ribs:** can you feel them with light pressure? Can you see them?
- **Behind the shoulder:** is there a fat pad?
- **Along the neck and crest:** is it hard and thick?
- **Tailhead and back:** is there a crease down the back, or bones sticking up?

Check every few weeks and write the score down. Winter coats can hide weight loss, so use your hands, not just your eyes. A weight tape is useful for tracking changes over time.

A horse that loses or gains weight without a reason should see the vet. Teeth, worms, pain and other health problems can all change weight.$b$),

-- Show day prep
('a1e40000-0000-4000-8200-000000000061', 'a1e40000-0000-4000-8000-000000000006', 1, 'the-week-before', 'The week before', 4, $b$Good shows start before you load the trailer.

- **Read the show bill or premium book.** Check the class list, times, entry deadlines and rules about dress and tack.
- **Enter on time** and keep the confirmation.
- **Paperwork:** make sure your horse has a current negative Coggins test and, if you cross state lines, a health certificate. Some shows need proof of vaccines. Bring your association membership cards.
- **Ride like normal.** Don't try to teach a big new skill the week of a show. Keep your horse fit and relaxed.
- **Bathe and clip** a day or two before, not the morning of, so the coat settles.
- **Plan the day:** what time you need to leave, where you'll park, and who is helping.

Put the show and every deadline on your HorseGPT calendar so the whole team gets reminders.$b$),
('a1e40000-0000-4000-8200-000000000062', 'a1e40000-0000-4000-8000-000000000006', 2, 'packing-list', 'Packing list', 3, $b$Pack the night before and check it off as you load.

**For the horse:** halter and lead rope (and a spare), saddle and pad, bridle, boots, hay, feed already weighed out, water buckets and water from home if your horse is picky, grooming kit, fly spray, a cooler or blanket for the weather, and a basic first-aid kit.

**For you:** show clothes, boots, helmet (and use it), gloves, number holder or pins, rain gear, sunscreen, snacks and water.

**Paperwork:** Coggins test, health certificate if needed, membership cards, entry confirmations, and your vet's phone number.

**Tools:** pitchfork and muck bucket if you have a stall, a hammer, zip ties, duct tape and a flashlight.

Keep a printed or saved copy of this list and add anything you forgot last time.$b$),
('a1e40000-0000-4000-8200-000000000063', 'a1e40000-0000-4000-8000-000000000006', 3, 'arriving-and-checking-in', 'Arriving and checking in', 3, $b$Get there early enough that nobody has to rush.

- **Park with room** to open the trailer and tie safely, away from traffic.
- **Unload calmly** and let your horse look around. Walk it around the grounds so it sees the new sights before you ride.
- **Check in at the show office:** confirm your entries, get your number, and ask about any schedule changes.
- **Find the important places:** warm-up arena, show arena, the in-gate, the bathroom and water.
- **Watch the order of go** or the posted schedule so you know when to start getting ready.

If anything is confusing, ask the show office. They answer the same questions all day and are usually glad to help.$b$),
('a1e40000-0000-4000-8200-000000000064', 'a1e40000-0000-4000-8000-000000000006', 4, 'warm-up-ring-manners', 'Warm-up ring manners', 4, $b$Warm-up arenas can be busy. A few shared rules keep everyone safe.

- **Pass left shoulder to left shoulder** when riding toward someone, unless the arena posts a different rule.
- **Slower horses stay toward the rail**, faster ones toward the inside, or as the arena posts.
- **Call out** when you need room, such as "rail" or "inside", and look before you turn or stop.
- **Leave a horse length** between you and the horse in front. A horse with a red ribbon in its tail may kick.
- **Don't stop in the middle of a path** to chat. Pull into the center or out of the way.
- **Follow the show staff.** Their instructions come first.

Be kind. Everyone in the warm-up is nervous about their own ride, including the riders who look calm.$b$),
('a1e40000-0000-4000-8200-000000000065', 'a1e40000-0000-4000-8000-000000000006', 5, 'after-your-class', 'After your class', 3, $b$However your run or class went, your horse comes first.

- **Cool down:** walk until breathing is normal. In hot weather, sponge or hose with water and keep walking.
- **Offer water and hay.**
- **Check legs and feet** for heat, swelling or cuts.
- **Untack and look** for rubs from the saddle or boots.

Then take care of the records:

- **Write down how it went:** what worked, what to practise, and your time or score.
- **Check results** when they are posted, and report any mistake to the show office quickly.
- **Add the result to HorseGPT** so it shows on your horse's record with the source.

Thank the show staff and volunteers. Shows run because people give their time.$b$)
on conflict do nothing;

insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000001', 'a1e40000-0000-4000-8000-000000000001', 'course', 'Quiz: Barrel racing basics', 'Five questions about the pattern, rating and caring for a barrel horse.'),
('a1e40000-0000-4000-8100-000000000002', 'a1e40000-0000-4000-8000-000000000002', 'course', 'Quiz: Reading a pedigree', 'Five questions about sires, dams and what papers tell you.'),
('a1e40000-0000-4000-8100-000000000003', 'a1e40000-0000-4000-8000-000000000003', 'course', 'Quiz: Daily health check', 'Five questions about checking your horse every day.'),
('a1e40000-0000-4000-8100-000000000004', 'a1e40000-0000-4000-8000-000000000004', 'course', 'Quiz: Trailer loading and hauling safety', 'Five questions about safe loading and hauling.'),
('a1e40000-0000-4000-8100-000000000005', 'a1e40000-0000-4000-8000-000000000005', 'course', 'Quiz: Feeding basics', 'Five questions about forage, water and feed changes.'),
('a1e40000-0000-4000-8100-000000000006', 'a1e40000-0000-4000-8000-000000000006', 'course', 'Quiz: Show day prep', 'Five questions about getting ready for a show.')
on conflict do nothing;
insert into horsegpt.learn_quizzes (id, course_id, kind, title, summary) values
('a1e40000-0000-4000-8100-000000000007', null, 'glossary', 'Horse words quiz', 'Eight questions about common horse words from the glossary.')
on conflict do nothing;

insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation) values
('a1e40000-0000-4000-8100-000000000001', 1, $q$How many barrels are in the standard barrel racing pattern?$q$, array['Two', 'Three', 'Four', 'Five'], 1, $q$The cloverleaf pattern uses three barrels set in a triangle.$q$),
('a1e40000-0000-4000-8100-000000000001', 2, $q$If you go to the right barrel first, which way do you turn at the second and third barrels?$q$, array['Right, then right', 'Left, then right', 'Left, then left', 'Right, then left'], 2, $q$Right barrel first means a right turn, then left at the second and left at the third.$q$),
('a1e40000-0000-4000-8100-000000000001', 3, $q$What does it mean when a horse "rates" before a barrel?$q$, array['It speeds up', 'It gathers itself and shortens its stride to turn', 'It stops and backs up', 'It changes leads in a straight line'], 1, $q$Rating means the horse gathers and shortens its stride just enough to turn.$q$),
('a1e40000-0000-4000-8100-000000000001', 4, $q$What is the "pocket"?$q$, array['A saddle bag', 'The space left between the horse and the barrel at the start of the turn', 'The gate into the arena', 'The penalty for a knocked barrel'], 1, $q$The pocket is the room you leave so the horse can bend around the barrel.$q$),
('a1e40000-0000-4000-8100-000000000001', 5, $q$Your barrel horse suddenly starts refusing turns. What is a good first step?$q$, array['Run it harder', 'Ask your vet to check for pain', 'Switch to a bigger bit', 'Stop feeding hay'], 1, $q$A change in performance can be pain. Have your vet check before you push harder.$q$),

('a1e40000-0000-4000-8100-000000000002', 1, $q$On a pedigree drawn sideways, where is the sire usually shown?$q$, array['On the top branch', 'On the bottom branch', 'In the middle', 'It is not shown'], 0, $q$The sire's family is the top half; the dam's family is the bottom half.$q$),
('a1e40000-0000-4000-8100-000000000002', 2, $q$What is a damsire?$q$, array['The dam''s mother', 'The father of the dam', 'A stallion''s first foal', 'A mare that has had many foals'], 1, $q$The damsire (broodmare sire) is the father of the horse's dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 3, $q$"By Sample Stallion, out of Sample Mare" means...$q$, array['Sample Mare is the sire', 'Sample Stallion is the sire and Sample Mare is the dam', 'Both are grandparents', 'The horse was sold by Sample Stallion''s owner'], 1, $q$"By" names the sire; "out of" names the dam.$q$),
('a1e40000-0000-4000-8100-000000000002', 4, $q$What does linebreeding mean?$q$, array['Breeding only gray horses', 'The same ancestor appears more than once in the pedigree', 'Registering a horse twice', 'Breeding two horses of different breeds'], 1, $q$Linebreeding repeats an ancestor, usually a few generations back.$q$),
('a1e40000-0000-4000-8100-000000000002', 5, $q$Which of these can a pedigree NOT tell you?$q$, array['Who the sire is', 'Who the damsire is', 'Whether the horse is sound today', 'Which ancestors appear twice'], 2, $q$A pedigree shows family, not the horse's health, training or soundness today.$q$),

('a1e40000-0000-4000-8100-000000000003', 1, $q$What is the most useful thing to learn for daily health checks?$q$, array['What is normal for your horse', 'The horse''s registration number', 'The price of feed', 'The show schedule'], 0, $q$Knowing your horse's normal makes changes easy to spot.$q$),
('a1e40000-0000-4000-8100-000000000003', 2, $q$Which group of signs can point to colic?$q$, array['Shiny coat and good appetite', 'Pawing, rolling, looking at the belly, and little manure', 'Clear eyes and normal manure', 'Eating faster than usual'], 1, $q$These are common colic signs. Call your vet right away.$q$),
('a1e40000-0000-4000-8100-000000000003', 3, $q$What does TPR stand for?$q$, array['Trot, pace, run', 'Temperature, pulse and respiration', 'Tack, pad and reins', 'Time per run'], 1, $q$TPR means the three basic vital signs: temperature, pulse and breathing (respiration).$q$),
('a1e40000-0000-4000-8100-000000000003', 4, $q$A strong, pounding digital pulse at the back of the fetlock can mean...$q$, array['The horse is happy', 'Pain in the foot, such as an abscess or laminitis', 'The horse needs more grain', 'Nothing at all'], 1, $q$A bounding digital pulse can be a sign of foot pain. Call your vet.$q$),
('a1e40000-0000-4000-8100-000000000003', 5, $q$Your horse has a fever and a runny nose. What should you do?$q$, array['Ride it to warm it up', 'Keep it away from other horses and call your vet', 'Give it any medicine you have', 'Wait a week and see'], 1, $q$Separate a sick horse to protect others, and call your vet. Don't give medicine unless your vet says to.$q$),

('a1e40000-0000-4000-8100-000000000004', 1, $q$In a straight-load trailer, what do you do first after the horse walks in?$q$, array['Tie the head', 'Close the butt bar or rear door', 'Start driving', 'Take off the halter'], 1, $q$Close the back first, then tie. That way a horse can't pull back out of an open trailer while tied.$q$),
('a1e40000-0000-4000-8100-000000000004', 2, $q$When unloading, what do you do first?$q$, array['Open the rear door', 'Untie the head', 'Lower the ramp', 'Remove the hay net'], 1, $q$Untie first, then open the back.$q$),
('a1e40000-0000-4000-8100-000000000004', 3, $q$What is the breakaway brake for?$q$, array['It stops the trailer if it comes loose from the truck', 'It makes the horn louder', 'It opens the doors', 'It locks the tack room'], 0, $q$If the trailer separates, the cable pulls and the breakaway brake stops the trailer.$q$),
('a1e40000-0000-4000-8100-000000000004', 4, $q$Which is the safest way to drive with horses?$q$, array['Brake hard at the last moment', 'Take corners fast to save time', 'Start, stop and turn slowly and leave extra space', 'Let horses hang their heads out of the windows'], 2, $q$Horses balance the whole trip. Smooth driving keeps them safe.$q$),
('a1e40000-0000-4000-8100-000000000004', 5, $q$Your horse has a fever after a long haul. What could it be?$q$, array['Normal after any trip; ignore it', 'Possibly shipping fever, so call a vet', 'A sign it needs more grain', 'A sign the trailer is too big'], 1, $q$A fever after hauling can be shipping fever, a lung infection. Call a vet.$q$),

('a1e40000-0000-4000-8100-000000000005', 1, $q$What should make up most of a horse's diet?$q$, array['Grain', 'Treats', 'Forage such as hay and pasture', 'Supplements'], 2, $q$Horses are built to eat forage for much of the day.$q$),
('a1e40000-0000-4000-8100-000000000005', 2, $q$How long should a feed change usually take?$q$, array['One meal', 'One day', 'About 7 to 10 days or longer', 'It doesn''t matter'], 2, $q$Change slowly so the gut can adjust.$q$),
('a1e40000-0000-4000-8100-000000000005', 3, $q$Why should you weigh feed instead of measuring by scoop?$q$, array['Scoops of different feeds can weigh very different amounts', 'Scales are required by law', 'Horses prefer weighed feed', 'Scoops are unsafe'], 0, $q$Feeding by weight is more accurate.$q$),
('a1e40000-0000-4000-8100-000000000005', 4, $q$On the common 1 to 9 body condition scale, about what score is moderate?$q$, array['1', '3', '5', '9'], 2, $q$Around 5 is moderate: ribs easy to feel but not seen.$q$),
('a1e40000-0000-4000-8100-000000000005', 5, $q$A horse broke into the feed room and ate a lot of grain. What do you do?$q$, array['Nothing, it will be fine', 'Call your vet right away', 'Give it extra grain tomorrow', 'Ride it hard to burn it off'], 1, $q$Eating a lot of grain at once is an emergency. Call your vet.$q$),

('a1e40000-0000-4000-8100-000000000006', 1, $q$Which paper do many shows and states ask for to show a horse tested negative for equine infectious anemia?$q$, array['A Coggins test', 'A bill of sale', 'A feed tag', 'A farrier receipt'], 0, $q$A Coggins test checks for equine infectious anemia (EIA).$q$),
('a1e40000-0000-4000-8100-000000000006', 2, $q$When is a good time to bathe and clip before a show?$q$, array['The morning of the show', 'A day or two before', 'A month before', 'Never'], 1, $q$A day or two before lets the coat settle.$q$),
('a1e40000-0000-4000-8100-000000000006', 3, $q$In a busy warm-up arena, riders coming toward each other usually pass...$q$, array['Right shoulder to right shoulder', 'Left shoulder to left shoulder', 'Nose to nose', 'However they like'], 1, $q$Left to left is the usual rule unless the arena posts a different one.$q$),
('a1e40000-0000-4000-8100-000000000006', 4, $q$What does a red ribbon in a horse's tail often warn?$q$, array['The horse is for sale', 'The horse may kick', 'The horse won its class', 'The horse is young'], 1, $q$A red ribbon in the tail is a common warning that the horse may kick. Give it room.$q$),
('a1e40000-0000-4000-8100-000000000006', 5, $q$What comes first after your class?$q$, array['Checking social media', 'Cooling down your horse and offering water', 'Loading the trailer right away', 'Entering another class'], 1, $q$Your horse comes first: cool down, water and a leg check.$q$),

('a1e40000-0000-4000-8100-000000000007', 1, $q$What is a horse's dam?$q$, array['Its father', 'Its mother', 'Its trainer', 'Its stall'], 1, $q$The dam is the mother; the sire is the father.$q$),
('a1e40000-0000-4000-8100-000000000007', 2, $q$How tall is one "hand"?$q$, array['2 inches', '4 inches', '6 inches', '12 inches'], 1, $q$One hand is four inches, measured at the withers.$q$),
('a1e40000-0000-4000-8100-000000000007', 3, $q$Which color is a brown body with a black mane, tail and lower legs?$q$, array['Chestnut', 'Palomino', 'Bay', 'Gray'], 2, $q$Bay horses have a brown body with black points.$q$),
('a1e40000-0000-4000-8100-000000000007', 4, $q$What is a gelding?$q$, array['A young female horse', 'A castrated male horse', 'A horse under one year', 'A breeding stallion'], 1, $q$A gelding is a castrated male horse.$q$),
('a1e40000-0000-4000-8100-000000000007', 5, $q$In reining, what is a spin?$q$, array['A fast circle around the arena', 'A turn in place around a nearly still hind foot', 'A jump over a pole', 'A sliding stop'], 1, $q$In a spin the horse turns around its inside hind (pivot) foot.$q$),
('a1e40000-0000-4000-8100-000000000007', 6, $q$What is the "near side" of a horse?$q$, array['Its left side', 'Its right side', 'Its front', 'Its back'], 0, $q$The near side is the horse's left; the off side is its right.$q$),
('a1e40000-0000-4000-8100-000000000007', 7, $q$What is a furlong?$q$, array['A type of saddle', 'An eighth of a mile', 'A young horse', 'A jumping fault'], 1, $q$A furlong is an eighth of a mile, about 201 meters.$q$),
('a1e40000-0000-4000-8100-000000000007', 8, $q$What is the frog?$q$, array['A V-shaped pad on the bottom of the hoof', 'A kind of bit', 'A dressage movement', 'A rodeo event'], 0, $q$The frog is the V-shaped, rubbery part of the sole.$q$)
on conflict do nothing;

-- Starter patterns: our own written steps, with links to the official organizations (never their text).
insert into horsegpt.learn_patterns (id, title, discipline, organization, official_url, steps, notes, status, published_at) values
('a1e40000-0000-4000-8300-000000000001', 'Cloverleaf barrel pattern (right barrel first)', 'barrel', 'NBHA', 'https://www.nbha.com/',
 array[
  'Walk in and line up straight for the first barrel, the one on your right.',
  'Cross the timer line and ride toward a spot a little to the left of the right barrel, leaving room for the pocket.',
  'Sit down and ask your horse to rate as you reach the barrel.',
  'Turn right around the first barrel in one smooth circle.',
  'Look across to the second barrel and ride straight to it.',
  'Turn left around the second barrel.',
  'Look up the arena and ride to the third barrel at the far end.',
  'Turn left around the third barrel.',
  'Ride straight home down the middle and back across the timer line.'],
 'The left-first pattern is the mirror image: left, then right, then right. Barrel placement and rules are set by each association; check its rulebook.',
 'published', now()),
('a1e40000-0000-4000-8300-000000000002', 'Figure-eight warm-up', 'other', null, null,
 array[
  'Pick two cones or markers about 20 to 30 strides apart.',
  'Walk a circle to the left around the first marker.',
  'Straighten for a few strides as you cross the middle.',
  'Change bend and walk a circle to the right around the second marker.',
  'Repeat at the walk until both circles are round and the same size.',
  'Move up to a trot and keep the same shape.',
  'At the lope, ask for a simple or flying lead change in the middle, only if your horse already knows how.',
  'Finish with a walk on a loose rein.'],
 'A HorseGPT warm-up exercise to help your horse bend both ways. Not an official pattern.',
 'published', now())
on conflict do nothing;

-- Horse words glossary: 242 words in our own words. source_url only where it is an organization's own home page.
insert into horsegpt.glossary_terms (term, meaning, topic, source_url) values
($g$Cloverleaf pattern$g$, $g$The three-barrel pattern used in barrel racing. Horse and rider circle each barrel once, making a shape like a three-leaf clover, then run home.$g$, 'barrel', $g$https://www.nbha.com/$g$),
($g$Pocket$g$, $g$The room a rider leaves between the horse and the barrel at the start of a turn, so the horse can bend around it without hitting it.$g$, 'barrel', null),
($g$Rate$g$, $g$When a horse gathers itself and shortens its stride before a turn instead of running past the barrel.$g$, 'barrel', null),
($g$Alley$g$, $g$The lane or gate area a horse runs through to enter the arena. Some horses get nervous or stall there.$g$, 'barrel', null),
($g$Timer line$g$, $g$The line, usually marked by electric-eye timers, where the clock starts and stops a timed run.$g$, 'barrel', null),
($g$Electric eye$g$, $g$A light-beam timer. When the horse breaks the beam at the timer line, the clock starts or stops.$g$, 'barrel', null),
($g$Knocked barrel$g$, $g$A barrel tipped over during a run. Under most barrel racing rules it adds a penalty, often five seconds.$g$, 'barrel', null),
($g$Broken pattern$g$, $g$Going off the set pattern, such as circling a barrel the wrong way. It usually means no time for that run.$g$, 'barrel', null),
($g$No time (NT)$g$, $g$A run that gets no time, usually because the pattern was broken or a rule was not followed.$g$, 'barrel', null),
($g$Divisions (1D, 2D, 3D, 4D)$g$, $g$A way to split one class into groups by time so more riders can place. 1D is the fastest group; each next group starts a set amount slower, often half a second.$g$, 'barrel', null),
($g$Exhibition run$g$, $g$A practice run in the show arena outside the timed competition, often offered before or after the race.$g$, 'barrel', null),
($g$Run home$g$, $g$The straight sprint from the last barrel back across the timer line.$g$, 'barrel', null),
($g$Drag$g$, $g$Smoothing the arena ground with a tractor and harrow between groups of runs, so the footing stays even and safe.$g$, 'barrel', null),
($g$Pole bending$g$, $g$A timed event where horse and rider weave in and out of a line of six poles and back again.$g$, 'barrel', null),
($g$Sidepot$g$, $g$An optional extra entry inside a class, paid and placed separately from the main class.$g$, 'barrel', null),
($g$Barrel horse$g$, $g$A horse trained and used for barrel racing, usually quick, handy and able to turn tight at speed.$g$, 'barrel', null),
($g$Header$g$, $g$In team roping, the roper who catches the steer's horns or head first and turns it.$g$, 'roping', null),
($g$Heeler$g$, $g$In team roping, the roper who catches the steer's hind feet after the header turns it.$g$, 'roping', null),
($g$Dally$g$, $g$Wrapping the rope around the saddle horn after a catch, instead of tying it on. Keep thumbs out of the way.$g$, 'roping', null),
($g$Tied on (hard and fast)$g$, $g$Roping with the rope tied to the saddle horn ahead of time, as in tie-down roping.$g$, 'roping', null),
($g$Tie-down roping$g$, $g$A timed event where the roper catches a calf, gets off, and ties three of its legs together.$g$, 'roping', null),
($g$Breakaway roping$g$, $g$A timed event where the rope is fastened to the horn with string. The clock stops when the calf pulls the rope free.$g$, 'roping', null),
($g$Barrier$g$, $g$A rope across the front of the roping box that gives the animal a head start. Breaking it early adds a penalty.$g$, 'roping', null),
($g$Roping box$g$, $g$The pen at the end of the chute where the roper's horse stands and waits before the run.$g$, 'roping', null),
($g$Chute$g$, $g$A narrow pen that holds cattle or other animals until they are let out for a run or ride.$g$, 'roping', null),
($g$Loop$g$, $g$The open circle of rope a roper swings and throws.$g$, 'roping', null),
($g$Piggin string$g$, $g$A short, thin rope used to tie a calf's legs in tie-down roping.$g$, 'roping', null),
($g$Horn wrap$g$, $g$Padding put around cattle horns to protect them during team roping.$g$, 'roping', null),
($g$Goat tying$g$, $g$A timed event where the rider runs to a staked goat, gets off, flanks it and ties three legs.$g$, 'roping', null),
($g$Steer wrestling$g$, $g$A rodeo event where a rider slides from a running horse onto a steer and brings it to the ground. Also called bulldogging.$g$, 'roping', null),
($g$Hazer$g$, $g$In steer wrestling, the rider on the other side who keeps the steer running straight.$g$, 'roping', null),
($g$Rodeo$g$, $g$A competition with events such as roping, barrel racing, steer wrestling and rough stock riding.$g$, 'roping', null),
($g$Sliding stop$g$, $g$A stop where the horse plants its hind feet and slides while its front legs keep moving.$g$, 'reining', null),
($g$Spin$g$, $g$A turn in place where the horse keeps its inside hind foot nearly still and moves its front end around it.$g$, 'reining', null),
($g$Rollback$g$, $g$A half turn over the hocks right after a stop, then going straight back the way the horse came.$g$, 'reining', null),
($g$Flying lead change$g$, $g$Switching which front and hind legs lead at the lope, in the air, without breaking gait.$g$, 'reining', null),
($g$Rundown$g$, $g$The straight run along the arena that builds speed before a sliding stop.$g$, 'reining', null),
($g$Back up$g$, $g$Moving the horse straight backward for a set distance, smoothly and willingly.$g$, 'reining', null),
($g$Hesitate$g$, $g$A pause where the horse stands quietly, showing it is calm and waiting for the next cue.$g$, 'reining', null),
($g$Slide plates$g$, $g$Wide, smooth hind shoes used on reining horses to help them slide on a stop. A farrier fits them.$g$, 'reining', null),
($g$Pivot foot$g$, $g$The inside hind foot a horse turns around in a spin.$g$, 'reining', null),
($g$Reining pattern$g$, $g$A set order of circles, lead changes, stops, spins and rollbacks. The official patterns are published by the reining association.$g$, 'reining', $g$https://nrha.com/$g$),
($g$Fan the circle$g$, $g$Changing speed within a circle, such as large fast circles and small slow circles, to show control.$g$, 'reining', null),
($g$Cutting$g$, $g$An event where horse and rider separate one cow from a herd and keep it from going back, with the horse doing much of the work.$g$, 'cutting', null),
($g$Herd holder$g$, $g$One of two helpers who keep the herd bunched at the back of the pen during a cutting run.$g$, 'cutting', null),
($g$Turnback rider$g$, $g$One of two helpers who keep the cut cow facing the cutter so it keeps working.$g$, 'cutting', null),
($g$Quit$g$, $g$When the rider signals the horse to stop working a cow, usually after the cow turns away or stops.$g$, 'cutting', null),
($g$Hot quit$g$, $g$Quitting a cow while it is still moving or facing the horse. It costs points.$g$, 'cutting', null),
($g$Deep cut$g$, $g$Riding well into the herd to bring out a cow from the back, which judges often reward.$g$, 'cutting', null),
($g$Working a cow$g$, $g$The horse moving with the cow, matching its moves, to keep it from returning to the herd.$g$, 'cutting', null),
($g$Loss of cattle$g$, $g$Letting the cut cow get back to the herd. It is a big penalty.$g$, 'cutting', null),
($g$Cow sense$g$, $g$A horse's natural feel for reading and moving cattle.$g$, 'cutting', null),
($g$Dressage test$g$, $g$A set ride of movements in a fixed order, scored by judges. Official tests are published by national federations and the FEI; HorseGPT links to them and never copies them.$g$, 'dressage', $g$https://www.usdf.org/$g$),
($g$Arena letters$g$, $g$Letters placed around a dressage arena that mark where movements start and end, such as A, K, E, H, C, M, B and F.$g$, 'dressage', null),
($g$Centerline$g$, $g$The line down the middle of the arena from A to C, where tests usually start and end.$g$, 'dressage', null),
($g$Collection$g$, $g$When a horse shortens its frame and carries more weight on its hindquarters, with shorter, more powerful steps.$g$, 'dressage', null),
($g$Extension$g$, $g$When a horse lengthens its stride and frame as much as it can while keeping the same rhythm.$g$, 'dressage', null),
($g$Half-halt$g$, $g$A quick, nearly invisible signal to rebalance the horse and get its attention before a change.$g$, 'dressage', null),
($g$Leg yield$g$, $g$A movement where the horse moves forward and sideways at the same time, away from the rider's leg.$g$, 'dressage', null),
($g$Shoulder-in$g$, $g$A movement where the horse's shoulders come in off the track while the hind legs stay on it, with a slight bend.$g$, 'dressage', null),
($g$Piaffe$g$, $g$A very collected, rhythmic trot almost in place.$g$, 'dressage', null),
($g$Passage$g$, $g$A very collected, elevated trot with a long moment of suspension between steps.$g$, 'dressage', null),
($g$Pirouette$g$, $g$A turn around the hind legs at the walk or canter, with the hind legs marking a small circle.$g$, 'dressage', null),
($g$Salute$g$, $g$The rider's greeting to the judge at the start and end of a dressage test.$g$, 'dressage', null),
($g$Free walk$g$, $g$A walk on a long or loose rein where the horse stretches its neck forward and down.$g$, 'dressage', null),
($g$On the bit$g$, $g$When a horse moves forward from behind and accepts a steady, soft contact on the reins.$g$, 'dressage', null),
($g$Collective marks$g$, $g$Overall scores at the end of a test for things like gaits, impulsion, submission and the rider.$g$, 'dressage', null),
($g$Impulsion$g$, $g$Energy that comes from the hindquarters and carries the horse forward with springy steps.$g$, 'dressage', null),
($g$Show jumping$g$, $g$Jumping a course of colored fences in an arena. Knockdowns, refusals and going over time cost faults.$g$, 'jumping', $g$https://www.fei.org/$g$),
($g$Hunter class$g$, $g$A class judged on the horse's style, manners and smoothness over fences.$g$, 'jumping', null),
($g$Equitation$g$, $g$A class judged on the rider's position, control and how well they ride the course.$g$, 'jumping', null),
($g$Oxer$g$, $g$A wide jump with two sets of rails, so the horse must jump both high and wide.$g$, 'jumping', null),
($g$Vertical$g$, $g$A jump with rails set straight up and down in one line, with no width.$g$, 'jumping', null),
($g$Combination$g$, $g$Two or three jumps in a row with only one or two strides between them.$g$, 'jumping', null),
($g$Refusal$g$, $g$When a horse stops in front of a jump instead of going over it.$g$, 'jumping', null),
($g$Run-out$g$, $g$When a horse goes around the side of a jump instead of over it.$g$, 'jumping', null),
($g$Jump-off$g$, $g$A shorter, timed round for riders who were tied after the first round.$g$, 'jumping', null),
($g$Faults$g$, $g$Penalty points in show jumping. A rail down usually counts four faults.$g$, 'jumping', null),
($g$Striding$g$, $g$The number of strides a horse takes between two jumps, which riders count when they walk the course.$g$, 'jumping', null),
($g$Cross-country$g$, $g$The eventing phase over solid outdoor jumps such as logs, banks, ditches and water.$g$, 'jumping', null),
($g$Eventing$g$, $g$A sport where the same horse and rider do dressage, cross-country and show jumping.$g$, 'jumping', null),
($g$Course walk$g$, $g$Walking the course on foot before riding it, to learn the route and count strides.$g$, 'jumping', null),
($g$Furlong$g$, $g$An eighth of a mile, about 201 meters. Many race lengths are given in furlongs.$g$, 'racing', null),
($g$Maiden$g$, $g$A horse that has not won a race yet. Maiden races are for these horses.$g$, 'racing', null),
($g$Claiming race$g$, $g$A race where each horse entered can be bought for a set price before the race.$g$, 'racing', null),
($g$Allowance race$g$, $g$A race with entry conditions, such as how many races a horse has won, set by the racing office.$g$, 'racing', null),
($g$Stakes race$g$, $g$A higher-level race, usually with a bigger purse and nomination or entry fees paid by owners.$g$, 'racing', null),
($g$Post position$g$, $g$The stall in the starting gate a horse starts from, usually drawn by lot.$g$, 'racing', null),
($g$Starting gate$g$, $g$A row of stalls with front doors that all open at once to start a race.$g$, 'racing', null),
($g$Silks$g$, $g$The colored shirt and cap a jockey wears, showing the owner's colors.$g$, 'racing', null),
($g$Jockey$g$, $g$The rider in a horse race.$g$, 'racing', null),
($g$Breeze$g$, $g$A fast, timed workout run without urging, often recorded and listed.$g$, 'racing', null),
($g$Handicap race$g$, $g$A race where horses carry different weights to try to even out their chances.$g$, 'racing', null),
($g$Thoroughbred$g$, $g$A breed known for speed over longer distances, used mostly for racing and also for jumping and eventing.$g$, 'racing', null),
($g$Quarter Horse racing$g$, $g$Short, straight sprint races, measured in yards, run by Quarter Horses.$g$, 'racing', null),
($g$Sire$g$, $g$A horse's father.$g$, 'breeding', null),
($g$Dam$g$, $g$A horse's mother.$g$, 'breeding', null),
($g$Damsire$g$, $g$The father of a horse's dam. Also called the broodmare sire.$g$, 'breeding', null),
($g$Broodmare$g$, $g$A mare kept for breeding.$g$, 'breeding', null),
($g$Stallion$g$, $g$A male horse that has not been castrated and can be used for breeding.$g$, 'breeding', null),
($g$Gelding$g$, $g$A castrated male horse. Geldings are often calmer and easier to keep with other horses.$g$, 'breeding', null),
($g$Mare$g$, $g$An adult female horse, usually four years old or older.$g$, 'breeding', null),
($g$Filly$g$, $g$A young female horse, usually under four years old.$g$, 'breeding', null),
($g$Colt$g$, $g$A young male horse that has not been castrated, usually under four years old.$g$, 'breeding', null),
($g$Foal$g$, $g$A baby horse, up to about one year old.$g$, 'breeding', null),
($g$Weanling$g$, $g$A foal that has been weaned from its mother and is not yet a year old.$g$, 'breeding', null),
($g$Yearling$g$, $g$A horse in its second year, between one and two years old.$g$, 'breeding', null),
($g$Pedigree$g$, $g$A family tree of a horse's ancestors, usually going back three to five generations.$g$, 'breeding', null),
($g$By and out of$g$, $g$"By" names a horse's sire and "out of" names its dam, as in by one stallion, out of one mare.$g$, 'breeding', null),
($g$Linebreeding$g$, $g$Breeding so the same ancestor appears more than once in a pedigree, usually a few generations back.$g$, 'breeding', null),
($g$Inbreeding$g$, $g$Breeding close relatives, so the same ancestor appears very near in the pedigree. It can raise the risk of inherited problems.$g$, 'breeding', null),
($g$Produce record$g$, $g$The list of a mare's foals and what each one did.$g$, 'breeding', null),
($g$Foaling date$g$, $g$The day a foal was born. Many registries add a year to every horse's age on January 1.$g$, 'breeding', null),
($g$Registration papers$g$, $g$The breed registry's record of a horse's registered name, number, parents, color, markings and owner.$g$, 'breeding', null),
($g$Barn name$g$, $g$The short everyday name a horse is called around the barn, different from its registered name.$g$, 'breeding', null),
($g$Artificial insemination (AI)$g$, $g$Breeding a mare with collected semen instead of a live cover.$g$, 'breeding', null),
($g$Live cover$g$, $g$Breeding where the stallion mates with the mare directly.$g$, 'breeding', null),
($g$Embryo transfer$g$, $g$Moving an embryo from a donor mare to a recipient mare who carries and raises the foal.$g$, 'breeding', null),
($g$Gestation$g$, $g$Pregnancy. A mare carries a foal for about eleven months.$g$, 'breeding', null),
($g$Stud fee$g$, $g$The price paid to breed a mare to a stallion.$g$, 'breeding', null),
($g$Futurity$g$, $g$A class for young horses, often three- to five-year-olds, that owners nominate to ahead of time. Used in barrel racing, reining, cutting and more.$g$, 'showing', null),
($g$Derby$g$, $g$A class for horses a little older than futurity age, often up to six or seven, depending on the event.$g$, 'showing', null),
($g$Genetic testing$g$, $g$DNA tests for color genes and for some inherited diseases. Ask your vet which tests matter for your breed.$g$, 'breeding', null),
($g$Colic$g$, $g$Belly pain in a horse. It can be mild or life-threatening. Pawing, rolling, looking at the belly or no manure are signs: call your vet.$g$, 'health', null),
($g$Laminitis$g$, $g$Painful inflammation of the tissue that holds the hoof wall to the bone. Leaning back and heat in the feet are signs. It is an emergency: call your vet.$g$, 'health', null),
($g$Founder$g$, $g$A severe form of laminitis where the bone inside the hoof moves. A horse with founder needs a vet and farrier working together.$g$, 'health', null),
($g$Thrush$g$, $g$An infection in the grooves of the frog that smells bad and looks black and crumbly. Clean feet and dry footing help prevent it.$g$, 'health', null),
($g$Coggins test$g$, $g$A blood test for equine infectious anemia (EIA). Many states and shows require a current negative test to travel or compete.$g$, 'health', $g$https://www.aphis.usda.gov/$g$),
($g$Health certificate$g$, $g$A vet's signed paper, often called a CVI, saying a horse was examined. Usually needed to cross state lines.$g$, 'health', null),
($g$Strangles$g$, $g$A contagious infection that causes fever, nose discharge and swollen glands under the jaw. Keep the horse apart and call your vet.$g$, 'health', null),
($g$Core vaccines$g$, $g$Vaccines vets recommend for most horses, such as tetanus, rabies, West Nile virus, and Eastern and Western equine encephalomyelitis. Ask your vet for your area.$g$, 'health', $g$https://aaep.org/$g$),
($g$Fecal egg count$g$, $g$A test that counts worm eggs in a manure sample, so your vet can plan deworming for that horse.$g$, 'health', null),
($g$TPR$g$, $g$Short for temperature, pulse and respiration, the three basic vital signs. Learn your horse's normal numbers when it is calm.$g$, 'health', null),
($g$Capillary refill$g$, $g$Press a gum until it turns pale and count how long the pink takes to come back. Slow refill can mean a problem; call your vet.$g$, 'health', null),
($g$Gut sounds$g$, $g$Gurgling sounds from the belly. Fewer sounds than usual can be a sign of colic.$g$, 'health', null),
($g$Lameness$g$, $g$Moving unevenly because of pain or injury, often seen as a head bob or a hip hike.$g$, 'health', null),
($g$Hoof abscess$g$, $g$A pocket of infection inside the hoof that can cause sudden, severe lameness. Your vet or farrier can find and drain it.$g$, 'health', null),
($g$Digital pulse$g$, $g$The pulse at the back of the fetlock. A strong, pounding pulse can mean foot pain such as an abscess or laminitis.$g$, 'health', null),
($g$Rain rot$g$, $g$A skin infection that causes crusty scabs and tufts of hair, often after long wet weather.$g$, 'health', null),
($g$Scratches$g$, $g$Sore, scabby skin on the back of the pasterns, often from mud and wet ground. Also called pastern dermatitis.$g$, 'health', null),
($g$Choke$g$, $g$When food gets stuck in the esophagus. Food and saliva may come out of the nose. Call your vet.$g$, 'health', null),
($g$Body condition score$g$, $g$A 1 to 9 scale for how much fat a horse carries. About 5 is moderate: ribs easy to feel but not seen.$g$, 'health', null),
($g$Gastric ulcers$g$, $g$Sores in the stomach lining. They are common in horses in hard training, travel, or with long gaps between meals.$g$, 'health', null),
($g$Tying up$g$, $g$Painful muscle cramping and stiffness during or after exercise. Stop work and call your vet.$g$, 'health', null),
($g$Dental float$g$, $g$Filing down sharp points on a horse's teeth so it can chew comfortably. Done by a vet or equine dentist.$g$, 'health', null),
($g$Farrier$g$, $g$A trained professional who trims hooves and fits shoes.$g$, 'health', null),
($g$Quarantine$g$, $g$Keeping a new or sick horse apart from others for a set time to stop disease spreading.$g$, 'health', null),
($g$Equine asthma$g$, $g$A breathing disease, also called heaves, that makes a horse cough and work hard to breathe, often around dust.$g$, 'health', null),
($g$Soundness$g$, $g$Being free of lameness and able to work comfortably.$g$, 'health', null),
($g$Pre-purchase exam$g$, $g$A vet's exam of a horse before someone buys it, to look for health or soundness problems.$g$, 'health', null),
($g$Bit$g$, $g$The piece in a horse's mouth that connects to the reins.$g$, 'tack', null),
($g$Snaffle bit$g$, $g$A bit with no leverage; the rein pull goes straight to the mouth. A common bit for young horses and lessons.$g$, 'tack', null),
($g$Curb bit$g$, $g$A bit with shanks that adds leverage, used with a curb strap or chain under the chin.$g$, 'tack', null),
($g$Bosal$g$, $g$A braided rawhide noseband used without a bit, part of the traditional hackamore.$g$, 'tack', null),
($g$Hackamore$g$, $g$A bridle without a bit that works on the nose, chin and poll.$g$, 'tack', null),
($g$Headstall$g$, $g$The straps of the bridle that go over the horse's head and hold the bit.$g$, 'tack', null),
($g$Breast collar$g$, $g$A strap across the chest that keeps the saddle from sliding back.$g$, 'tack', null),
($g$Back cinch$g$, $g$The rear cinch on a western saddle. Keep it snug enough that a hoof can't get caught in it.$g$, 'tack', null),
($g$Latigo$g$, $g$The long leather strap used to tighten the front cinch on a western saddle.$g$, 'tack', null),
($g$Cinch$g$, $g$The wide strap under the belly that holds a western saddle on.$g$, 'tack', null),
($g$Girth$g$, $g$The strap under the belly that holds an English saddle on.$g$, 'tack', null),
($g$Splint boots$g$, $g$Boots that protect the inside of the lower legs from knocks by the other feet.$g$, 'tack', null),
($g$Bell boots$g$, $g$Bell-shaped boots around the hoof that protect the heel and coronet band from being stepped on.$g$, 'tack', null),
($g$Martingale$g$, $g$A strap from the girth to the reins or noseband that limits how high a horse can raise its head.$g$, 'tack', null),
($g$Tie-down$g$, $g$A western strap from the cinch to the noseband, like a standing martingale, used in some speed events.$g$, 'tack', null),
($g$Halter$g$, $g$Headgear without a bit, used to lead and tie a horse.$g$, 'tack', null),
($g$Lead rope$g$, $g$The rope clipped to the halter for leading and tying.$g$, 'tack', null),
($g$Saddle horn$g$, $g$The knob on the front of a western saddle, used for dallying and to hold onto.$g$, 'tack', null),
($g$Cantle$g$, $g$The raised back of the saddle seat.$g$, 'tack', null),
($g$Gullet$g$, $g$The open channel under a saddle that keeps pressure off the horse's spine. Its width must fit the withers.$g$, 'tack', null),
($g$Fender$g$, $g$The wide leather piece on a western saddle between the seat and the stirrup.$g$, 'tack', null),
($g$Saddle pad$g$, $g$The pad under the saddle that cushions and absorbs sweat. Keep it clean to avoid rubs.$g$, 'tack', null),
($g$Breakaway halter$g$, $g$A halter with a leather crown piece that breaks under heavy pressure, so a caught horse can get free.$g$, 'tack', null),
($g$Quick-release knot$g$, $g$A knot used to tie horses that comes undone fast with one pull of the loose end.$g$, 'tack', null),
($g$Bay$g$, $g$A brown body with a black mane, tail and lower legs (black points).$g$, 'colors', null),
($g$Chestnut$g$, $g$A red or copper body with a mane and tail of the same color or lighter, and no black points.$g$, 'colors', null),
($g$Sorrel$g$, $g$A lighter, red-gold chestnut. In many western breeds this is the common name for chestnut.$g$, 'colors', null),
($g$Black$g$, $g$A horse that is black all over, apart from any white markings. Some fade brownish in the sun.$g$, 'colors', null),
($g$Gray$g$, $g$A horse born a darker color that grows whiter with age, often almost white when older.$g$, 'colors', null),
($g$Palomino$g$, $g$A gold body with a white or light mane and tail.$g$, 'colors', null),
($g$Buckskin$g$, $g$A tan or gold body with black points.$g$, 'colors', null),
($g$Dun$g$, $g$A tan body with a dark stripe down the back, often with darker legs and leg bars.$g$, 'colors', null),
($g$Grulla$g$, $g$A smoky, mouse-gray dun with a dark dorsal stripe and dark points.$g$, 'colors', null),
($g$Red dun$g$, $g$A pale red dun with darker red points and a red dorsal stripe.$g$, 'colors', null),
($g$Roan$g$, $g$White hairs mixed evenly through the body coat, with a darker head and legs. Bay, red and blue roans are common.$g$, 'colors', null),
($g$Pinto$g$, $g$A horse with large patches of white and another color. Paint is a breed; pinto describes the color pattern.$g$, 'colors', null),
($g$Tobiano$g$, $g$A pinto pattern where white usually crosses the back, the legs are often white, and the head is usually dark.$g$, 'colors', null),
($g$Overo$g$, $g$A pinto pattern where white rarely crosses the back and the face often has bold white.$g$, 'colors', null),
($g$Appaloosa$g$, $g$A breed known for spotted coats, striped hooves and mottled skin around the eyes and muzzle.$g$, 'colors', null),
($g$Cremello$g$, $g$A very pale cream horse with blue eyes, from two copies of the cream gene on a chestnut base.$g$, 'colors', null),
($g$Perlino$g$, $g$A very pale cream horse with blue eyes and slightly darker points, from two copies of the cream gene on a bay base.$g$, 'colors', null),
($g$Champagne$g$, $g$A color gene that lightens the coat to a gold or tan shade, with mottled skin and light eyes.$g$, 'colors', null),
($g$Dorsal stripe$g$, $g$A dark stripe running along the spine, a sign of the dun gene.$g$, 'colors', null),
($g$Star$g$, $g$A white marking on the forehead.$g$, 'colors', null),
($g$Blaze$g$, $g$A wide white stripe down the face.$g$, 'colors', null),
($g$Snip$g$, $g$A small white marking between the nostrils.$g$, 'colors', null),
($g$Bald face$g$, $g$A very wide white marking that covers much of the face, often past the eyes.$g$, 'colors', null),
($g$Sock$g$, $g$A white marking that goes up the leg to about the fetlock. A stocking goes higher, toward the knee or hock.$g$, 'colors', null),
($g$Hand$g$, $g$The unit for measuring horse height. One hand is four inches, so 15.2 hands means 15 hands and 2 inches, measured at the withers.$g$, 'care', null),
($g$Withers$g$, $g$The bony ridge at the base of the neck, between the shoulder blades. Height is measured here.$g$, 'care', null),
($g$Fetlock$g$, $g$The joint just above the pastern, at the back of the lower leg.$g$, 'care', null),
($g$Pastern$g$, $g$The part of the leg between the fetlock and the hoof.$g$, 'care', null),
($g$Hock$g$, $g$The large joint in the middle of the hind leg, like a person's ankle.$g$, 'care', null),
($g$Frog$g$, $g$The V-shaped, rubbery pad on the bottom of the hoof that helps grip and absorb shock.$g$, 'care', null),
($g$Coronet band$g$, $g$The band at the top of the hoof where the hoof wall grows from.$g$, 'care', null),
($g$Walk$g$, $g$The slowest gait, with four beats.$g$, 'care', null),
($g$Trot$g$, $g$A two-beat gait where diagonal legs move together. A slow western trot is called a jog.$g$, 'care', null),
($g$Canter$g$, $g$A three-beat gait faster than the trot. In western riding a slow canter is called a lope.$g$, 'care', null),
($g$Gallop$g$, $g$The fastest gait, with four beats.$g$, 'care', null),
($g$Lead$g$, $g$At the canter or lope, the front leg that reaches farther forward. On a circle the horse usually leads with the inside leg.$g$, 'care', null),
($g$Diagonal$g$, $g$When posting the trot, rising and sitting with one pair of diagonal legs. Riders change diagonal when they change direction.$g$, 'care', null),
($g$Near side$g$, $g$The horse's left side, where people usually lead, tack up and mount.$g$, 'care', null),
($g$Off side$g$, $g$The horse's right side.$g$, 'care', null),
($g$Turnout$g$, $g$Time a horse spends loose in a pasture or paddock.$g$, 'care', null),
($g$Forage$g$, $g$Hay and pasture. It should be most of what a horse eats.$g$, 'care', null),
($g$Concentrate$g$, $g$Grain, pellets or other feeds that pack more energy into a small amount.$g$, 'care', null),
($g$Ration balancer$g$, $g$A small-serving feed that adds vitamins, minerals and protein without many calories.$g$, 'care', null),
($g$Easy keeper$g$, $g$A horse that stays at a good weight on little feed. A hard keeper needs more feed to hold weight.$g$, 'care', null),
($g$Bedding$g$, $g$Shavings, straw or pellets spread in a stall to soak up urine and give the horse a soft place to lie.$g$, 'care', null),
($g$Cross-ties$g$, $g$Two ties, one on each side of the halter, that hold a horse still in an aisle for grooming or tacking.$g$, 'care', null),
($g$Groundwork$g$, $g$Training done from the ground, such as leading, backing up and yielding, to build respect and trust.$g$, 'care', null),
($g$Lunging$g$, $g$Exercising a horse on a long line in a circle around the handler.$g$, 'care', null),
($g$Green horse$g$, $g$A horse with little training or experience.$g$, 'care', null),
($g$Herd bound$g$, $g$A horse that gets upset when taken away from its pasture mates. Barn sour is similar but about leaving the barn.$g$, 'care', null),
($g$Conformation$g$, $g$How a horse is built, such as its legs, back and neck, and how that affects how it moves.$g$, 'care', null),
($g$Hauling$g$, $g$Moving horses by trailer. Also used for competing on the road, as in hauling to races every weekend.$g$, 'care', null),
($g$Flight zone$g$, $g$The space around a horse that, when a person enters it, makes the horse move away. Knowing it helps you work safely.$g$, 'safety', null),
($g$Blind spots$g$, $g$Places a horse can't see well, such as directly behind it and right in front of its nose. Speak before you approach.$g$, 'safety', null),
($g$Riding helmet$g$, $g$A helmet made and certified for horseback riding. Many shows require one for young riders.$g$, 'safety', null),
($g$Safety stirrup$g$, $g$A stirrup designed to let the foot come free in a fall, so a rider isn't dragged.$g$, 'safety', null),
($g$Show bill$g$, $g$The list of classes, times, fees and rules for a show. English shows often call it a prize list or premium book.$g$, 'showing', null),
($g$Order of go$g$, $g$The posted order in which riders compete in a class.$g$, 'showing', null),
($g$In-gate$g$, $g$The gate where riders enter the show arena. The in-gate person keeps the class moving.$g$, 'showing', null),
($g$Showmanship$g$, $g$A class where the handler shows the horse from the ground and is judged on preparation and presentation.$g$, 'showing', null),
($g$Horsemanship$g$, $g$A western class judged on the rider's position and control while riding a pattern.$g$, 'showing', null),
($g$Trail class$g$, $g$A class where horse and rider complete obstacles such as gates, bridges and poles.$g$, 'showing', null),
($g$Ranch riding$g$, $g$A class that shows a horse moving like a good ranch horse, with natural gaits and willing transitions.$g$, 'showing', null),
($g$Western pleasure$g$, $g$A class judged on a horse that moves smoothly and calmly at a walk, jog and lope on a loose rein.$g$, 'showing', null),
($g$Amateur$g$, $g$A rider who does not earn money from training or showing horses, under an association's own definition.$g$, 'showing', null),
($g$Youth$g$, $g$Classes for riders under a set age, usually under 18 or 19, depending on the association.$g$, 'showing', null),
($g$Points$g$, $g$Credit earned by placing in classes, counted toward awards and year-end standings.$g$, 'showing', null),
($g$Standings$g$, $g$The running total of points or earnings for riders and horses during a season.$g$, 'showing', null)
on conflict do nothing;


-- ===========================================================================
-- 7. GRANTS (row rules still decide rows). anon gets nothing.
-- ===========================================================================
revoke all on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_progress, horsegpt.learn_quizzes,
  horsegpt.learn_quiz_questions, horsegpt.learn_quiz_attempts, horsegpt.learn_patterns, horsegpt.learn_videos,
  horsegpt.learn_voice_notes from anon, authenticated;
grant select, delete on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_patterns, horsegpt.learn_videos
  to authenticated;
grant insert (title, summary, topic, level, author_id, barn_id, status) on horsegpt.learn_courses to authenticated;
grant update (title, summary, topic, level, barn_id, status) on horsegpt.learn_courses to authenticated;
grant insert (course_id, position, title, minutes, body, audio_path, video_provider, video_key) on horsegpt.learn_lessons to authenticated;
grant update (position, title, minutes, body, audio_path, video_provider, video_key) on horsegpt.learn_lessons to authenticated;
grant insert (title, discipline, organization, official_url, steps, notes, file_path, file_name, file_shared, author_id,
  barn_id, status) on horsegpt.learn_patterns to authenticated;
grant update (title, discipline, organization, official_url, steps, notes, file_path, file_name, file_shared, barn_id, status)
  on horsegpt.learn_patterns to authenticated;
grant insert (title, about, topic, provider, video_key, file_path, course_id, author_id, barn_id, status)
  on horsegpt.learn_videos to authenticated;
grant update (title, about, topic, course_id, barn_id, status) on horsegpt.learn_videos to authenticated;
grant select, delete on horsegpt.learn_progress to authenticated;
grant select on horsegpt.learn_quizzes, horsegpt.learn_quiz_attempts to authenticated;
-- quiz questions: never the right answer or its explanation (scoring happens in learn_quiz_submit)
grant select (id, quiz_id, position, prompt, choices, created_at) on horsegpt.learn_quiz_questions to authenticated;
grant select, delete on horsegpt.learn_voice_notes to authenticated;
grant all on horsegpt.learn_courses, horsegpt.learn_lessons, horsegpt.learn_progress, horsegpt.learn_quizzes,
  horsegpt.learn_quiz_questions, horsegpt.learn_quiz_attempts, horsegpt.learn_patterns, horsegpt.learn_videos,
  horsegpt.learn_voice_notes to service_role;

do $$
declare
  v_mine text[] := array['learn_item_visible', 'learn_course_visible', 'learn_course_editable', 'learn_quiz_visible',
    'learn_author_name', 'learn_steps_ok', 'learn_choices_ok', 'learn_guard', 'learn_lesson_guard', 'learn_lesson_after',
    'learn_file_ok', 'learn_courses_list', 'learn_continue', 'learn_course_get', 'learn_lessons_list', 'learn_lesson_get',
    'learn_progress_set', 'learn_quiz_get', 'learn_quiz_submit', 'learn_attempt_get', 'learn_question_add',
    'learn_question_delete', 'learn_questions_for_editor', 'glossary_search', 'learn_patterns_list', 'learn_pattern_get',
    'learn_videos_list', 'learn_video_get', 'learn_voice_list', 'learn_voice_send', 'learn_voice_played',
    'learn_review_queue', 'learn_admin_set'];
  r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (v_mine) loop
    execute 'revoke all on function ' || r.f || ' from public, anon';
  end loop;
end $$;

-- helpers used inside row rules, check constraints and storage rules (must be callable by the signed-in role)
grant execute on function horsegpt.learn_item_visible(uuid, uuid, text, timestamptz), horsegpt.learn_course_visible(uuid),
  horsegpt.learn_course_editable(uuid), horsegpt.learn_quiz_visible(uuid), horsegpt.learn_author_name(uuid),
  horsegpt.learn_steps_ok(text[]), horsegpt.learn_choices_ok(text[]), horsegpt.learn_file_ok(text)
  to authenticated;
-- member and admin functions
grant execute on function horsegpt.learn_courses_list(text), horsegpt.learn_continue(int), horsegpt.learn_course_get(text),
  horsegpt.learn_lessons_list(uuid), horsegpt.learn_lesson_get(text, text), horsegpt.learn_progress_set(uuid, boolean),
  horsegpt.learn_quiz_get(uuid), horsegpt.learn_quiz_submit(uuid, int[]), horsegpt.learn_attempt_get(uuid),
  horsegpt.learn_question_add(uuid, text, text[], int, text), horsegpt.learn_question_delete(uuid),
  horsegpt.learn_questions_for_editor(uuid), horsegpt.glossary_search(text, text, text, int),
  horsegpt.learn_patterns_list(text), horsegpt.learn_pattern_get(uuid), horsegpt.learn_videos_list(text),
  horsegpt.learn_video_get(uuid), horsegpt.learn_voice_list(), horsegpt.learn_voice_send(bigint, text, text, int),
  horsegpt.learn_voice_played(uuid), horsegpt.learn_review_queue(), horsegpt.learn_admin_set(text, uuid, text)
  to authenticated;

-- ===========================================================================
-- 8. SAFETY EPILOGUE: every table this file creates has row security on (forced) and nothing for signed-out visitors.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['horsegpt.learn_courses', 'horsegpt.learn_lessons', 'horsegpt.learn_progress',
    'horsegpt.learn_quizzes', 'horsegpt.learn_quiz_questions', 'horsegpt.learn_quiz_attempts', 'horsegpt.learn_patterns',
    'horsegpt.learn_videos', 'horsegpt.learn_voice_notes', 'horsegpt.glossary_terms'] loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from anon', t);
  end loop;
end $$;
-- the learn-media bucket stays private
update storage.buckets set public = false where id = 'learn-media';
