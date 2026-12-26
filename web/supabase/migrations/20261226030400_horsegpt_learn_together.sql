-- Learning with other people: a teacher's page, live lessons, courses a barn assigns, paths, what a parent sees, reports, and one search across Learn.
-- Undo: supabase/undo/UNDO_20261226030400_horsegpt_learn_together.sql

-- ---------- a course's extras and a teacher's page ----------
create or replace function horsegpt.learn_course_more(p_course uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('teacher_id', c.author_id,
    'following', exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'member' and f.target_id = c.author_id),
    'stars', (select round(avg(r.stars), 1) from horsegpt.learn_reviews r where r.course_id = c.id and r.hidden_at is null),
    'reviews', (select count(*) from horsegpt.learn_reviews r where r.course_id = c.id and r.hidden_at is null),
    'learners', (select count(distinct p.user_id) from horsegpt.learn_progress p where p.course_id = c.id),
    'assigned', (select jsonb_agg(jsonb_build_object('barn', b.name, 'due_on', a.due_on, 'note', a.note)) from horsegpt.learn_assignments a join horsegpt.profiles b on b.id = a.barn_id
                  where a.course_id = c.id and a.user_id = (select auth.uid())))
    from horsegpt.learn_courses c where c.id = p_course and horsegpt.learn_course_visible(c.id);
$$;

