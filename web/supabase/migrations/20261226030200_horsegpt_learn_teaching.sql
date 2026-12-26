-- What a teacher needs in Learn: put lessons in order, change a quiz question, add handouts and programs, tell followers once when a course goes up,
-- and see how the course is doing. Editing a course, lesson or video goes through the table rules that already check who owns it.
-- Undo: supabase/undo/UNDO_20261226030200_horsegpt_learn_teaching.sql

-- May the signed-in member open this lesson: they can see its course, and it is free, bought or a free preview.
create or replace function horsegpt.learn_lesson_ok(p_lesson uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and coalesce((select horsegpt.learn_course_visible(l.course_id) and horsegpt.learn_lesson_open(l.id, l.course_id)
                                              from horsegpt.learn_lessons l where l.id = p_lesson), false);
$$;

create or replace function horsegpt.learn_lesson_move(p_lesson uuid, p_up boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare v_course uuid; v_pos integer; v_other uuid; v_other_pos integer;
begin
  select l.course_id, l.position into v_course, v_pos from horsegpt.learn_lessons l where l.id = p_lesson;
  if v_course is null or not horsegpt.learn_course_editable(v_course) then raise exception 'HG_NOT_YOURS: that lesson is not yours' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_order:' || v_course::text, 0));
  select l.position into v_pos from horsegpt.learn_lessons l where l.id = p_lesson;
  select l.id, l.position into v_other, v_other_pos from horsegpt.learn_lessons l
   where l.course_id = v_course and l.id <> p_lesson and case when p_up then (l.position, l.id) < (v_pos, p_lesson) else (l.position, l.id) > (v_pos, p_lesson) end
   order by case when p_up then -l.position else l.position end, case when p_up then l.id end desc, l.id limit 1;
  if v_other is null then return; end if;
  if v_other_pos = v_pos then
    -- Two lessons once shared a number: number the whole course again, then swap.
    update horsegpt.learn_lessons l set position = n.nth
      from (select x.id, row_number() over (order by x.position, x.id) as nth from horsegpt.learn_lessons x where x.course_id = v_course) n
     where l.id = n.id and l.position <> n.nth;
    select l.position into v_pos from horsegpt.learn_lessons l where l.id = p_lesson;
    select l.position into v_other_pos from horsegpt.learn_lessons l where l.id = v_other;
  end if;
  update horsegpt.learn_lessons set position = v_other_pos where id = p_lesson;
  update horsegpt.learn_lessons set position = v_pos where id = v_other;
end $$;

create or replace function horsegpt.learn_question_edit(p_question uuid, p_prompt text, p_choices text[], p_answer integer, p_explanation text default '')
returns void language plpgsql security definer set search_path to '' as $$
declare v_course uuid;
begin
  select q.course_id into v_course from horsegpt.learn_quiz_questions x join horsegpt.learn_quizzes q on q.id = x.quiz_id where x.id = p_question;
  if v_course is null or not horsegpt.learn_course_editable(v_course) then raise exception 'HG_NOT_YOURS: that question is not yours' using errcode = '42501'; end if;
  update horsegpt.learn_quiz_questions
     set prompt = btrim(p_prompt), choices = p_choices, answer = p_answer::smallint, explanation = coalesce(btrim(p_explanation), '')
   where id = p_question;
  if not horsegpt.is_admin() then update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published'; end if;
end $$;

create or replace function horsegpt.learn_handout_add(p_lesson uuid, p_title text, p_path text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_course uuid; v_id uuid; v_max integer := horsegpt.setting_int('learn_handouts_max', 10);
begin
  select l.course_id into v_course from horsegpt.learn_lessons l where l.id = p_lesson;
  if v_course is null or not horsegpt.learn_course_editable(v_course) then raise exception 'HG_NOT_YOURS: that lesson is not yours' using errcode = '42501'; end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> v_uid::text then raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_handouts:' || p_lesson::text, 0));
  if (select count(*) from horsegpt.learn_handouts h where h.lesson_id = p_lesson) >= v_max then
    raise exception 'HG_HANDOUT_LIMIT: a lesson can hold % files', v_max using errcode = '54000'; end if;
  insert into horsegpt.learn_handouts (lesson_id, title, file_path, added_by) values (p_lesson, btrim(p_title), p_path, v_uid) returning id into v_id;
  if not horsegpt.is_admin() then update horsegpt.learn_courses set status = 'submitted' where id = v_course and status = 'published'; end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_handout_remove(p_handout uuid)
returns text language plpgsql security definer set search_path to '' as $$
declare v_path text;
begin
  delete from horsegpt.learn_handouts h using horsegpt.learn_lessons l
   where h.id = p_handout and l.id = h.lesson_id and horsegpt.learn_course_editable(l.course_id) returning h.file_path into v_path;
  if v_path is null then raise exception 'HG_NOT_YOURS: that file is not yours' using errcode = '42501'; end if;
  return v_path;
end $$;

-- The files of a lesson, for whoever can open the lesson.
create or replace function horsegpt.learn_handouts_list(p_lesson uuid)
returns table (id uuid, title text, file_path text) language sql stable security definer set search_path to '' as $$
  select h.id, h.title, h.file_path from horsegpt.learn_handouts h where h.lesson_id = p_lesson and horsegpt.learn_lesson_ok(p_lesson) order by h.created_at, h.id;
$$;

-- The storage rule already asks this function who may open a file in Learn. Same answers as before, plus a lesson's handouts.
create or replace function horsegpt.learn_file_ok(p_name text)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_lessons l where l.audio_path = p_name and horsegpt.learn_course_visible(l.course_id)
               and horsegpt.learn_lesson_open(l.id, l.course_id))
    or exists (select 1 from horsegpt.learn_handouts h where h.file_path = p_name and horsegpt.learn_lesson_ok(h.lesson_id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name
               and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
                    or (v.hidden_at is null and horsegpt.learn_bought('video', v.id)))
               and horsegpt.learn_unlocked('video', v.id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name and v.author_id = (select auth.uid()))
    or exists (select 1 from horsegpt.learn_patterns p where p.file_path = p_name and p.file_shared
               and horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at))
    or exists (select 1 from horsegpt.learn_voice_notes n where n.file_path = p_name and n.rider_id = (select auth.uid())
               and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)));
