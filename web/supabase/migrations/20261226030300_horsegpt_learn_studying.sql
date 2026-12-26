-- What a learner needs: notes and bookmarks, questions under a lesson, course reviews, certificates, study cards, a daily review that brings back
-- missed questions, and a daily goal with a streak. Each function checks who is asking; nobody reads another member's private rows.
-- Undo: supabase/undo/UNDO_20261226030300_horsegpt_learn_studying.sql

create or replace function horsegpt.learn_today()
returns date language sql stable security definer set search_path to '' as $$
  select (now() at time zone coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'learn_day_timezone'), 'UTC'))::date;
$$;

-- ---------- notes and bookmarks ----------
create or replace function horsegpt.learn_note_save(p_id uuid, p_lesson uuid, p_chunk uuid, p_body text, p_seconds integer, p_shared boolean)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_letters integer := horsegpt.setting_int('learn_note_letters', 2000); v_max integer := horsegpt.setting_int('learn_notes_max', 2000);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if char_length(coalesce(p_body, '')) > v_letters then raise exception 'HG_TOO_LONG: a note can hold % letters', v_letters using errcode = '22023'; end if;
  if v_id is not null then
    update horsegpt.learn_notes set body = btrim(coalesce(p_body, '')), shared = coalesce(p_shared, shared), at_seconds = coalesce(p_seconds, at_seconds), updated_at = now()
     where id = v_id and user_id = v_uid;
    if not found then raise exception 'HG_NOT_FOUND: that note is not available' using errcode = '42501'; end if;
    return v_id;
  end if;
  if num_nonnulls(p_lesson, p_chunk) <> 1 or (p_lesson is not null and not horsegpt.learn_lesson_ok(p_lesson))
     or (p_chunk is not null and not exists (select 1 from horsegpt.knowledge_chunks c where c.id = p_chunk)) then
    raise exception 'HG_NOT_FOUND: that page is not available' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_notes:' || v_uid::text, 0));
  if (select count(*) from horsegpt.learn_notes n where n.user_id = v_uid) >= v_max then raise exception 'HG_NOTE_LIMIT: you can keep % notes', v_max using errcode = '54000'; end if;
  insert into horsegpt.learn_notes (user_id, lesson_id, chunk_id, body, at_seconds, shared)
  values (v_uid, p_lesson, p_chunk, btrim(coalesce(p_body, '')), p_seconds, coalesce(p_shared, false)) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.learn_note_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  delete from horsegpt.learn_notes n where n.id = p_id and n.user_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND: that note is not available' using errcode = '42501'; end if;
end $$;