create or replace function horsegpt.learn_live_ok(p_live uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and horsegpt.flag_on('learn_live') and exists (select 1 from horsegpt.learn_live v where v.id = p_live
    and (v.teacher_id = (select auth.uid()) or horsegpt.is_admin()
         or (v.hidden_at is null and horsegpt.account_active(v.teacher_id) and not horsegpt.blocked_either(v.teacher_id) and horsegpt.test_row_visible(v.teacher_id)
             and (v.course_id is null or horsegpt.learn_course_visible(v.course_id)))));
$$;

-- Live lessons anybody may see. The join link and the recording go only to the teacher and people with a seat.
create or replace function horsegpt.learn_live_list(p_course uuid default null, p_teacher uuid default null, p_id uuid default null)
returns table (id uuid, title text, about text, starts_at timestamptz, minutes integer, seats integer, taken integer, seated boolean, mine boolean, teacher_id uuid, teacher_name text,
               course_slug text, course_title text, locked boolean, join_url text, replay_provider text, replay_key text, cancelled boolean, over boolean)
language sql stable security definer set search_path to '' as $$
  select v.id, v.title, v.about, v.starts_at, v.minutes, v.seats, t.n::integer, x.seated, v.teacher_id = (select auth.uid()), v.teacher_id, horsegpt.learn_author_name(v.teacher_id), c.slug, c.title,
         not x.open, case when x.inside and v.cancelled_at is null then v.join_url end, case when x.inside then v.replay_provider end, case when x.inside then v.replay_key end,
         v.cancelled_at is not null, v.starts_at + make_interval(mins => v.minutes) < now()
    from horsegpt.learn_live v left join horsegpt.learn_courses c on c.id = v.course_id
    cross join lateral (select count(*) as n from horsegpt.learn_live_seats s where s.live_id = v.id) t
    cross join lateral (select o.open, o.seated, v.teacher_id = (select auth.uid()) or (o.seated and o.open) as inside
      from (select v.course_id is null or horsegpt.learn_unlocked('course', v.course_id) as open,
                   exists (select 1 from horsegpt.learn_live_seats s where s.live_id = v.id and s.user_id = (select auth.uid())) as seated) o) x
   where horsegpt.learn_live_ok(v.id) and (p_course is null or v.course_id = p_course) and (p_teacher is null or v.teacher_id = p_teacher) and (p_id is null or v.id = p_id)
     and (p_id is not null or v.teacher_id = (select auth.uid()) or x.seated or v.starts_at + make_interval(mins => v.minutes) > now())
   order by v.starts_at + make_interval(mins => v.minutes) < now(), case when v.starts_at > now() then v.starts_at end, v.starts_at desc limit 100;
$$;

create or replace function horsegpt.learn_live_save(p_id uuid, p_course uuid, p_title text, p_about text, p_starts timestamptz, p_minutes integer, p_url text, p_seats integer,
                                                   p_replay_provider text default null, p_replay_key text default null)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_was timestamptz; v_day integer := horsegpt.setting_int('learn_live_per_day', 10);
begin
  if not horsegpt.is_member() or not horsegpt.flag_on('learn_live') then raise exception 'HG_NOT_FOUND: live lessons are off' using errcode = '42501'; end if;
  if p_course is not null and not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: that course is not yours' using errcode = '42501'; end if;
  if p_seats is not null and p_seats > horsegpt.setting_int('learn_live_seats_max', 500) then
    raise exception 'HG_SEATS: a live lesson can have % seats', horsegpt.setting_int('learn_live_seats_max', 500) using errcode = '22023'; end if;
  if p_starts > now() + make_interval(days => horsegpt.setting_int('learn_live_days_ahead', 365)) then raise exception 'HG_TOO_FAR: that date is too far ahead' using errcode = '22023'; end if;
  if v_id is null then
    if p_starts < now() then raise exception 'HG_PAST: pick a time that has not passed' using errcode = '22023'; end if;
    perform pg_advisory_xact_lock(hashtextextended('learn_live:' || v_uid::text, 0));
    if (select count(*) from horsegpt.learn_live v where v.teacher_id = v_uid and v.created_at > now() - interval '1 day') >= v_day then
      raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_day using errcode = '54000'; end if;
    insert into horsegpt.learn_live (teacher_id, course_id, title, about, starts_at, minutes, join_url, seats)
    values (v_uid, p_course, btrim(p_title), coalesce(btrim(p_about), ''), p_starts, p_minutes, btrim(p_url), p_seats) returning id into v_id;
    return v_id;
  end if;
  select v.starts_at into v_was from horsegpt.learn_live v where v.id = v_id and v.teacher_id = v_uid for update;
  if v_was is null then raise exception 'HG_NOT_YOURS: that live lesson is not yours' using errcode = '42501'; end if;
  update horsegpt.learn_live set course_id = p_course, title = btrim(p_title), about = coalesce(btrim(p_about), ''), starts_at = p_starts, minutes = p_minutes, join_url = btrim(p_url), seats = p_seats,
         replay_provider = nullif(p_replay_provider, ''), replay_key = nullif(p_replay_key, '') where id = v_id;
  if v_was is distinct from p_starts and p_starts > now() then
    perform horsegpt.notify(s.user_id, 'reminders', 'learn_live_moved', 'The time changed: ' || btrim(p_title), 'Open it to see the new day and time.', '/learn/live/' || v_id::text, v_uid, 'learn_live', v_id)
       from horsegpt.learn_live_seats s where s.live_id = v_id;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.learn_live_cancel(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare v_title text;
begin
  update horsegpt.learn_live v set cancelled_at = now() where v.id = p_id and v.teacher_id = (select auth.uid()) and v.cancelled_at is null and horsegpt.is_member() returning v.title into v_title;
  if v_title is null then raise exception 'HG_NOT_YOURS: that live lesson is not yours' using errcode = '42501'; end if;
  perform horsegpt.notify(s.user_id, 'reminders', 'learn_live_off', 'Cancelled: ' || v_title, 'The teacher called this live lesson off.', '/learn/live/' || p_id::text, (select auth.uid()), 'learn_live', p_id)
     from horsegpt.learn_live_seats s where s.live_id = p_id;
end $$;

create or replace function horsegpt.learn_live_seat(p_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare v horsegpt.learn_live;
begin
  if not p_on then delete from horsegpt.learn_live_seats s where s.live_id = p_id and s.user_id = (select auth.uid()); return; end if;
  if not horsegpt.learn_live_ok(p_id) then raise exception 'HG_NOT_FOUND: that live lesson is not available' using errcode = '42501'; end if;
  select x.* into v from horsegpt.learn_live x where x.id = p_id for update;
  if v.cancelled_at is not null or v.starts_at + make_interval(mins => v.minutes) < now() then raise exception 'HG_OVER: that live lesson is over' using errcode = '22023'; end if;
  if v.course_id is not null and not horsegpt.learn_unlocked('course', v.course_id) then raise exception 'HG_LOCKED: this comes with the course' using errcode = '42501'; end if;
  if v.seats is not null and (select count(*) from horsegpt.learn_live_seats s where s.live_id = p_id and s.user_id <> (select auth.uid())) >= v.seats then
    raise exception 'HG_FULL: every seat is taken' using errcode = '54000'; end if;
  insert into horsegpt.learn_live_seats (live_id, user_id) values (p_id, (select auth.uid())) on conflict (live_id, user_id) do nothing;
end $$;

-- A teacher's page: their courses with stars, live lessons ahead, and the levels they chose to show. A teacher under 18 isn't named and shows no levels.
create or replace function horsegpt.learn_teacher_get(p_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', p_id, 'name', horsegpt.learn_author_name(p_id), 'mine', p_id = (select auth.uid()),
    'following', exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'member' and f.target_id = p_id),
    'followers', (select count(*) from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_id and not f.is_private),
    'courses', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'title', c.title, 'summary', c.summary, 'topic', c.topic, 'level', c.level,
        'lessons', (select count(*) from horsegpt.learn_lessons l where l.course_id = c.id),
        'stars', (select round(avg(r.stars), 1) from horsegpt.learn_reviews r where r.course_id = c.id and r.hidden_at is null),
        'reviews', (select count(*) from horsegpt.learn_reviews r where r.course_id = c.id and r.hidden_at is null)) order by c.published_at desc nulls last)
      from horsegpt.learn_courses c where c.author_id = p_id and c.status = 'published' and c.hidden_at is null), '[]'::jsonb),
    'credentials', coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'title', k.title, 'issuer', k.issuer, 'hours', k.hours, 'earned_on', k.earned_on, 'expires_on', k.expires_on) order by k.earned_on desc)
      from horsegpt.learn_credentials k where k.user_id = p_id and k.shared and k.kind <> 'hours' and not horsegpt.is_minor_account(p_id)), '[]'::jsonb))
   where horsegpt.is_member() and horsegpt.account_active(p_id) and not horsegpt.blocked_either(p_id) and horsegpt.test_row_visible(p_id)
     and (p_id = (select auth.uid()) or exists (select 1 from horsegpt.learn_courses c where c.author_id = p_id and c.status = 'published' and c.hidden_at is null)
          or exists (select 1 from horsegpt.learn_live v where v.teacher_id = p_id and v.hidden_at is null));
