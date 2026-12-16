-- UNDO for 20261217110000_horsegpt_learn_paid.sql: puts back the 20261217030000 Learn definitions and drops the paid-content parts.
-- Export horsegpt.creator_earnings / learn_purchases / learn_memberships first if any real rows exist (they are lost here).
begin;
drop view if exists yalls_id.learn_earnings;
drop policy if exists learn_courses_select on horsegpt.learn_courses;
create policy learn_courses_select on horsegpt.learn_courses for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
drop policy if exists learn_videos_select on horsegpt.learn_videos;
create policy learn_videos_select on horsegpt.learn_videos for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at));
drop policy if exists learn_lessons_select on horsegpt.learn_lessons;
create policy learn_lessons_select on horsegpt.learn_lessons for select to authenticated
  using (horsegpt.learn_course_visible(course_id));
grant select on horsegpt.learn_videos to authenticated;
drop function if exists horsegpt.learn_lessons_list(uuid);
create or replace function horsegpt.learn_course_visible(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select horsegpt.learn_item_visible(c.author_id, c.barn_id, c.status, c.hidden_at)
                   from horsegpt.learn_courses c where c.id = p_course), false);
$$;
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
grant execute on function horsegpt.learn_lessons_list(uuid) to authenticated;
revoke all on function horsegpt.learn_lessons_list(uuid) from public, anon;
drop function if exists horsegpt.svc_learn_mark_paid_out(uuid[], text), horsegpt.svc_learn_membership_for(uuid, uuid),
  horsegpt.svc_learn_session_created(text, uuid, text), horsegpt.svc_learn_refund(text, text, text, text, int),
  horsegpt.svc_learn_membership_status(text, text, timestamptz),
  horsegpt.svc_learn_membership_paid(uuid, text, int, text, text, timestamptz, text, boolean),
  horsegpt.svc_learn_purchase_paid(uuid, text, int, text, text, boolean),
  horsegpt.learn_add_earning(uuid, text, text, uuid, uuid, uuid, text, int, text, boolean, int),
  horsegpt.learn_my_prices(), horsegpt.learn_my_earnings(int), horsegpt.learn_my_earnings_summary(),
  horsegpt.learn_membership_start(uuid), horsegpt.learn_purchase_start(text, uuid), horsegpt.learn_paywall(text, uuid),
  horsegpt.learn_creator_plan_set(int, text, boolean), horsegpt.learn_price_set(text, uuid, text, int),
  horsegpt.learn_course_totals(uuid), horsegpt.learn_age_group(uuid), horsegpt.learn_lesson_open(uuid, uuid),
  horsegpt.learn_is_preview(uuid), horsegpt.learn_bought(text, uuid), horsegpt.learn_unlocked(text, uuid),
  horsegpt.learn_item_author(text, uuid), horsegpt.learn_fee_bps();
drop table if exists horsegpt.creator_earnings, horsegpt.learn_memberships, horsegpt.learn_purchases,
  horsegpt.learn_creator_plans, horsegpt.learn_prices;
delete from horsegpt.system_settings where key in ('learn_platform_fee_bps', 'learn_earnings_hold_days');
delete from supabase_migrations.schema_migrations where version = '20261217110000';
commit;
