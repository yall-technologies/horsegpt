-- Learn: training videos (links only), courses and lessons, quizzes, news and podcast feeds, and arena patterns.
-- Depends only on wave 1 (horsegpt.is_member(), horsegpt.is_admin()).
-- Every table: row security on and forced, nothing for signed-out visitors, signed-in members only.
-- Our own reference content (2 courses, 2 quizzes, 3 sample patterns) is seeded at the bottom. We write it ourselves:
-- no official dressage tests, rulebooks or articles are copied.

-- ---------------------------------------------------------------------------
-- Training videos: a link to YouTube or Vimeo (we never host video). Shared with every member.
-- ---------------------------------------------------------------------------
create table horsegpt.learn_videos (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('youtube', 'vimeo')),
  video_key text not null check (video_key ~ '^[A-Za-z0-9_-]{6,20}$'),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  discipline text check (discipline is null or char_length(discipline) <= 40),
  level text not null default 'all' check (level in ('all', 'beginner', 'intermediate', 'advanced')),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  notes text check (notes is null or char_length(notes) <= 1000),
  added_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, video_key)
);
create index learn_videos_added_by_idx on horsegpt.learn_videos (added_by);
create index learn_videos_created_idx on horsegpt.learn_videos (created_at desc);

create table horsegpt.learn_video_saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id uuid not null references horsegpt.learn_videos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index learn_video_saves_video_idx on horsegpt.learn_video_saves (video_id);

-- ---------------------------------------------------------------------------
-- Courses: ordered lessons we write (text, optional video link). Progress per member.
-- ---------------------------------------------------------------------------
create table horsegpt.learn_courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  summary text not null default '' check (char_length(summary) <= 500),
  discipline text check (discipline is null or char_length(discipline) <= 40),
  level text not null default 'beginner' check (level in ('all', 'beginner', 'intermediate', 'advanced')),
  sort int not null default 100,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table horsegpt.learn_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  position int not null check (position between 1 and 200),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(body) between 1 and 20000),
  video_url text check (video_url is null or video_url ~ '^https://(www\.youtube-nocookie\.com/embed/|player\.vimeo\.com/video/)'),
  minutes int not null default 3 check (minutes between 1 and 120),
  unique (course_id, position)
);

create table horsegpt.learn_lesson_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id uuid not null references horsegpt.learn_lessons (id) on delete cascade,
  course_id uuid not null references horsegpt.learn_courses (id) on delete cascade,
  opened_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (user_id, lesson_id)
);
create index learn_lesson_progress_course_idx on horsegpt.learn_lesson_progress (user_id, course_id);
create index learn_lesson_progress_lesson_idx on horsegpt.learn_lesson_progress (lesson_id);
create index learn_lesson_progress_course_fk_idx on horsegpt.learn_lesson_progress (course_id);

-- The lesson has to belong to the course it says (so progress can't be pinned to the wrong course).
create or replace function horsegpt.learn_progress_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.learn_lessons l where l.id = new.lesson_id and l.course_id = new.course_id) then
    raise exception 'HG_LESSON_COURSE' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger learn_progress_check before insert or update on horsegpt.learn_lesson_progress
  for each row execute function horsegpt.learn_progress_check();

-- ---------------------------------------------------------------------------
-- Quizzes: questions with choices and explanations. Members never read the answer key: the
-- column grants leave answer_index and explanation out, and learn_quiz_submit() marks the answers.
-- ---------------------------------------------------------------------------
create table horsegpt.learn_quizzes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  summary text not null default '' check (char_length(summary) <= 500),
  discipline text check (discipline is null or char_length(discipline) <= 40),
  sort int not null default 100,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table horsegpt.learn_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  position int not null check (position between 1 and 100),
  prompt text not null check (char_length(btrim(prompt)) between 2 and 500),
  choices text[] not null check (cardinality(choices) between 2 and 6),
  answer_index int not null,
  explanation text not null default '' check (char_length(explanation) <= 1000),
  unique (quiz_id, position),
  check (answer_index >= 0 and answer_index < cardinality(choices))
);

create table horsegpt.learn_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid not null references horsegpt.learn_quizzes (id) on delete cascade,
  answers int[] not null,
  score int not null check (score >= 0),
  total int not null check (total > 0 and score <= total),
  created_at timestamptz not null default now()
);
create index learn_quiz_attempts_user_idx on horsegpt.learn_quiz_attempts (user_id, quiz_id, created_at desc);
create index learn_quiz_attempts_quiz_idx on horsegpt.learn_quiz_attempts (quiz_id);