$$;

-- ---------- courses a barn or team assigns ----------
create or replace function horsegpt.learn_on_team(p_barn uuid, p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt.barn_members m where m.barn_id = p_barn and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null)
      or exists (select 1 from horsegpt.org_members o where o.profile_id = p_barn and o.user_id = p_user and o.status = 'active')
      or exists (select 1 from horsegpt.profiles p where p.id = p_barn and p.owner_id = p_user);
$$;

create or replace function horsegpt.learn_can_assign(p_barn uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and horsegpt.flag_on('learn_assign') and (horsegpt.barn_can(p_barn, 'manage') or horsegpt.is_team_admin(p_barn));
$$;

-- The barns and teams the member can assign for, with their people.
create or replace function horsegpt.learn_assign_teams()
returns table (barn_id uuid, name text, people jsonb) language sql stable security definer set search_path to '' as $$
  select p.id, p.name, coalesce((select jsonb_agg(jsonb_build_object('id', u.user_id, 'name', coalesce(horsegpt.display_name(u.user_id), 'A member')) order by horsegpt.display_name(u.user_id))
      from (select m.user_id from horsegpt.barn_members m where m.barn_id = p.id and m.accepted_at is not null and m.removed_at is null
            union select o.user_id from horsegpt.org_members o where o.profile_id = p.id and o.status = 'active' union select p.owner_id) u
     where u.user_id is not null and horsegpt.account_active(u.user_id)), '[]'::jsonb)
    from horsegpt.profiles p
   where p.id in (select q.id from horsegpt.profiles q where q.owner_id = (select auth.uid()) and q.kind in ('farm', 'business')
                  union select m.barn_id from horsegpt.barn_members m where m.user_id = (select auth.uid()) and m.accepted_at is not null and m.removed_at is null
                  union select o.profile_id from horsegpt.org_members o where o.user_id = (select auth.uid()) and o.status = 'active')
     and horsegpt.learn_can_assign(p.id) order by p.name;
$$;

create or replace function horsegpt.learn_assign(p_barn uuid, p_course uuid, p_users uuid[], p_due date default null, p_note text default null)
returns integer language plpgsql security definer set search_path to '' as $$
declare v_n integer; v_max integer := horsegpt.setting_int('learn_assign_per_day', 200); v_title text; v_slug text;
begin
  if not horsegpt.learn_can_assign(p_barn) or not horsegpt.learn_course_visible(p_course) then raise exception 'HG_NOT_YOURS: you cannot assign that' using errcode = '42501'; end if;
  if coalesce(cardinality(p_users), 0) = 0 then raise exception 'HG_NO_PEOPLE: pick at least one person' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_users) u where not horsegpt.learn_on_team(p_barn, u)) then raise exception 'HG_TEAM: that person is not on the team' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_assign:' || p_barn::text, 0));
  if (select count(*) from horsegpt.learn_assignments a where a.barn_id = p_barn and a.created_at > now() - interval '1 day') + cardinality(p_users) > v_max then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_max using errcode = '54000'; end if;
  select c.title, c.slug into v_title, v_slug from horsegpt.learn_courses c where c.id = p_course;
  with put as (
    insert into horsegpt.learn_assignments as a (barn_id, course_id, user_id, assigned_by, note, due_on)
    select p_barn, p_course, u, (select auth.uid()), nullif(btrim(coalesce(p_note, '')), ''), p_due from (select distinct unnest(p_users) as u) x
    on conflict (barn_id, course_id, user_id) do update set due_on = excluded.due_on, note = excluded.note, assigned_by = excluded.assigned_by
    returning a.id, a.user_id, (a.xmax = 0) as fresh
  ), told as (
    select horsegpt.notify(put.user_id, 'reminders', 'learn_assigned', 'Course to take: ' || v_title,
             concat_ws(' ', (select 'From ' || p.name || '.' from horsegpt.profiles p where p.id = p_barn), 'Due ' || to_char(p_due, 'Mon FMDD') || '.', nullif(btrim(coalesce(p_note, '')), '')),
             '/learn/courses/' || v_slug, (select auth.uid()), 'learn_course', p_course) from put where put.fresh
  ) select count(*) into v_n from put left join (select count(*) from told) t on true;
  return v_n;