$$;

-- One line of a program: a day of the week (0 is Monday), what to do and for how long, and for a routine the gait, speed, letter and spot in the arena.
create or replace function horsegpt.learn_program_items_ok(p_items jsonb)
returns boolean language sql immutable set search_path to '' as $$
  select jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) between 1 and 60 and not exists (
    select 1 from jsonb_array_elements(p_items) i
     where jsonb_typeof(i) <> 'object'
        or coalesce(i ->> 'day', '') !~ '^[0-6]$' or coalesce(i ->> 'minutes', '') !~ '^[1-9][0-9]{0,2}$'
        or char_length(btrim(coalesce(i ->> 'exercise', ''))) not between 1 and 120
        or char_length(coalesce(i ->> 'note', '')) > 200 or char_length(coalesce(i ->> 'speed', '')) > 40 or char_length(coalesce(i ->> 'letter', '')) > 4
        or coalesce(i ->> 'gait', 'walk') not in ('halt', 'walk', 'jog', 'trot', 'long trot', 'lope', 'canter', 'gallop', 'back up')
        or coalesce(i ->> 'x', '0') !~ '^[0-9]{1,3}$' or coalesce(i ->> 'y', '0') !~ '^[0-9]{1,3}$'
        or (i - array['day', 'minutes', 'exercise', 'note', 'speed', 'letter', 'gait', 'x', 'y']) <> '{}'::jsonb);
$$;

create or replace function horsegpt.learn_program_save(p_id uuid, p_course uuid, p_kind text, p_title text, p_about text, p_weeks integer, p_items jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_id uuid := p_id; v_max integer := horsegpt.setting_int('learn_programs_max', 10);
begin
  if p_course is null or not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: that course is not yours' using errcode = '42501'; end if;
  if not coalesce(horsegpt.learn_program_items_ok(p_items), false) then raise exception 'HG_STEPS: check the lines of the program' using errcode = '22023'; end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('learn_programs:' || p_course::text, 0));
    if (select count(*) from horsegpt.learn_programs p where p.course_id = p_course) >= v_max then
      raise exception 'HG_PROGRAM_LIMIT: a course can hold % programs', v_max using errcode = '54000'; end if;
    insert into horsegpt.learn_programs (course_id, kind, title, about, weeks, items, position)
    values (p_course, p_kind, btrim(p_title), coalesce(btrim(p_about), ''), p_weeks::smallint, p_items,
            (select coalesce(max(p.position), 0) + 1 from horsegpt.learn_programs p where p.course_id = p_course)) returning id into v_id;
  else
    update horsegpt.learn_programs set kind = p_kind, title = btrim(p_title), about = coalesce(btrim(p_about), ''), weeks = p_weeks::smallint, items = p_items, updated_at = now()
     where id = v_id and course_id = p_course;
    if not found then raise exception 'HG_NOT_FOUND: that program is not available' using errcode = '42501'; end if;
  end if;
  if not horsegpt.is_admin() then update horsegpt.learn_courses set status = 'submitted' where id = p_course and status = 'published'; end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_program_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  delete from horsegpt.learn_programs p where p.id = p_id and horsegpt.learn_course_editable(p.course_id);
  if not found then raise exception 'HG_NOT_YOURS: that program is not yours' using errcode = '42501'; end if;