-- Marks a quiz, saves the try, and returns each question's right answer and explanation.
create or replace function horsegpt.learn_quiz_submit(p_quiz uuid, p_answers int[])
returns table (attempt_id uuid, score int, total int, question_id uuid, picked int, answer_index int, explanation text)
language plpgsql security definer set search_path = '' as $$
declare
  v_total int;
  v_score int;
  v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.learn_quizzes q where q.id = p_quiz and q.published) then
    raise exception 'HG_NOT_FOUND' using errcode = 'P0002';
  end if;
  select count(*) into v_total from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz;
  if v_total = 0 or coalesce(cardinality(p_answers), 0) <> v_total then
    raise exception 'HG_ANSWER_ALL' using errcode = '22023';
  end if;
  select count(*) into v_score
    from horsegpt.learn_quiz_questions qq
    where qq.quiz_id = p_quiz
      and p_answers[(select count(*) from horsegpt.learn_quiz_questions q2 where q2.quiz_id = p_quiz and q2.position <= qq.position)] = qq.answer_index;
  insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, answers, score, total)
    values ((select auth.uid()), p_quiz, p_answers, v_score, v_total) returning id into v_id;
  return query
    select v_id, v_score, v_total, qq.id, p_answers[(row_number() over (order by qq.position))::int], qq.answer_index, qq.explanation
    from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz order by qq.position;
end $$;

-- ---------------------------------------------------------------------------
-- News, magazines and podcasts: public RSS/Atom feeds an admin picks. The app reads headline, link and
-- date only (never article bodies) and caches them; nothing from the feeds is stored here.
-- ---------------------------------------------------------------------------
create table horsegpt.learn_feeds (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  url text not null unique check (char_length(url) <= 500 and url ~ '^https?://[^[:space:]]{4,}$'),
  kind text not null default 'news' check (kind in ('news', 'magazine', 'podcast')),
  discipline text check (discipline is null or char_length(discipline) <= 40),
  active boolean not null default true,
  last_checked_at timestamptz,
  last_status text check (last_status is null or char_length(last_status) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index learn_feeds_created_by_idx on horsegpt.learn_feeds (created_by);

-- ---------------------------------------------------------------------------
-- Patterns: a dressage-style test, a western pattern or a jumping course as ordered steps
-- (letter or cone, gait, movement). Members make their own; ours (owner_id null) are shared samples.
-- ---------------------------------------------------------------------------
create table horsegpt.learn_patterns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  arena text not null check (arena in ('dressage-20x40', 'dressage-20x60', 'western')),
  discipline text check (discipline is null or char_length(discipline) <= 40),
  notes text check (notes is null or char_length(notes) <= 2000),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 60 and pg_column_size(steps) <= 40000),
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learn_patterns_owner_idx on horsegpt.learn_patterns (owner_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Row security
-- ---------------------------------------------------------------------------
alter table horsegpt.learn_videos enable row level security;
alter table horsegpt.learn_videos force row level security;
alter table horsegpt.learn_video_saves enable row level security;
alter table horsegpt.learn_video_saves force row level security;
alter table horsegpt.learn_courses enable row level security;
alter table horsegpt.learn_courses force row level security;
alter table horsegpt.learn_lessons enable row level security;
alter table horsegpt.learn_lessons force row level security;
alter table horsegpt.learn_lesson_progress enable row level security;
alter table horsegpt.learn_lesson_progress force row level security;
alter table horsegpt.learn_quizzes enable row level security;
alter table horsegpt.learn_quizzes force row level security;
alter table horsegpt.learn_quiz_questions enable row level security;
alter table horsegpt.learn_quiz_questions force row level security;
alter table horsegpt.learn_quiz_attempts enable row level security;
alter table horsegpt.learn_quiz_attempts force row level security;
alter table horsegpt.learn_feeds enable row level security;
alter table horsegpt.learn_feeds force row level security;
alter table horsegpt.learn_patterns enable row level security;
alter table horsegpt.learn_patterns force row level security;

-- Videos: every member sees videos that aren't hidden (and their own); members add their own;
-- the person who added it or an admin edits, hides or deletes it.
create policy learn_videos_read on horsegpt.learn_videos for select to authenticated
  using (horsegpt.is_member() and (hidden_at is null or added_by = (select auth.uid()) or horsegpt.is_admin()));
create policy learn_videos_add on horsegpt.learn_videos for insert to authenticated
  with check (horsegpt.is_member() and added_by = (select auth.uid()) and hidden_at is null);
create policy learn_videos_change on horsegpt.learn_videos for update to authenticated
  using (horsegpt.is_member() and (added_by = (select auth.uid()) or horsegpt.is_admin()))
  with check (horsegpt.is_member() and (added_by = (select auth.uid()) or horsegpt.is_admin()));
create policy learn_videos_remove on horsegpt.learn_videos for delete to authenticated
  using (horsegpt.is_member() and (added_by = (select auth.uid()) or horsegpt.is_admin()));

create policy learn_video_saves_own on horsegpt.learn_video_saves for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member());

-- Courses, lessons, quizzes, questions, feeds: members read (published / active); only admins change.
create policy learn_courses_read on horsegpt.learn_courses for select to authenticated
  using (horsegpt.is_member() and (published or horsegpt.is_admin()));
create policy learn_courses_admin on horsegpt.learn_courses for all to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy learn_lessons_read on horsegpt.learn_lessons for select to authenticated
  using (horsegpt.is_member() and exists (select 1 from horsegpt.learn_courses c where c.id = course_id and (c.published or horsegpt.is_admin())));
create policy learn_lessons_admin on horsegpt.learn_lessons for all to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy learn_progress_own on horsegpt.learn_lesson_progress for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
    and exists (select 1 from horsegpt.learn_courses c where c.id = course_id and c.published));