end $$;

-- Where a barn's people are with what was assigned. Managers see everybody; anyone else on the team sees only their own.
create or replace function horsegpt.learn_assignments_list(p_barn uuid default null)
returns table (id uuid, barn_id uuid, barn_name text, course_slug text, course_title text, user_id uuid, person text, mine boolean, can_manage boolean, due_on date, note text, lessons integer, done integer, late boolean)
language sql stable security definer set search_path to '' as $$
  select a.id, a.barn_id, b.name, c.slug, c.title, a.user_id, coalesce(horsegpt.display_name(a.user_id), 'A member'), a.user_id = (select auth.uid()), x.manage, a.due_on, a.note, l.n::integer, d.n::integer,
         a.due_on < horsegpt.learn_today() and d.n < l.n
    from horsegpt.learn_assignments a join horsegpt.profiles b on b.id = a.barn_id join horsegpt.learn_courses c on c.id = a.course_id
    cross join lateral (select horsegpt.learn_can_assign(a.barn_id) as manage) x
    cross join lateral (select count(*) as n from horsegpt.learn_lessons y where y.course_id = a.course_id) l
    cross join lateral (select count(*) as n from horsegpt.learn_progress p where p.course_id = a.course_id and p.user_id = a.user_id and p.done_at is not null) d
   where horsegpt.is_member() and horsegpt.flag_on('learn_assign') and horsegpt.learn_on_team(a.barn_id, a.user_id)
     and (x.manage or (a.user_id = (select auth.uid()) and horsegpt.learn_course_visible(a.course_id))) and (p_barn is null or a.barn_id = p_barn)
   order by a.user_id = (select auth.uid()) desc, d.n >= l.n, a.due_on nulls last, c.title limit 500;
$$;

create or replace function horsegpt.learn_assignment_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  delete from horsegpt.learn_assignments a where a.id = p_id and horsegpt.learn_can_assign(a.barn_id);
  if not found then raise exception 'HG_NOT_YOURS: you cannot change that' using errcode = '42501'; end if;
end $$;

-- ---------- paths ----------
create or replace function horsegpt.learn_path_save(p_id uuid, p_title text, p_about text, p_shared boolean, p_courses uuid[])
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid := p_id; v_max integer := horsegpt.setting_int('learn_path_courses_max', 30); v_paths integer := horsegpt.setting_int('learn_paths_max', 50);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if coalesce(cardinality(p_courses), 0) not between 2 and v_max then raise exception 'HG_PATH_SIZE: a path has 2 to % courses', v_max using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_courses) c where not horsegpt.learn_course_visible(c)) then raise exception 'HG_NOT_FOUND: one of those courses is not available' using errcode = '42501'; end if;
  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('learn_paths:' || v_uid::text, 0));
    if (select count(*) from horsegpt.learn_paths p where p.owner_id = v_uid) >= v_paths then raise exception 'HG_PATH_LIMIT: you can keep % paths', v_paths using errcode = '54000'; end if;
    insert into horsegpt.learn_paths (owner_id, title, about, shared) values (v_uid, btrim(p_title), coalesce(btrim(p_about), ''), coalesce(p_shared, true)) returning id into v_id;
  else
    update horsegpt.learn_paths set title = btrim(p_title), about = coalesce(btrim(p_about), ''), shared = coalesce(p_shared, shared) where id = v_id and owner_id = v_uid;
    if not found then raise exception 'HG_NOT_YOURS: that path is not yours' using errcode = '42501'; end if;
    delete from horsegpt.learn_path_courses c where c.path_id = v_id;
  end if;
  insert into horsegpt.learn_path_courses (path_id, course_id, position) select v_id, u, min(n) from unnest(p_courses) with ordinality x(u, n) group by u;
  return v_id;