end $$;

-- A course's programs. The lines stay hidden until the course is free, bought or the reader's own.
create or replace function horsegpt.learn_programs_list(p_course uuid)
returns table (id uuid, kind text, title text, about text, weeks integer, line_count integer, items jsonb, locked boolean)
language sql stable security definer set search_path to '' as $$
  select p.id, p.kind, p.title, p.about, p.weeks::integer, jsonb_array_length(p.items), case when u.ok then p.items end, not u.ok
    from horsegpt.learn_programs p, (select horsegpt.learn_unlocked('course', p_course) as ok) u
   where p.course_id = p_course and horsegpt.learn_course_visible(p_course) order by p.position, p.id;
$$;

-- Put a program on the member's own training plans, for one of their horses or none. The riding app shows and logs it from there.
create or replace function horsegpt.learn_program_load(p_id uuid, p_animal uuid, p_starts date)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v horsegpt.learn_programs; v_id uuid;
begin
  select p.* into v from horsegpt.learn_programs p where p.id = p_id;
  if v.id is null or not horsegpt.is_member() or not horsegpt.learn_course_visible(v.course_id) or not horsegpt.learn_unlocked('course', v.course_id) then
    raise exception 'HG_NOT_FOUND: that program is not available' using errcode = '42501'; end if;
  if p_animal is not null and not horsegpt.can_see_horse(p_animal, 'training') then raise exception 'HG_NOT_FOUND: that horse is not available' using errcode = '42501'; end if;
  insert into horsegpt.training_plans (user_id, animal_id, title, goal, starts_on, weeks, items)
  select v_uid, p_animal, v.title, nullif(left(v.about, 300), ''), coalesce(p_starts, current_date), v.weeks,
         (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('day', (i ->> 'day')::integer, 'exercise', i ->> 'exercise', 'minutes', (i ->> 'minutes')::integer,
                   'note', nullif(left(concat_ws(', ', case when nullif(i ->> 'letter', '') is not null then 'at ' || (i ->> 'letter') end, i ->> 'gait', nullif(i ->> 'speed', ''), nullif(i ->> 'note', '')), 200), ''))) order by n)
            from jsonb_array_elements(v.items) with ordinality x(i, n))
  returning id into v_id;
  return v_id;
end $$;

-- Tell the teacher's followers once, in the app only, when a course first goes up.
create or replace function horsegpt.learn_course_told()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.status = 'published' and old.status <> 'published' and new.told_at is null and new.hidden_at is null and new.author_id is not null then
    new.told_at := now();
    perform horsegpt.notify(f.follower, 'follows', 'learn_course_up', horsegpt.learn_author_name(new.author_id) || ' has a new course: ' || new.title,
                            nullif(new.summary, ''), '/learn/courses/' || new.slug, new.author_id, 'learn_course', new.id)
       from (select f.follower from horsegpt.follows f where f.target_kind = 'member' and f.target_id = new.author_id
                and horsegpt.test_row_visible(new.author_id) order by f.created_at limit horsegpt.setting_int('learn_followers_told', 500)) f;
  end if;
  return new;
end $$;
create trigger learn_courses_told before update of status on horsegpt.learn_courses for each row execute function horsegpt.learn_course_told();