create policy learn_quizzes_read on horsegpt.learn_quizzes for select to authenticated
  using (horsegpt.is_member() and (published or horsegpt.is_admin()));
create policy learn_quizzes_admin on horsegpt.learn_quizzes for all to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy learn_questions_read on horsegpt.learn_quiz_questions for select to authenticated
  using (horsegpt.is_member() and exists (select 1 from horsegpt.learn_quizzes q where q.id = quiz_id and (q.published or horsegpt.is_admin())));
create policy learn_questions_admin on horsegpt.learn_quiz_questions for all to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy learn_attempts_own on horsegpt.learn_quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy learn_attempts_forget on horsegpt.learn_quiz_attempts for delete to authenticated
  using (user_id = (select auth.uid()));

create policy learn_feeds_read on horsegpt.learn_feeds for select to authenticated
  using (horsegpt.is_member() and (active or horsegpt.is_admin()));
create policy learn_feeds_admin on horsegpt.learn_feeds for all to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());

-- Patterns: our samples (no owner) and shared ones for every member; your own for you.
create policy learn_patterns_read on horsegpt.learn_patterns for select to authenticated
  using (horsegpt.is_member() and (owner_id is null or shared or owner_id = (select auth.uid())));
create policy learn_patterns_add on horsegpt.learn_patterns for insert to authenticated
  with check (horsegpt.is_member() and owner_id = (select auth.uid()));
create policy learn_patterns_change on horsegpt.learn_patterns for update to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and horsegpt.is_admin()))
  with check (horsegpt.is_member() and (owner_id = (select auth.uid()) or (owner_id is null and horsegpt.is_admin())));
create policy learn_patterns_remove on horsegpt.learn_patterns for delete to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and horsegpt.is_admin()));

-- ---------------------------------------------------------------------------
-- Grants: nothing for anon; only what each screen needs for signed-in members.
-- ---------------------------------------------------------------------------
revoke all on horsegpt.learn_videos, horsegpt.learn_video_saves, horsegpt.learn_courses, horsegpt.learn_lessons,
  horsegpt.learn_lesson_progress, horsegpt.learn_quizzes, horsegpt.learn_quiz_questions, horsegpt.learn_quiz_attempts,
  horsegpt.learn_feeds, horsegpt.learn_patterns from anon, authenticated, public;