end $$;

create or replace function horsegpt.learn_path_remove(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  delete from horsegpt.learn_paths p where p.id = p_id and p.owner_id = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_YOURS: that path is not yours' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.learn_paths_list(p_id uuid default null)
returns table (id uuid, title text, about text, shared boolean, mine boolean, author_name text, courses jsonb)
language sql stable security definer set search_path to '' as $$
  select p.id, p.title, p.about, p.shared, p.owner_id = (select auth.uid()), horsegpt.learn_author_name(p.owner_id),
         coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'title', c.title, 'level', c.level, 'topic', c.topic,
             'lessons', (select count(*) from horsegpt.learn_lessons l where l.course_id = c.id),
             'done', (select count(*) from horsegpt.learn_progress g where g.course_id = c.id and g.user_id = (select auth.uid()) and g.done_at is not null)) order by x.position)
           from horsegpt.learn_path_courses x join horsegpt.learn_courses c on c.id = x.course_id where x.path_id = p.id and horsegpt.learn_course_visible(c.id)), '[]'::jsonb)
    from horsegpt.learn_paths p
   where horsegpt.is_member() and (p_id is null or p.id = p_id) and (p.owner_id = (select auth.uid()) or horsegpt.is_admin()
         or (p.shared and p.hidden_at is null and horsegpt.account_active(p.owner_id) and not horsegpt.blocked_either(p.owner_id) and horsegpt.test_row_visible(p.owner_id)))
   order by p.owner_id = (select auth.uid()) desc, p.created_at desc limit 100;
$$;

-- ---------- what a linked parent sees ----------
create or replace function horsegpt.learn_family()
returns table (user_id uuid, name text, streak integer, courses jsonb, quizzes jsonb, talk jsonb, live jsonb, assigned jsonb)
language sql stable security definer set search_path to '' as $$
  select t.user_id, t.display_name, coalesce((select h.streak from horsegpt.learn_habits h where h.user_id = t.user_id and h.last_day >= horsegpt.learn_today() - 1 - h.freezes), 0),
    coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'slug', c.slug, 'done', g.done, 'lessons', (select count(*) from horsegpt.learn_lessons l where l.course_id = c.id), 'last', g.last) order by g.last desc)
       from (select p.course_id, count(*) filter (where p.done_at is not null) as done, max(p.opened_at) as last from horsegpt.learn_progress p where p.user_id = t.user_id group by p.course_id order by max(p.opened_at) desc limit 50) g
       join horsegpt.learn_courses c on c.id = g.course_id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('title', q.title, 'score', a.score, 'total', a.total, 'at', a.created_at) order by a.created_at desc)
       from (select * from horsegpt.learn_quiz_attempts z where z.user_id = t.user_id order by z.created_at desc limit 20) a join horsegpt.learn_quizzes q on q.id = a.quiz_id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('lesson', l.title, 'link', '/learn/courses/' || c.slug || '/' || l.slug || '#talk', 'body', k.body, 'at', k.created_at,
          'answers', (select coalesce(jsonb_agg(jsonb_build_object('name', horsegpt.learn_author_name(r.author_id), 'body', r.body) order by r.created_at), '[]'::jsonb) from horsegpt.learn_talk r where r.parent_id = k.id)) order by k.created_at desc)
       from (select * from horsegpt.learn_talk z where z.author_id = t.user_id order by z.created_at desc limit 50) k join horsegpt.learn_lessons l on l.id = k.lesson_id join horsegpt.learn_courses c on c.id = l.course_id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'starts_at', v.starts_at, 'teacher', horsegpt.learn_author_name(v.teacher_id)) order by v.starts_at desc)
       from horsegpt.learn_live_seats s join horsegpt.learn_live v on v.id = s.live_id where s.user_id = t.user_id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'barn', b.name, 'due_on', a.due_on, 'note', a.note)) from horsegpt.learn_assignments a join horsegpt.learn_courses c on c.id = a.course_id
       join horsegpt.profiles b on b.id = a.barn_id where a.user_id = t.user_id), '[]'::jsonb)
    from horsegpt.guardian_my_teens() t where horsegpt.is_member();