-- Notes on one lesson or one rulebook passage: the member's own, then ones other people shared.
create or replace function horsegpt.learn_notes_on(p_lesson uuid default null, p_chunk uuid default null)
returns table (id uuid, body text, at_seconds integer, shared boolean, mine boolean, author_name text, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select n.id, n.body, n.at_seconds, n.shared, n.user_id = (select auth.uid()), horsegpt.learn_author_name(n.user_id), n.created_at
    from horsegpt.learn_notes n
   where horsegpt.is_member() and case when p_lesson is not null then n.lesson_id = p_lesson and horsegpt.learn_lesson_ok(p_lesson) else n.chunk_id = p_chunk end
     and (n.user_id = (select auth.uid()) or (n.shared and n.hidden_at is null and n.body <> '' and horsegpt.account_active(n.user_id)
          and not horsegpt.blocked_either(n.user_id) and horsegpt.test_row_visible(n.user_id)))
   order by n.user_id = (select auth.uid()) desc, n.at_seconds nulls last, n.created_at desc limit 200;
$$;

-- Everything the member wrote down or marked, newest first.
create or replace function horsegpt.learn_notes_mine(p_q text default null)
returns table (id uuid, body text, at_seconds integer, shared boolean, place text, link text, updated_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select n.id, n.body, n.at_seconds, n.shared, coalesce(c.title || ': ' || l.title, s.title || coalesce(': ' || k.heading, '')),
         coalesce('/learn/courses/' || c.slug || '/' || l.slug, '/rules/passage/' || k.id::text), n.updated_at
    from horsegpt.learn_notes n
    left join horsegpt.learn_lessons l on l.id = n.lesson_id left join horsegpt.learn_courses c on c.id = l.course_id
    left join horsegpt.knowledge_chunks k on k.id = n.chunk_id left join horsegpt.knowledge_sources s on s.id = k.source_id
   where n.user_id = (select auth.uid()) and horsegpt.is_member()
     and (nullif(btrim(p_q), '') is null or strpos(lower(concat_ws(' ', n.body, c.title, l.title, s.title, k.heading)), lower(btrim(p_q))) > 0)
   order by n.updated_at desc limit 300;
$$;

-- ---------- questions under a lesson ----------
create or replace function horsegpt.learn_talk_add(p_lesson uuid, p_body text, p_parent uuid default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_teacher uuid; v_link text; v_title text; v_to uuid;
        v_letters integer := horsegpt.setting_int('learn_talk_letters', 1000); v_max integer := horsegpt.setting_int('learn_talk_per_day', 50);
begin
  if not horsegpt.learn_lesson_ok(p_lesson) or not horsegpt.flag_on('learn_talk') then raise exception 'HG_NOT_FOUND: that lesson is not available' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and v_letters then raise exception 'HG_TOO_LONG: a question can hold % letters', v_letters using errcode = '22023'; end if;
  select c.author_id, '/learn/courses/' || c.slug || '/' || l.slug, l.title into v_teacher, v_link, v_title
    from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id where l.id = p_lesson;
  if v_teacher is not null and horsegpt.blocked_either(v_teacher) then raise exception 'HG_NOT_FOUND: that lesson is not available' using errcode = '42501'; end if;
  if p_parent is not null then
    select t.author_id into v_to from horsegpt.learn_talk t where t.id = p_parent and t.lesson_id = p_lesson and t.parent_id is null and t.hidden_at is null;
    if v_to is null or horsegpt.blocked_either(v_to) then raise exception 'HG_NOT_FOUND: that question is not available' using errcode = '42501'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_talk:' || v_uid::text, 0));
  if (select count(*) from horsegpt.learn_talk t where t.author_id = v_uid and t.created_at > now() - interval '1 day') >= v_max then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_max using errcode = '54000'; end if;
  insert into horsegpt.learn_talk (lesson_id, author_id, parent_id, body) values (p_lesson, v_uid, p_parent, btrim(p_body)) returning id into v_id;
  if v_to is not null then
    perform horsegpt.notify(v_to, 'comments', 'learn_answer', 'New answer to your question in ' || v_title, left(btrim(p_body), 300), v_link || '#talk', v_uid, 'learn_talk', v_id);
  end if;
  if v_teacher is not null and v_teacher is distinct from v_to then
    perform horsegpt.notify(v_teacher, 'comments', 'learn_question', case when p_parent is null then 'New question in ' else 'New answer in ' end || v_title, left(btrim(p_body), 300), v_link || '#talk', v_uid, 'learn_talk', v_id);
  end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_talk_list(p_lesson uuid)
returns table (id uuid, parent_id uuid, body text, mine boolean, teacher boolean, author_name text, pinned boolean, can_pin boolean, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select t.id, t.parent_id, t.body, t.author_id = (select auth.uid()), t.author_id = c.author_id, horsegpt.learn_author_name(t.author_id), t.pinned_at is not null,
         horsegpt.learn_course_editable(c.id), t.created_at
    from horsegpt.learn_talk t join horsegpt.learn_lessons l on l.id = t.lesson_id join horsegpt.learn_courses c on c.id = l.course_id
   where t.lesson_id = p_lesson and horsegpt.learn_lesson_ok(p_lesson) and horsegpt.flag_on('learn_talk')
     and (t.author_id = (select auth.uid()) or (t.hidden_at is null and horsegpt.account_active(t.author_id) and not horsegpt.blocked_either(t.author_id) and horsegpt.test_row_visible(t.author_id)))
   order by t.pinned_at desc nulls last, t.created_at limit 500;
$$;

-- What can be done to a question: its writer or an editor removes it, the teacher pins it.
create or replace function horsegpt.learn_talk_do(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_course uuid; v_author uuid;
begin
  select l.course_id, t.author_id into v_course, v_author from horsegpt.learn_talk t join horsegpt.learn_lessons l on l.id = t.lesson_id where t.id = p_id;
  if v_course is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: that question is not available' using errcode = '42501'; end if;
  if p_action = 'remove' and (v_author = (select auth.uid()) or horsegpt.learn_course_editable(v_course)) then delete from horsegpt.learn_talk where id = p_id;
  elsif p_action in ('pin', 'unpin') and horsegpt.learn_course_editable(v_course) then
    update horsegpt.learn_talk set pinned_at = case when p_action = 'pin' then now() end where id = p_id and parent_id is null;
  else raise exception 'HG_NOT_YOURS: you cannot change that' using errcode = '42501'; end if;
end $$;

-- ---------- reviews ----------
create or replace function horsegpt.learn_review_save(p_course uuid, p_stars integer, p_body text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_author uuid; v_letters integer := horsegpt.setting_int('learn_review_letters', 1000);
begin
  select c.author_id into v_author from horsegpt.learn_courses c where c.id = p_course;
  if not horsegpt.learn_course_visible(p_course) or not horsegpt.flag_on('learn_reviews') then raise exception 'HG_NOT_FOUND: that course is not available' using errcode = '42501'; end if;
  if v_author = v_uid then raise exception 'HG_OWN_COURSE: you cannot review your own course' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.learn_progress p where p.user_id = v_uid and p.course_id = p_course and p.done_at is not null)
     and not horsegpt.learn_bought('course', p_course) then raise exception 'HG_TAKE_FIRST: finish a lesson first' using errcode = '42501'; end if;
  if char_length(coalesce(p_body, '')) > v_letters then raise exception 'HG_TOO_LONG: a review can hold % letters', v_letters using errcode = '22023'; end if;
  insert into horsegpt.learn_reviews as r (course_id, author_id, stars, body) values (p_course, v_uid, p_stars::smallint, btrim(coalesce(p_body, '')))
  on conflict (course_id, author_id) do update set stars = excluded.stars, body = excluded.body, updated_at = now();
  if v_author is not null then
    perform horsegpt.notify(v_author, 'comments', 'learn_review', 'New review: ' || p_stars || ' of 5 stars', nullif(left(btrim(coalesce(p_body, '')), 300), ''),
                            (select '/learn/courses/' || c.slug || '#reviews' from horsegpt.learn_courses c where c.id = p_course), v_uid, 'learn_course', p_course);
  end if;
end $$;

create or replace function horsegpt.learn_review_reply(p_review uuid, p_reply text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_course uuid; v_letters integer := horsegpt.setting_int('learn_review_letters', 1000);
begin
  select r.course_id into v_course from horsegpt.learn_reviews r where r.id = p_review;
  if v_course is null or not exists (select 1 from horsegpt.learn_courses c where c.id = v_course and c.author_id = (select auth.uid())) or not horsegpt.is_member() then
    raise exception 'HG_NOT_YOURS: only the teacher can reply' using errcode = '42501'; end if;
  if char_length(coalesce(p_reply, '')) > v_letters then raise exception 'HG_TOO_LONG: a reply can hold % letters', v_letters using errcode = '22023'; end if;
  update horsegpt.learn_reviews set reply = nullif(btrim(coalesce(p_reply, '')), ''), replied_at = case when nullif(btrim(coalesce(p_reply, '')), '') is not null then now() end where id = p_review;
end $$;

create or replace function horsegpt.learn_review_remove(p_course uuid)
returns void language sql security definer set search_path to '' as $$
  delete from horsegpt.learn_reviews r where r.course_id = p_course and r.author_id = (select auth.uid()) and horsegpt.is_member();
$$;

create or replace function horsegpt.learn_reviews_list(p_course uuid)
returns table (id uuid, stars integer, body text, reply text, mine boolean, author_name text, can_reply boolean, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select r.id, r.stars::integer, r.body, r.reply, r.author_id = (select auth.uid()), horsegpt.learn_author_name(r.author_id), c.author_id = (select auth.uid()), r.updated_at
    from horsegpt.learn_reviews r join horsegpt.learn_courses c on c.id = r.course_id
   where r.course_id = p_course and horsegpt.learn_course_visible(p_course) and horsegpt.flag_on('learn_reviews')
     and (r.author_id = (select auth.uid()) or (r.hidden_at is null and horsegpt.account_active(r.author_id) and not horsegpt.blocked_either(r.author_id) and horsegpt.test_row_visible(r.author_id)))
   order by r.author_id = (select auth.uid()) desc, r.updated_at desc limit 200;
$$;

-- ---------- the daily goal and streak ----------
create or replace function horsegpt.learn_day_add(p_user uuid, p_seconds integer)
returns void language plpgsql security definer set search_path to '' as $$
declare v_day date := horsegpt.learn_today(); h horsegpt.learn_habits; v_missed integer; v_streak integer; v_freezes integer;
begin
  if p_user is null then return; end if;
  insert into horsegpt.learn_habits (user_id, goal_minutes) values (p_user, horsegpt.setting_int('learn_goal_minutes', 10)) on conflict (user_id) do nothing;
  select x.* into h from horsegpt.learn_habits x where x.user_id = p_user for update;
  insert into horsegpt.learn_days as d (user_id, day, seconds) values (p_user, v_day, greatest(p_seconds, 0))
  on conflict (user_id, day) do update set seconds = d.seconds + excluded.seconds;
  if h.last_day is not null and h.last_day >= v_day then return; end if;
  v_missed := v_day - h.last_day - 1;
  v_freezes := h.freezes;
  if h.last_day is null or v_missed > v_freezes then v_streak := 1;
  else
    v_streak := h.streak + 1;
    v_freezes := v_freezes - v_missed;
    insert into horsegpt.learn_days (user_id, day, saved) select p_user, h.last_day + g, true from generate_series(1, v_missed) g on conflict (user_id, day) do nothing;
  end if;
  if v_streak % horsegpt.setting_int('learn_freeze_every', 7) = 0 then v_freezes := least(v_freezes + 1, horsegpt.setting_int('learn_freezes_max', 2)); end if;
  update horsegpt.learn_habits set streak = v_streak, best_streak = greatest(best_streak, v_streak), last_day = v_day, freezes = v_freezes, updated_at = now() where user_id = p_user;
end $$;

-- A lesson counts its minutes the first time it is finished; each quiz question counts a set number of seconds.
create or replace function horsegpt.learn_day_from_lesson()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.done_at is not null and (tg_op = 'INSERT' or old.done_at is null) then
    perform horsegpt.learn_day_add(new.user_id, coalesce((select l.minutes * 60 from horsegpt.learn_lessons l where l.id = new.lesson_id), 0));
  end if;
  return null;
end $$;
create trigger learn_progress_day after insert or update of done_at on horsegpt.learn_progress for each row execute function horsegpt.learn_day_from_lesson();

-- A finished quiz counts for the day, and each question missed comes back in the next daily review.
create or replace function horsegpt.learn_recall_from_quiz()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.learn_day_add(new.user_id, new.total * horsegpt.setting_int('learn_card_seconds', 20));
  insert into horsegpt.learn_recall as r (user_id, question_id, due_on)
  select new.user_id, q.id, horsegpt.learn_today() + 1
    from (select x.id, x.answer, row_number() over (order by x.position) as nth from horsegpt.learn_quiz_questions x where x.quiz_id = new.quiz_id) q
   where new.answers[q.nth] is distinct from q.answer
  on conflict (user_id, question_id) do update set step = 0, due_on = excluded.due_on;
  return null;
end $$;
create trigger learn_quiz_attempts_recall after insert on horsegpt.learn_quiz_attempts for each row execute function horsegpt.learn_recall_from_quiz();

create or replace function horsegpt.learn_habit_get()
returns jsonb language sql stable security definer set search_path to '' as $$
  select case when horsegpt.is_member() then jsonb_build_object(
    'goal_minutes', coalesce(h.goal_minutes, horsegpt.setting_int('learn_goal_minutes', 10)), 'topics', coalesce(to_jsonb(h.topics), '[]'::jsonb), 'level', h.level, 'aim', h.aim,
    'set_up', h.set_up_at is not null, 'freezes', coalesce(h.freezes, 0), 'best_streak', coalesce(h.best_streak, 0),
    'streak', case when h.last_day >= t.day - 1 - h.freezes then h.streak else 0 end,
    'done_today', coalesce(h.last_day = t.day, false),
    'today_minutes', coalesce((select d.seconds / 60 from horsegpt.learn_days d where d.user_id = (select auth.uid()) and d.day = t.day), 0),
    'due', (select count(*) from horsegpt.learn_recall r where r.user_id = (select auth.uid()) and r.due_on <= t.day),
    'week', (select jsonb_agg(jsonb_build_object('day', g.d::date, 'minutes', coalesce(d.seconds / 60, 0), 'learned', d.id is not null and not d.saved, 'saved', coalesce(d.saved, false)) order by g.d)
               from generate_series(t.day - 6, t.day, interval '1 day') g(d) left join horsegpt.learn_days d on d.user_id = (select auth.uid()) and d.day = g.d::date)) end
    from (select horsegpt.learn_today() as day) t left join horsegpt.learn_habits h on h.user_id = (select auth.uid());
$$;

create or replace function horsegpt.learn_habit_set(p_goal integer, p_topics text[] default '{}', p_level text default null, p_aim text default null)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  insert into horsegpt.learn_habits as h (user_id, goal_minutes, topics, level, aim, set_up_at)
  values ((select auth.uid()), p_goal, coalesce(p_topics, '{}'), nullif(p_level, ''), nullif(btrim(coalesce(p_aim, '')), ''), now())
  on conflict (user_id) do update set goal_minutes = excluded.goal_minutes, topics = excluded.topics, level = excluded.level, aim = excluded.aim, set_up_at = coalesce(h.set_up_at, now()), updated_at = now();
end $$;

-- ---------- study cards ----------
create or replace function horsegpt.learn_deck_ok(p_deck uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.learn_decks d where d.id = p_deck and (d.owner_id = (select auth.uid()) or horsegpt.is_admin()
    or (d.shared and d.hidden_at is null and horsegpt.account_active(d.owner_id) and not horsegpt.blocked_either(d.owner_id) and horsegpt.test_row_visible(d.owner_id))));
$$;

-- Saves a deck with all its cards at once. A card that keeps its id keeps its place in everybody's reviews.
create or replace function horsegpt.learn_deck_save(p_id uuid, p_title text, p_topic text, p_shared boolean, p_course uuid, p_cards jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_max integer := horsegpt.setting_int('learn_deck_cards_max', 200); v_decks integer := horsegpt.setting_int('learn_decks_max', 100);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if jsonb_typeof(p_cards) is distinct from 'array' or jsonb_array_length(p_cards) < 1 then raise exception 'HG_NO_CARDS: add at least one card' using errcode = '22023'; end if;
  if jsonb_array_length(p_cards) > v_max then raise exception 'HG_CARD_LIMIT: a deck can hold % cards', v_max using errcode = '54000'; end if;
  if p_course is not null and not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: that course is not yours' using errcode = '42501'; end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('learn_decks:' || v_uid::text, 0));
    if (select count(*) from horsegpt.learn_decks d where d.owner_id = v_uid) >= v_decks then raise exception 'HG_DECK_LIMIT: you can keep % decks', v_decks using errcode = '54000'; end if;
    insert into horsegpt.learn_decks (owner_id, title, topic, shared, course_id) values (v_uid, btrim(p_title), p_topic, coalesce(p_shared, true), p_course) returning id into v_id;
  else
    update horsegpt.learn_decks set title = btrim(p_title), topic = p_topic, shared = coalesce(p_shared, shared), course_id = p_course where id = v_id and owner_id = v_uid;
    if not found then raise exception 'HG_NOT_YOURS: that deck is not yours' using errcode = '42501'; end if;
  end if;
  delete from horsegpt.learn_cards c where c.deck_id = v_id and c.id::text not in (select coalesce(x ->> 'id', '') from jsonb_array_elements(p_cards) x);
  update horsegpt.learn_cards c set front = btrim(x.i ->> 'front'), back = btrim(x.i ->> 'back'), position = x.n
    from jsonb_array_elements(p_cards) with ordinality x(i, n) where c.deck_id = v_id and c.id::text = x.i ->> 'id';
  insert into horsegpt.learn_cards (deck_id, position, front, back)
  select v_id, x.n, btrim(x.i ->> 'front'), btrim(x.i ->> 'back') from jsonb_array_elements(p_cards) with ordinality x(i, n)
   where not exists (select 1 from horsegpt.learn_cards c where c.deck_id = v_id and c.id::text = x.i ->> 'id');
  return v_id;
end $$;

create or replace function horsegpt.learn_deck_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  delete from horsegpt.learn_decks d where d.id = p_id and d.owner_id = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_YOURS: that deck is not yours' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.learn_decks_list(p_topic text default null, p_course uuid default null)
returns table (id uuid, title text, topic text, card_count integer, mine boolean, shared boolean, studying boolean, due integer, author_name text)
language sql stable security definer set search_path to '' as $$
  select d.id, d.title, d.topic, (select count(*)::integer from horsegpt.learn_cards c where c.deck_id = d.id), d.owner_id = (select auth.uid()), d.shared,
         coalesce(s.n, 0) > 0, coalesce(s.due, 0)::integer, horsegpt.learn_author_name(d.owner_id)
    from horsegpt.learn_decks d
    left join lateral (select count(*) as n, count(*) filter (where r.due_on <= horsegpt.learn_today()) as due from horsegpt.learn_recall r join horsegpt.learn_cards c on c.id = r.card_id
                        where c.deck_id = d.id and r.user_id = (select auth.uid())) s on true
   where horsegpt.learn_deck_ok(d.id) and (p_topic is null or d.topic = p_topic) and (p_course is null or d.course_id = p_course)
   order by d.owner_id = (select auth.uid()) desc, coalesce(s.n, 0) > 0 desc, d.created_at desc limit 200;
$$;

create or replace function horsegpt.learn_deck_get(p_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', d.id, 'title', d.title, 'topic', d.topic, 'shared', d.shared, 'course_id', d.course_id, 'mine', d.owner_id = (select auth.uid()), 'hidden', d.hidden_at is not null,
    'author_name', horsegpt.learn_author_name(d.owner_id),
    'studying', exists (select 1 from horsegpt.learn_recall r join horsegpt.learn_cards c on c.id = r.card_id where c.deck_id = d.id and r.user_id = (select auth.uid())),
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'front', c.front, 'back', c.back) order by c.position, c.id) from horsegpt.learn_cards c where c.deck_id = d.id), '[]'::jsonb))
    from horsegpt.learn_decks d where d.id = p_id and horsegpt.learn_deck_ok(d.id);
$$;

-- Start or stop having a deck's cards come up in the daily review.
create or replace function horsegpt.learn_deck_study(p_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  if p_on then
    if not horsegpt.learn_deck_ok(p_id) then raise exception 'HG_NOT_FOUND: that deck is not available' using errcode = '42501'; end if;
    insert into horsegpt.learn_recall (user_id, card_id, due_on) select (select auth.uid()), c.id, horsegpt.learn_today() from horsegpt.learn_cards c where c.deck_id = p_id
    on conflict (user_id, card_id) do nothing;
  else
    delete from horsegpt.learn_recall r using horsegpt.learn_cards c where c.id = r.card_id and c.deck_id = p_id and r.user_id = (select auth.uid());
  end if;
end $$;

-- What is due today: cards from decks the member studies, and quiz questions they missed.
create or replace function horsegpt.learn_recall_due()
returns table (id uuid, kind text, front text, back text, choices text[], answer integer, source text)
language sql stable security definer set search_path to '' as $$
  select r.id, case when r.card_id is not null then 'card' else 'question' end, coalesce(c.front, q.prompt), coalesce(c.back, nullif(q.explanation, ''), q.choices[q.answer + 1]),
         q.choices, q.answer::integer, coalesce(d.title, z.title)
    from horsegpt.learn_recall r
    left join horsegpt.learn_cards c on c.id = r.card_id left join horsegpt.learn_decks d on d.id = c.deck_id
    left join horsegpt.learn_quiz_questions q on q.id = r.question_id left join horsegpt.learn_quizzes z on z.id = q.quiz_id
   where r.user_id = (select auth.uid()) and horsegpt.is_member() and r.due_on <= horsegpt.learn_today()
     and case when r.card_id is not null then horsegpt.learn_deck_ok(d.id) else horsegpt.learn_quiz_visible(q.quiz_id) end
   order by r.due_on, r.step, r.id limit horsegpt.setting_int('learn_recall_shown', 20);
$$;

create or replace function horsegpt.learn_recall_answer(p_id uuid, p_right boolean)
returns date language plpgsql security definer set search_path to '' as $$
declare v_step integer; v_days integer[]; v_due date; v_user uuid := (select auth.uid());
begin
  select r.step into v_step from horsegpt.learn_recall r where r.id = p_id and r.user_id = v_user and r.due_on <= horsegpt.learn_today() for update;
  if v_step is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: that card is not due' using errcode = '42501'; end if;
  select array_agg(x::integer order by n) into v_days
    from regexp_split_to_table((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'learn_recall_days'), '[^0-9]+') with ordinality y(x, n) where x ~ '^[0-9]{1,3}$';
  v_days := coalesce(v_days, '{1}');
  v_step := case when p_right then least(v_step + 1, cardinality(v_days)) else 0 end;
  v_due := horsegpt.learn_today() + greatest(1, v_days[greatest(v_step, 1)]);
  update horsegpt.learn_recall set step = v_step, due_on = v_due, answered_at = now(), right_count = right_count + (p_right)::integer, wrong_count = wrong_count + (not p_right)::integer where id = p_id;
  perform horsegpt.learn_day_add(v_user, horsegpt.setting_int('learn_card_seconds', 20));
  return v_due;
end $$;

-- ---------- certificates ----------
-- What stands between the member and the certificate for a course.
create or replace function horsegpt.learn_certificate_state(p_course uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('lessons', l.n, 'done', d.n, 'quiz', q.id is not null, 'best_percent', b.pct, 'need_percent', horsegpt.setting_int('learn_certificate_percent', 80),
    'ready', horsegpt.flag_on('learn_certificates') and l.n > 0 and d.n >= l.n and (q.id is null or coalesce(b.pct, 0) >= horsegpt.setting_int('learn_certificate_percent', 80)),
    'code', (select c.code from horsegpt.learn_certificates c where c.user_id = (select auth.uid()) and c.course_id = p_course))
    from (select count(*) as n from horsegpt.learn_lessons x where x.course_id = p_course) l,
         (select count(*) as n from horsegpt.learn_progress p where p.course_id = p_course and p.user_id = (select auth.uid()) and p.done_at is not null) d
    left join (select z.id from horsegpt.learn_quizzes z where z.course_id = p_course and exists (select 1 from horsegpt.learn_quiz_questions y where y.quiz_id = z.id)) q on true
    left join lateral (select floor(max(100.0 * a.score / nullif(a.total, 0)))::integer as pct from horsegpt.learn_quiz_attempts a where a.quiz_id = q.id and a.user_id = (select auth.uid())) b on true
   where horsegpt.learn_course_visible(p_course);
$$;

create or replace function horsegpt.learn_certificate_claim(p_course uuid)
returns text language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_state jsonb := horsegpt.learn_certificate_state(p_course); v_code text;
begin
  if v_state is null then raise exception 'HG_NOT_FOUND: that course is not available' using errcode = '42501'; end if;
  if v_state ->> 'code' is not null then return v_state ->> 'code'; end if;
  if not (v_state ->> 'ready')::boolean then raise exception 'HG_NOT_FINISHED: finish the lessons and the quiz first' using errcode = '22023'; end if;
  v_code := upper(substr(md5(gen_random_uuid()::text || gen_random_uuid()::text), 1, 10));
  insert into horsegpt.learn_certificates (user_id, course_id, course_title, teacher_id, code)
  select v_uid, c.id, c.title, c.author_id, v_code from horsegpt.learn_courses c where c.id = p_course
  on conflict (user_id, course_id) do update set course_title = learn_certificates.course_title returning code into v_code;
  return v_code;
end $$;

-- Check a certificate by its code. The learner sees their full name; everybody else sees the name the learner shows in the app, and a rider under 18 isn't named.
create or replace function horsegpt.learn_certificate_get(p_code text)
returns table (code text, course_title text, course_link text, teacher_name text, learner_name text, issued_at timestamptz, mine boolean, shared boolean)
language sql stable security definer set search_path to '' as $$
  select c.code, c.course_title, case when horsegpt.learn_course_visible(k.id) then '/learn/courses/' || k.slug end, horsegpt.learn_author_name(c.teacher_id),
         case when c.user_id = (select auth.uid()) then a.first_name || ' ' || a.last_name else horsegpt.learn_author_name(c.user_id) end,
         c.issued_at, c.user_id = (select auth.uid()), c.shared
    from horsegpt.learn_certificates c join horsegpt.accounts a on a.user_id = c.user_id left join horsegpt.learn_courses k on k.id = c.course_id
   where c.code = upper(btrim(p_code)) and horsegpt.is_member() and horsegpt.flag_on('learn_certificates')
     and (c.user_id = (select auth.uid()) or (c.shared and horsegpt.account_active(c.user_id) and not horsegpt.blocked_either(c.user_id)));
$$;

create or replace function horsegpt.learn_certificate_share(p_code text, p_shared boolean)
returns void language sql security definer set search_path to '' as $$
  update horsegpt.learn_certificates c set shared = p_shared where c.code = p_code and c.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- ---------- levels, outside certificates and class hours ----------
create or replace function horsegpt.learn_credential_save(p_id uuid, p_kind text, p_title text, p_issuer text, p_hours numeric, p_earned date, p_expires date, p_file text, p_shared boolean)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_max integer := horsegpt.setting_int('learn_credentials_max', 300);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if p_file is not null and split_part(p_file, '/', 1) <> v_uid::text then raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501'; end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('learn_credentials:' || v_uid::text, 0));
    if (select count(*) from horsegpt.learn_credentials c where c.user_id = v_uid) >= v_max then raise exception 'HG_CREDENTIAL_LIMIT: you can keep % of these', v_max using errcode = '54000'; end if;
    insert into horsegpt.learn_credentials (user_id, kind, title, issuer, hours, earned_on, expires_on, file_path, shared)
    values (v_uid, p_kind, btrim(p_title), coalesce(btrim(p_issuer), ''), p_hours, p_earned, p_expires, p_file, coalesce(p_shared, true)) returning id into v_id;
  else
    update horsegpt.learn_credentials set kind = p_kind, title = btrim(p_title), issuer = coalesce(btrim(p_issuer), ''), hours = p_hours, earned_on = p_earned, expires_on = p_expires,
           file_path = coalesce(p_file, file_path), shared = coalesce(p_shared, shared) where id = v_id and user_id = v_uid;
    if not found then raise exception 'HG_NOT_YOURS: that record is not yours' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_credential_remove(p_id uuid)
returns void language sql security definer set search_path to '' as $$
  delete from horsegpt.learn_credentials c where c.id = p_id and c.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- Who may call these. The helpers that only other functions use stay closed to everybody.
revoke all on function horsegpt.learn_today(),
  horsegpt.learn_note_save(uuid, uuid, uuid, text, integer, boolean),
  horsegpt.learn_note_remove(uuid),
  horsegpt.learn_notes_on(uuid, uuid),
  horsegpt.learn_notes_mine(text),
  horsegpt.learn_talk_add(uuid, text, uuid),
  horsegpt.learn_talk_list(uuid),
  horsegpt.learn_talk_do(uuid, text),
  horsegpt.learn_review_save(uuid, integer, text),
  horsegpt.learn_review_reply(uuid, text),
  horsegpt.learn_review_remove(uuid),
  horsegpt.learn_reviews_list(uuid),
  horsegpt.learn_day_add(uuid, integer),
  horsegpt.learn_day_from_lesson(),
  horsegpt.learn_recall_from_quiz(),
  horsegpt.learn_habit_get(),
  horsegpt.learn_habit_set(integer, text[], text, text),
  horsegpt.learn_deck_ok(uuid),
  horsegpt.learn_deck_save(uuid, text, text, boolean, uuid, jsonb),
  horsegpt.learn_deck_remove(uuid),
  horsegpt.learn_decks_list(text, uuid),
  horsegpt.learn_deck_get(uuid),
  horsegpt.learn_deck_study(uuid, boolean),
  horsegpt.learn_recall_due(),
  horsegpt.learn_recall_answer(uuid, boolean),
  horsegpt.learn_certificate_state(uuid),
  horsegpt.learn_certificate_claim(uuid),
  horsegpt.learn_certificate_get(text),
  horsegpt.learn_certificate_share(text, boolean),
  horsegpt.learn_credential_save(uuid, text, text, text, numeric, date, date, text, boolean),
  horsegpt.learn_credential_remove(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.learn_note_save(uuid, uuid, uuid, text, integer, boolean),
  horsegpt.learn_note_remove(uuid),
  horsegpt.learn_notes_on(uuid, uuid),
  horsegpt.learn_notes_mine(text),
  horsegpt.learn_talk_add(uuid, text, uuid),
  horsegpt.learn_talk_list(uuid),
  horsegpt.learn_talk_do(uuid, text),
  horsegpt.learn_review_save(uuid, integer, text),
  horsegpt.learn_review_reply(uuid, text),
  horsegpt.learn_review_remove(uuid),
  horsegpt.learn_reviews_list(uuid),
  horsegpt.learn_habit_get(),
  horsegpt.learn_habit_set(integer, text[], text, text),
  horsegpt.learn_deck_save(uuid, text, text, boolean, uuid, jsonb),
  horsegpt.learn_deck_remove(uuid),
  horsegpt.learn_decks_list(text, uuid),
  horsegpt.learn_deck_get(uuid),
  horsegpt.learn_deck_study(uuid, boolean),
  horsegpt.learn_recall_due(),
  horsegpt.learn_recall_answer(uuid, boolean),
  horsegpt.learn_certificate_state(uuid),
  horsegpt.learn_certificate_claim(uuid),
  horsegpt.learn_certificate_get(text),
  horsegpt.learn_certificate_share(text, boolean),
  horsegpt.learn_credential_save(uuid, text, text, text, numeric, date, date, text, boolean),
  horsegpt.learn_credential_remove(uuid)
  to authenticated;
grant execute on function horsegpt.learn_today(),
  horsegpt.learn_note_save(uuid, uuid, uuid, text, integer, boolean),
  horsegpt.learn_note_remove(uuid),
  horsegpt.learn_notes_on(uuid, uuid),
  horsegpt.learn_notes_mine(text),
  horsegpt.learn_talk_add(uuid, text, uuid),
  horsegpt.learn_talk_list(uuid),
  horsegpt.learn_talk_do(uuid, text),
  horsegpt.learn_review_save(uuid, integer, text),
  horsegpt.learn_review_reply(uuid, text),
  horsegpt.learn_review_remove(uuid),
  horsegpt.learn_reviews_list(uuid),
  horsegpt.learn_day_add(uuid, integer),
  horsegpt.learn_habit_get(),
  horsegpt.learn_habit_set(integer, text[], text, text),
  horsegpt.learn_deck_ok(uuid),
  horsegpt.learn_deck_save(uuid, text, text, boolean, uuid, jsonb),
  horsegpt.learn_deck_remove(uuid),
  horsegpt.learn_decks_list(text, uuid),
  horsegpt.learn_deck_get(uuid),
  horsegpt.learn_deck_study(uuid, boolean),
  horsegpt.learn_recall_due(),
  horsegpt.learn_recall_answer(uuid, boolean),
  horsegpt.learn_certificate_state(uuid),
  horsegpt.learn_certificate_claim(uuid),
  horsegpt.learn_certificate_get(text),
  horsegpt.learn_certificate_share(text, boolean),
  horsegpt.learn_credential_save(uuid, text, text, text, numeric, date, date, text, boolean),
  horsegpt.learn_credential_remove(uuid)
  to service_role;