grant select, insert, update, delete on horsegpt.learn_videos to authenticated;
grant select, insert, delete on horsegpt.learn_video_saves to authenticated;
grant select, insert, update, delete on horsegpt.learn_courses, horsegpt.learn_lessons to authenticated;
grant select, insert, update, delete on horsegpt.learn_lesson_progress to authenticated;
grant select, insert, update, delete on horsegpt.learn_quizzes to authenticated;
-- Members read questions without the answer key; admins write whole rows (policies stop everyone else).
grant select (id, quiz_id, position, prompt, choices) on horsegpt.learn_quiz_questions to authenticated;
grant insert, update, delete on horsegpt.learn_quiz_questions to authenticated;
grant select, delete on horsegpt.learn_quiz_attempts to authenticated;
grant select, insert, update, delete on horsegpt.learn_feeds to authenticated;
grant select, insert, update, delete on horsegpt.learn_patterns to authenticated;

revoke all on function horsegpt.learn_quiz_submit(uuid, int[]) from public, anon;
grant execute on function horsegpt.learn_quiz_submit(uuid, int[]) to authenticated;
revoke all on function horsegpt.learn_progress_check() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Our own reference content.
-- ---------------------------------------------------------------------------
insert into horsegpt.learn_courses (slug, title, summary, discipline, level, sort, published) values
  ('barn-safety-basics', 'Barn safety basics', 'Five short lessons on staying safe around horses: approaching, leading, tying, the barn aisle and fire.', 'All', 'beginner', 10, true),
  ('reading-a-pedigree', 'Reading a pedigree', 'Four short lessons on what a pedigree tells you, how to read sire and dam lines, and what to look for.', 'Breeding', 'beginner', 20, true);