$$;

-- ---------- reports ----------
create or replace function horsegpt.learn_report(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := (select auth.uid()); v_ok boolean; v_max integer := horsegpt.setting_int('learn_reports_per_day', 20);
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  v_ok := case p_kind
    when 'course' then horsegpt.learn_course_visible(p_id)
    when 'video' then exists (select 1 from horsegpt.learn_videos v where v.id = p_id and horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at))
    when 'pattern' then exists (select 1 from horsegpt.learn_patterns v where v.id = p_id and horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at))
    when 'note' then exists (select 1 from horsegpt.learn_notes n where n.id = p_id and n.shared and (n.lesson_id is null or horsegpt.learn_lesson_ok(n.lesson_id)))
    when 'talk' then exists (select 1 from horsegpt.learn_talk t where t.id = p_id and horsegpt.learn_lesson_ok(t.lesson_id))
    when 'review' then exists (select 1 from horsegpt.learn_reviews r where r.id = p_id and horsegpt.learn_course_visible(r.course_id))
    when 'deck' then horsegpt.learn_deck_ok(p_id)
    when 'path' then exists (select 1 from horsegpt.learn_paths_list(p_id))
    when 'live' then horsegpt.learn_live_ok(p_id)
    when 'vault' then exists (select 1 from horsegpt.knowledge_notebooks n where n.id = p_id and n.visibility = 'public' and n.status = 'active') else false end;
  if not v_ok then raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learn_reports:' || v_uid::text, 0));
  if exists (select 1 from horsegpt.learn_reports r where r.reporter_id = v_uid and r.target_id = p_id and r.status = 'open') then return; end if;
  if (select count(*) from horsegpt.learn_reports r where r.reporter_id = v_uid and r.created_at > now() - interval '1 day') >= v_max then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_max using errcode = '54000'; end if;
  insert into horsegpt.learn_reports (reporter_id, kind, target_id, reason, note) values (v_uid, p_kind, p_id, p_reason, nullif(btrim(coalesce(p_note, '')), ''));
end $$;