-- How a course is doing, for the person who made it: who started and finished, where they stop, quiz scores, stars and sales. Counts only, never names.
create or replace function horsegpt.learn_course_stats(p_course uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_lessons integer;
begin
  if not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: that course is not yours' using errcode = '42501'; end if;
  select count(*) into v_lessons from horsegpt.learn_lessons l where l.course_id = p_course;
  return jsonb_build_object(
    'started', (select count(distinct p.user_id) from horsegpt.learn_progress p where p.course_id = p_course),
    'finished', (select count(*) from (select 1 from horsegpt.learn_progress p where p.course_id = p_course and p.done_at is not null
                                        group by p.user_id having count(*) >= v_lessons and v_lessons > 0) f),
    'certificates', (select count(*) from horsegpt.learn_certificates c where c.course_id = p_course),
    'quiz_tries', (select count(*) from horsegpt.learn_quiz_attempts a join horsegpt.learn_quizzes q on q.id = a.quiz_id where q.course_id = p_course),
    'quiz_percent', (select round(avg(100.0 * a.score / nullif(a.total, 0)))::integer from horsegpt.learn_quiz_attempts a join horsegpt.learn_quizzes q on q.id = a.quiz_id where q.course_id = p_course),
    'stars', (select round(avg(r.stars), 1) from horsegpt.learn_reviews r where r.course_id = p_course and r.hidden_at is null),
    'reviews', (select count(*) from horsegpt.learn_reviews r where r.course_id = p_course and r.hidden_at is null),
    'sales', (select count(*) from horsegpt.learn_purchases b where b.item_kind = 'course' and b.item_id = p_course and b.status = 'paid'),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title,
        'opened', (select count(*) from horsegpt.learn_progress p where p.lesson_id = l.id),
        'done', (select count(*) from horsegpt.learn_progress p where p.lesson_id = l.id and p.done_at is not null)) order by l.position, l.id)
      from horsegpt.learn_lessons l where l.course_id = p_course), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'prompt', x.prompt, 'right_percent', (
        select round(100.0 * count(*) filter (where a.answers[x.nth] = x.answer) / nullif(count(*), 0))::integer
          from horsegpt.learn_quiz_attempts a where a.quiz_id = x.quiz_id and a.total = x.of_all)) order by x.nth)
      from (select qq.id, qq.prompt, qq.answer, qq.quiz_id, row_number() over (order by qq.position) as nth, count(*) over () as of_all
              from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id where q.course_id = p_course) x), '[]'::jsonb));
end $$;

-- Who may call these. The helpers that only other functions use stay closed to everybody.
revoke all on function horsegpt.learn_lesson_ok(uuid),
  horsegpt.learn_lesson_move(uuid, boolean),
  horsegpt.learn_question_edit(uuid, text, text[], integer, text),
  horsegpt.learn_handout_add(uuid, text, text),
  horsegpt.learn_handout_remove(uuid),
  horsegpt.learn_handouts_list(uuid),
  horsegpt.learn_program_items_ok(jsonb),
  horsegpt.learn_program_save(uuid, uuid, text, text, text, integer, jsonb),
  horsegpt.learn_program_remove(uuid),
  horsegpt.learn_programs_list(uuid),
  horsegpt.learn_program_load(uuid, uuid, date),
  horsegpt.learn_course_told(),
  horsegpt.learn_course_stats(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.learn_lesson_move(uuid, boolean),
  horsegpt.learn_question_edit(uuid, text, text[], integer, text),
  horsegpt.learn_handout_add(uuid, text, text),
  horsegpt.learn_handout_remove(uuid),
  horsegpt.learn_handouts_list(uuid),
  horsegpt.learn_program_save(uuid, uuid, text, text, text, integer, jsonb),
  horsegpt.learn_program_remove(uuid),
  horsegpt.learn_programs_list(uuid),
  horsegpt.learn_program_load(uuid, uuid, date),
  horsegpt.learn_course_stats(uuid)
  to authenticated;
grant execute on function horsegpt.learn_lesson_ok(uuid),
  horsegpt.learn_lesson_move(uuid, boolean),
  horsegpt.learn_question_edit(uuid, text, text[], integer, text),
  horsegpt.learn_handout_add(uuid, text, text),
  horsegpt.learn_handout_remove(uuid),
  horsegpt.learn_handouts_list(uuid),
  horsegpt.learn_program_items_ok(jsonb),
  horsegpt.learn_program_save(uuid, uuid, text, text, text, integer, jsonb),
  horsegpt.learn_program_remove(uuid),
  horsegpt.learn_programs_list(uuid),
  horsegpt.learn_program_load(uuid, uuid, date),
  horsegpt.learn_course_stats(uuid)
  to service_role;