insert into horsegpt.learn_lessons (course_id, position, title, minutes, body)
select c.id, v.position, v.title, v.minutes, v.body
from horsegpt.learn_courses c
join (values
  ('barn-safety-basics', 1, 'Approaching a horse', 3, $b$A horse sees almost all the way around itself, but it has two blind spots: right in front of its nose and right behind its tail.

**Do this every time:**

- Speak before you get close, so the horse knows you're there.
- Walk up toward the shoulder, not straight at the face or the hindquarters.
- Put a hand on the shoulder or neck first. Let the horse sniff you.
- If the horse pins its ears, swishes its tail hard or turns its hindquarters to you, stop and step back.

**Never** walk up behind a horse without talking to it and keeping a hand on it. A startled horse kicks first and thinks later.$b$),
  ('barn-safety-basics', 2, 'Leading safely', 4, $b$Most people lead from the horse's left side. Stand between the horse's head and shoulder.

- Hold the lead rope in your right hand about 6 to 12 inches below the halter.
- Fold the spare rope in your left hand in flat loops. **Never wrap the rope around your hand or wrist.** If the horse pulls away, a wrapped rope can drag you.
- Look where you're going, not at the horse.
- Turn the horse away from you, so it doesn't step on your feet.
- Wear closed shoes or boots. Gloves help your grip.

Going through a gate or stall door: go through first, step aside, and let the horse walk through straight. Don't let it rush past you.$b$),
  ('barn-safety-basics', 3, 'Tying a horse', 3, $b$Tie a horse only to something solid that can't break or move: a post set in the ground or a tie ring on a strong wall. Never tie to a fence rail, a gate or a trailer door that can swing.

- Tie at the height of the horse's withers or higher.
- Leave about an arm's length of rope: enough to move its head, not enough to get a leg over it.
- Use a **quick-release knot** (or a safety tie with breakaway string) so you can free the horse in one pull.
- Never tie with the bridle reins. A horse that pulls back can break its jaw or the bit.

Don't leave a tied horse alone for long, and never duck under the rope of a tied horse.$b$),
  ('barn-safety-basics', 4, 'The barn aisle', 3, $b$A tidy aisle is a safe aisle.

- Keep it clear: put away pitchforks, buckets, hoses and tack after use.
- Close stall doors and latch gates behind you.
- Only one horse loose in the aisle at a time, and don't cross-tie two horses next to each other.
- Walk, don't run. Keep voices calm and dogs under control.
- Know where the first-aid kit, the vet's number and the fire extinguisher are.

Post a sign with the barn's address and the vet's number by the phone or the door. In an emergency, people forget simple things like an address.$b$),
  ('barn-safety-basics', 5, 'Fire safety', 4, $b$Barns burn fast because of hay, shavings and dust.

- **No smoking** in or near the barn.
- Store most hay away from the stalls, and make sure hay is dry before stacking it. Wet hay can heat up and catch fire.
- Keep cobwebs and dust off light fixtures and outlets. Use covered lights and outdoor-rated cords, and unplug heaters and clippers after use.
- Keep fire extinguishers by each door and check them each year.
- Hang a halter and lead rope on each stall door, so anyone can lead a horse out quickly.

Make a plan: where horses go if you have to get them out (a closed pasture or pen, never loose near the barn, because a scared horse may run back into a burning barn). Practise it with your barn family.$b$),
  ('reading-a-pedigree', 1, 'What a pedigree shows', 3, $b$A pedigree is a horse's family tree. It shows the parents, grandparents and further back, usually three to five generations.

- The **sire** is the father. He is shown on the top half.
- The **dam** is the mother. She is shown on the bottom half.
- Each step back to the left is one generation.

A registration paper from a breed registry is the official record. Pedigrees on websites and sale ads are often copied from the papers, so check the papers when it matters.$b$),
  ('reading-a-pedigree', 2, 'Sire line and dam line', 4, $b$On the top line you follow the sire, the sire's sire, and so on. This is the **sire line**. On the bottom line you follow the dam, the dam's dam, and so on: the **dam line** (sometimes called the female line or bottom line).

When people say a horse is "by" a stallion, they mean that stallion is its sire. "Out of" a mare means she is its dam.

For example: a foal "by Sample Stallion out of Sample Mare" has Sample Stallion as sire and Sample Mare as dam.

The **broodmare sire** is the dam's sire: the horse's maternal grandfather. Breeders often look at it because good broodmare sires tend to pass on traits through their daughters.$b$),
  ('reading-a-pedigree', 3, 'Names that repeat (linebreeding)', 4, $b$Sometimes the same horse shows up more than once in a pedigree. This is called **linebreeding** when it is a few generations back, and **inbreeding** when it is close (for example, the same horse as grandsire on both sides).

People write it like "3x4", which means the horse appears in the third generation on one side and the fourth on the other.

Breeders do this to try to keep a trait they like. Too much of it can also double up problems, including some inherited diseases. If a name repeats, it's worth asking about genetic tests for that breed.$b$),
  ('reading-a-pedigree', 4, 'What to check before you buy or breed', 4, $b$A pedigree helps, but it isn't everything. Before you buy or breed, check:

- **The papers match the horse**: name, color, markings, foaling year and registration number.
- **Performance records** of the horse, its parents and its siblings, from the registry or the association that runs the shows.
- **Genetic test results** for diseases common in the breed.
- **Produce records** for a mare: what her foals have done.

Ask HorseGPT to look up a horse by name to see its pedigree and results we have on file, and always check the official papers.$b$)
) as v(slug, position, title, minutes, body) on v.slug = c.slug;

insert into horsegpt.learn_quizzes (slug, title, summary, discipline, sort, published) values
  ('horse-care-basics', 'Horse care basics', 'Ten questions on daily care: water, feed, hooves, vital signs and when to call the vet.', 'All', 10, true),
  ('colors-and-markings', 'Colors and markings', 'Ten questions on coat colors, face markings and leg markings.', 'All', 20, true);

insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer_index, explanation)
select q.id, v.position, v.prompt, v.choices, v.answer_index, v.explanation
from horsegpt.learn_quizzes q
join (values
  ('horse-care-basics', 1, 'About how much water does an average adult horse drink in a day?', array['1 to 2 gallons', '5 to 15 gallons', '30 to 40 gallons', '50 gallons or more'], 1,
    'Most adult horses drink about 5 to 15 gallons a day, and more in hot weather or hard work. Clean water should always be there.'),
  ('horse-care-basics', 2, 'Hay or pasture should make up most of a horse''s diet. About how much forage a day?', array['About 0.5% of body weight', 'About 1.5 to 2.5% of body weight', 'About 5% of body weight', 'As little as possible'], 1,
    'Horses do best on about 1.5 to 2.5% of their body weight in forage a day: roughly 15 to 25 lb for a 1,000 lb horse.'),
  ('horse-care-basics', 3, 'What is a normal resting heart rate for an adult horse?', array['10 to 20 beats a minute', '28 to 44 beats a minute', '60 to 80 beats a minute', '100 beats a minute or more'], 1,
    'A resting adult horse usually has a pulse of about 28 to 44 beats a minute. Higher at rest can be a sign of pain, like colic.'),
  ('horse-care-basics', 4, 'What is a normal temperature for an adult horse?', array['About 95 °F', 'About 99 to 101 °F', 'About 103 to 104 °F', 'About 106 °F'], 1,
    'Normal is about 99 to 101 °F (37.2 to 38.3 °C). Call your vet about a temperature over about 101.5 °F.'),
  ('horse-care-basics', 5, 'How often do most horses need the farrier?', array['Every 1 to 2 weeks', 'Every 5 to 8 weeks', 'Twice a year', 'Only when a shoe falls off'], 1,
    'Most horses need a trim or reset every 5 to 8 weeks, whether they wear shoes or go barefoot.'),
  ('horse-care-basics', 6, 'Which is a common early sign of colic?', array['Pawing and looking at the flank', 'A shiny coat', 'Eating faster than usual', 'Wanting to go for a ride'], 0,
    'Pawing, looking at or kicking at the belly, rolling, and fewer manure piles are common colic signs. Call your vet early.'),
  ('horse-care-basics', 7, 'Why should feed changes be made slowly?', array['So the horse doesn''t notice', 'To protect the gut bacteria and avoid colic', 'Because new feed costs more', 'It doesn''t matter'], 1,
    'The gut bacteria need time to adjust. Change feed over 7 to 10 days to lower the risk of colic and laminitis.'),
  ('horse-care-basics', 8, 'What is the frog?', array['A part of the bridle', 'The V-shaped part on the bottom of the hoof', 'A type of saddle pad', 'A muscle in the neck'], 1,
    'The frog is the rubbery, V-shaped part on the sole of the hoof. It helps grip and absorb shock. Pick it out when you clean hooves.'),
  ('horse-care-basics', 9, 'Most adult horses have their teeth checked by a vet or equine dentist how often?', array['Every month', 'About once a year', 'Every 10 years', 'Never, they wear down on their own'], 1,
    'A yearly check is common for adults (more often for young and older horses). Sharp points can make chewing and riding painful.'),
  ('horse-care-basics', 10, 'A horse has a deep cut that is bleeding a lot. What should you do first?', array['Wait and see', 'Put pressure on it with a clean pad and call the vet', 'Wash it with soap and go for a ride', 'Put the horse back in the pasture'], 1,
    'Press a clean pad or bandage on it to slow the bleeding and call your vet right away. Keep the horse as calm and still as you can.'),
  ('colors-and-markings', 1, 'A horse with a reddish-brown body and a black mane, tail and lower legs is called a...', array['Chestnut', 'Bay', 'Palomino', 'Gray'], 1,
    'Bay horses have a red to brown body with black "points": mane, tail and lower legs.'),
  ('colors-and-markings', 2, 'A chestnut (sorrel) horse has...', array['Black points', 'A red body with no black points', 'A gold body and white mane', 'White hairs mixed all through'], 1,
    'Chestnut or sorrel horses are red all over, with a mane and tail the same color or lighter. They have no black points.'),
  ('colors-and-markings', 3, 'A golden coat with a white or cream mane and tail is...', array['Buckskin', 'Palomino', 'Dun', 'Roan'], 1,
    'Palomino is a gold body with a white or flaxen mane and tail. It comes from one cream gene on a chestnut base.'),
  ('colors-and-markings', 4, 'A tan or gold body with black points and no dorsal stripe is...', array['Buckskin', 'Palomino', 'Bay roan', 'Grullo'], 0,
    'Buckskin is a gold or tan body with black points. It comes from one cream gene on a bay base. (A dun usually has a dorsal stripe.)'),
  ('colors-and-markings', 5, 'Which color is born dark and gets lighter with age?', array['Gray', 'Black', 'Bay', 'Chestnut'], 0,
    'Gray horses are usually born a darker color and turn lighter year by year, often almost white when older.'),
  ('colors-and-markings', 6, 'A dark stripe down the middle of the back is called a...', array['Blaze', 'Dorsal stripe', 'Stocking', 'Snip'], 1,
    'The dorsal stripe runs along the spine. It is a sign of the dun gene, along with leg barring.'),
  ('colors-and-markings', 7, 'A wide white stripe down the face is called a...', array['Star', 'Snip', 'Blaze', 'Sock'], 2,
    'A blaze is a wide white stripe down the face. A narrower one is a stripe.'),
  ('colors-and-markings', 8, 'A small white patch on the forehead is a...', array['Star', 'Bald face', 'Coronet', 'Stocking'], 0,
    'A star is white on the forehead. A snip is white between the nostrils.'),
  ('colors-and-markings', 9, 'White on a leg that goes up to about the knee or hock is a...', array['Coronet', 'Sock', 'Stocking', 'Pastern'], 2,
    'A stocking reaches about the knee or hock. A sock is shorter, up to about the fetlock.'),
  ('colors-and-markings', 10, 'A roan horse has...', array['White hairs mixed evenly through the body, with a solid-colored head and legs', 'Large white patches', 'Spots on the hips only', 'A gold body'], 0,
    'Roans have white hairs mixed through the body, while the head and lower legs stay mostly solid. Unlike gray, roan doesn''t fade with age.')
) as v(slug, position, prompt, choices, answer_index, explanation) on v.slug = q.slug;

-- Sample patterns we wrote. Not official tests: for an official test, use the association's own app or get its licence.
insert into horsegpt.learn_patterns (owner_id, title, arena, discipline, notes, steps, shared) values
  (null, 'Sample walk-trot test (20x40)', 'dressage-20x40', 'Dressage',
   'A short practice test we wrote for HorseGPT. It is not an official test.',
   '[{"at":"A","gait":"trot","movement":"Enter working trot"},
     {"at":"X","gait":"halt","movement":"Halt and salute, then proceed in working trot"},
     {"at":"C","gait":"trot","movement":"Track right"},
     {"at":"M","gait":"trot","movement":"Working trot"},
     {"at":"B","gait":"trot","movement":"Circle right 20 meters"},
     {"at":"F","gait":"trot","movement":"Working trot"},
     {"at":"A","gait":"walk","movement":"Medium walk"},
     {"at":"K","gait":"walk","movement":"Change rein, free walk on a long rein"},
     {"at":"M","gait":"walk","movement":"Medium walk"},
     {"at":"C","gait":"trot","movement":"Working trot"},
     {"at":"E","gait":"trot","movement":"Circle left 20 meters"},
     {"at":"A","gait":"trot","movement":"Down the center line"},
     {"at":"X","gait":"halt","movement":"Halt and salute"}]'::jsonb, false),
  (null, 'Sample training level ride (20x60)', 'dressage-20x60', 'Dressage',
   'A practice ride we wrote for HorseGPT with trot and canter. It is not an official test.',
   '[{"at":"A","gait":"trot","movement":"Enter working trot"},
     {"at":"X","gait":"halt","movement":"Halt and salute, proceed in working trot"},
     {"at":"C","gait":"trot","movement":"Track left"},
     {"at":"H","gait":"trot","movement":"Working trot"},
     {"at":"E","gait":"trot","movement":"Circle left 20 meters"},
     {"at":"K","gait":"trot","movement":"Working trot"},
     {"at":"A","gait":"canter","movement":"Working canter left lead"},
     {"at":"B","gait":"canter","movement":"Circle left 20 meters"},
     {"at":"M","gait":"trot","movement":"Working trot"},
     {"at":"C","gait":"walk","movement":"Medium walk"},
     {"at":"E","gait":"walk","movement":"Free walk on a long rein across the diagonal to K"},
     {"at":"K","gait":"walk","movement":"Medium walk"},
     {"at":"A","gait":"trot","movement":"Working trot, down the center line"},
     {"at":"G","gait":"halt","movement":"Halt and salute"}]'::jsonb, false),
  (null, 'Sample horsemanship pattern', 'western', 'Western',
   'A practice pattern we wrote for HorseGPT, using four cones. It is not an official class pattern.',
   '[{"at":"start","gait":"walk","movement":"Start at the start marker"},
     {"at":"C1","gait":"jog","movement":"Jog to cone 1"},
     {"at":"C2","gait":"lope","movement":"Lope a circle to the right around cone 2"},
     {"at":"C3","gait":"lope","movement":"Change leads at cone 3 and lope to the left"},
     {"at":"C4","gait":"stop","movement":"Stop at cone 4, back three steps"},
     {"at":"C4","gait":"turn","movement":"Quarter turn to the left"},
     {"at":"end","gait":"walk","movement":"Walk to the judge and finish"}]'::jsonb, false);