-- Open reports for an editor: a report about a child or safety comes first.
create or replace function horsegpt.learn_reports_open()
returns table (id uuid, kind text, reason text, note text, what text, by_name text, link text, reports integer, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select r.id, r.kind, r.reason, r.note, left(x.what, 300), horsegpt.display_name(x.who), x.link,
         (select count(*)::integer from horsegpt.learn_reports o where o.target_id = r.target_id and o.status = 'open'), r.created_at
    from horsegpt.learn_reports r left join lateral (
      select c.title as what, c.author_id as who, '/learn/courses/' || c.slug as link from horsegpt.learn_courses c where r.kind = 'course' and c.id = r.target_id
      union all select v.title, v.author_id, '/learn/videos/' || v.id::text from horsegpt.learn_videos v where r.kind = 'video' and v.id = r.target_id
      union all select p.title, p.author_id, '/learn/patterns/' || p.id::text from horsegpt.learn_patterns p where r.kind = 'pattern' and p.id = r.target_id
      union all select n.body, n.user_id, coalesce((select '/learn/courses/' || c.slug || '/' || l.slug from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id where l.id = n.lesson_id), '/rules/passage/' || n.chunk_id::text)
        from horsegpt.learn_notes n where r.kind = 'note' and n.id = r.target_id
      union all select t.body, t.author_id, (select '/learn/courses/' || c.slug || '/' || l.slug || '#talk' from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id where l.id = t.lesson_id)
        from horsegpt.learn_talk t where r.kind = 'talk' and t.id = r.target_id
      union all select w.stars || ' stars. ' || w.body, w.author_id, (select '/learn/courses/' || c.slug || '#reviews' from horsegpt.learn_courses c where c.id = w.course_id) from horsegpt.learn_reviews w where r.kind = 'review' and w.id = r.target_id
      union all select d.title, d.owner_id, '/learn/cards/' || d.id::text from horsegpt.learn_decks d where r.kind = 'deck' and d.id = r.target_id
      union all select p.title, p.owner_id, '/learn/paths/' || p.id::text from horsegpt.learn_paths p where r.kind = 'path' and p.id = r.target_id
      union all select v.title, v.teacher_id, '/learn/live/' || v.id::text from horsegpt.learn_live v where r.kind = 'live' and v.id = r.target_id
      union all select n.title, n.owner_user_id, '/knowledge/' || n.id::text from horsegpt.knowledge_notebooks n where r.kind = 'vault' and n.id = r.target_id) x on true
   where horsegpt.is_admin() and r.status = 'open' order by r.reason in ('minor', 'unsafe') desc, r.created_at limit 200;
$$;

create or replace function horsegpt.learn_report_close(p_id uuid, p_hide boolean, p_reason text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare v horsegpt.learn_reports;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  select r.* into v from horsegpt.learn_reports r where r.id = p_id and r.status = 'open' for update;
  if v.id is null then raise exception 'HG_NOT_FOUND: that report is closed' using errcode = '42501'; end if;
  if p_hide then
    if v.kind = 'course' then update horsegpt.learn_courses set hidden_at = now(), hidden_by = (select auth.uid()) where id = v.target_id;
    elsif v.kind = 'video' then update horsegpt.learn_videos set hidden_at = now(), hidden_by = (select auth.uid()) where id = v.target_id;
    elsif v.kind = 'pattern' then update horsegpt.learn_patterns set hidden_at = now(), hidden_by = (select auth.uid()) where id = v.target_id;
    elsif v.kind = 'note' then update horsegpt.learn_notes set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'talk' then update horsegpt.learn_talk set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'review' then update horsegpt.learn_reviews set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'deck' then update horsegpt.learn_decks set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'path' then update horsegpt.learn_paths set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'live' then update horsegpt.learn_live set hidden_at = now() where id = v.target_id;
    elsif v.kind = 'vault' then update horsegpt.knowledge_notebooks set visibility = 'private' where id = v.target_id;
    end if;
  end if;
  update horsegpt.learn_reports set status = case when p_hide then 'hidden' else 'no_action' end, closed_by = (select auth.uid()), closed_at = now() where target_id = v.target_id and status = 'open';
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, reason)
  values ((select auth.uid()), case when p_hide then 'learn_report_hide' else 'learn_report_keep' end, 'learn_' || v.kind, v.target_id::text, left(p_reason, 1000));
end $$;

-- ---------- one search across Learn ----------
create or replace function horsegpt.learn_search(p_q text)
returns table (kind text, title text, about text, link text, topic text)
language sql stable security definer set search_path to '' as $$
  with q as (select plainto_tsquery('english', left(coalesce(p_q, ''), 200)) as t, lower(btrim(left(coalesce(p_q, ''), 200))) as w),
  found as (
    select 'course' as kind, c.title, c.summary as about, '/learn/courses/' || c.slug as link, c.topic, to_tsvector('english', c.title || ' ' || c.summary || ' ' || c.topic) as v
      from horsegpt.learn_courses c where horsegpt.learn_course_visible(c.id)
    union all select 'lesson', l.title, c.title, '/learn/courses/' || c.slug || '/' || l.slug, c.topic,
           to_tsvector('english', l.title || case when horsegpt.learn_lesson_open(l.id, c.id) then ' ' || l.body else '' end)
      from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id where horsegpt.learn_course_visible(c.id)
    union all select 'program', p.title, p.about, '/learn/courses/' || c.slug || '#programs', c.topic, to_tsvector('english', p.title || ' ' || p.about || ' ' || p.kind)
      from horsegpt.learn_programs p join horsegpt.learn_courses c on c.id = p.course_id where horsegpt.learn_course_visible(c.id)
    union all select 'pattern', p.title, coalesce(p.organization, p.discipline), '/learn/patterns/' || p.id::text, p.discipline, to_tsvector('english', p.title || ' ' || coalesce(p.organization, '') || ' ' || p.discipline || ' ' || p.notes)
      from horsegpt.learn_patterns p where horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at)
    union all select 'video', v.title, v.about, '/learn/videos/' || v.id::text, v.topic, to_tsvector('english', v.title || ' ' || v.about || ' ' || v.topic)
      from horsegpt.learn_videos v where horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
    union all select 'cards', d.title, '', '/learn/cards/' || d.id::text, d.topic, to_tsvector('english', d.title || ' ' || d.topic) from horsegpt.learn_decks d where horsegpt.learn_deck_ok(d.id)
    union all select 'path', p.title, p.about, '/learn/paths/' || p.id::text, null, to_tsvector('english', p.title || ' ' || p.about) from horsegpt.learn_paths_list() p
    union all select 'word', g.term, g.meaning, '/learn/glossary?q=' || replace(g.term, ' ', '+'), g.topic, to_tsvector('english', g.term || ' ' || g.meaning) from horsegpt.glossary_terms g where g.language = 'en'
    union all select 'how_to', a.title, coalesce(a.about, ''), '/learn/how-to/' || a.id::text, null, to_tsvector('english', a.title || ' ' || coalesce(a.about, '') || ' ' || array_to_string(a.steps, ' ')) from horsegpt.academy_explainers a where a.page_path is not null
  )
  select f.kind, f.title, left(f.about, 240), f.link, f.topic from found f, q
   where horsegpt.is_member() and char_length(q.w) >= 2 and (f.v @@ q.t or strpos(lower(f.title), q.w) > 0)
   order by lower(f.title) = q.w desc, strpos(lower(f.title), q.w) > 0 desc, ts_rank(f.v, q.t) desc, f.title limit horsegpt.setting_int('learn_search_shown', 30);
$$;

-- Who may call these. The helpers that only other functions use stay closed to everybody.
revoke all on function horsegpt.learn_course_more(uuid),
  horsegpt.learn_live_ok(uuid),
  horsegpt.learn_live_list(uuid, uuid, uuid),
  horsegpt.learn_live_save(uuid, uuid, text, text, timestamptz, integer, text, integer, text, text),
  horsegpt.learn_live_cancel(uuid),
  horsegpt.learn_live_seat(uuid, boolean),
  horsegpt.learn_teacher_get(uuid),
  horsegpt.learn_on_team(uuid, uuid),
  horsegpt.learn_can_assign(uuid),
  horsegpt.learn_assign_teams(),
  horsegpt.learn_assign(uuid, uuid, uuid[], date, text),
  horsegpt.learn_assignments_list(uuid),
  horsegpt.learn_assignment_remove(uuid),
  horsegpt.learn_path_save(uuid, text, text, boolean, uuid[]),
  horsegpt.learn_path_remove(uuid),
  horsegpt.learn_paths_list(uuid),
  horsegpt.learn_family(),
  horsegpt.learn_report(text, uuid, text, text),
  horsegpt.learn_reports_open(),
  horsegpt.learn_report_close(uuid, boolean, text),
  horsegpt.learn_search(text)
  from public, anon, authenticated;
grant execute on function horsegpt.learn_course_more(uuid),
  horsegpt.learn_live_list(uuid, uuid, uuid),
  horsegpt.learn_live_save(uuid, uuid, text, text, timestamptz, integer, text, integer, text, text),
  horsegpt.learn_live_cancel(uuid),
  horsegpt.learn_live_seat(uuid, boolean),
  horsegpt.learn_teacher_get(uuid),
  horsegpt.learn_assign_teams(),
  horsegpt.learn_assign(uuid, uuid, uuid[], date, text),
  horsegpt.learn_assignments_list(uuid),
  horsegpt.learn_assignment_remove(uuid),
  horsegpt.learn_path_save(uuid, text, text, boolean, uuid[]),
  horsegpt.learn_path_remove(uuid),
  horsegpt.learn_paths_list(uuid),
  horsegpt.learn_family(),
  horsegpt.learn_report(text, uuid, text, text),
  horsegpt.learn_reports_open(),
  horsegpt.learn_report_close(uuid, boolean, text),
  horsegpt.learn_search(text)
  to authenticated;
grant execute on function horsegpt.learn_course_more(uuid),
  horsegpt.learn_live_ok(uuid),
  horsegpt.learn_live_list(uuid, uuid, uuid),
  horsegpt.learn_live_save(uuid, uuid, text, text, timestamptz, integer, text, integer, text, text),
  horsegpt.learn_live_cancel(uuid),
  horsegpt.learn_live_seat(uuid, boolean),
  horsegpt.learn_teacher_get(uuid),
  horsegpt.learn_on_team(uuid, uuid),
  horsegpt.learn_can_assign(uuid),
  horsegpt.learn_assign_teams(),
  horsegpt.learn_assign(uuid, uuid, uuid[], date, text),
  horsegpt.learn_assignments_list(uuid),
  horsegpt.learn_assignment_remove(uuid),
  horsegpt.learn_path_save(uuid, text, text, boolean, uuid[]),
  horsegpt.learn_path_remove(uuid),
  horsegpt.learn_paths_list(uuid),
  horsegpt.learn_family(),
  horsegpt.learn_report(text, uuid, text, text),
  horsegpt.learn_reports_open(),
  horsegpt.learn_report_close(uuid, boolean, text),
  horsegpt.learn_search(text)
  to service_role;
