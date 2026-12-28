-- Stars and words on any app in the list, ours or a member's, and a way to report a review or a member-made app to staff.
-- Additive. Undo: web/supabase/undo/UNDO_20261226080200_horsegpt_app_reviews.sql
create table if not exists horsegpt.app_reviews (
  id uuid primary key default gen_random_uuid(),
  app_key text not null check (app_key ~ '^[a-z][a-z0-9-]{1,60}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  words text check (char_length(words) between 1 and 1000),
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, app_key)
);
create index if not exists idx_app_reviews_app on horsegpt.app_reviews (app_key, updated_at desc) where hidden_at is null;
create index if not exists idx_app_reviews_hidden_by on horsegpt.app_reviews (hidden_by);
alter table horsegpt.app_reviews enable row level security;
alter table horsegpt.app_reviews force row level security;
create policy app_reviews_mine on horsegpt.app_reviews for select to authenticated using (user_id = (select auth.uid()) or (select horsegpt.is_admin()));
revoke all on horsegpt.app_reviews from public, anon, authenticated;
-- Everything but who on staff hid it.
grant select (id, app_key, user_id, stars, words, hidden_at, created_at, updated_at) on horsegpt.app_reviews to authenticated;
grant select, insert, update, delete on horsegpt.app_reviews to service_role;
comment on table horsegpt.app_reviews is 'One review per member per app. Others read them only through app_reviews_for, which shows a safe name and leaves out blocked members.';

create table if not exists horsegpt.app_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users (id) on delete set null,
  review_id uuid references horsegpt.app_reviews (id) on delete cascade,
  mini_app_id uuid references horsegpt.mini_apps (id) on delete cascade,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'hidden', 'no_action')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (num_nonnulls(review_id, mini_app_id) = 1)
);
create unique index if not exists app_reports_one_open on horsegpt.app_reports (reporter, coalesce(review_id, mini_app_id)) where status = 'open';
create index if not exists idx_app_reports_open on horsegpt.app_reports (created_at) where status = 'open';
create index if not exists idx_app_reports_review on horsegpt.app_reports (review_id);
create index if not exists idx_app_reports_mini on horsegpt.app_reports (mini_app_id);
create index if not exists idx_app_reports_resolver on horsegpt.app_reports (resolved_by);
alter table horsegpt.app_reports enable row level security;
alter table horsegpt.app_reports force row level security;
create policy app_reports_mine on horsegpt.app_reports for select to authenticated using (reporter = (select auth.uid()) or (select horsegpt.is_admin()));
revoke all on horsegpt.app_reports from public, anon, authenticated;
-- Everything but who on staff settled it.
grant select (id, reporter, review_id, mini_app_id, reason, note, status, resolved_at, created_at) on horsegpt.app_reports to authenticated;
grant select, insert, update, delete on horsegpt.app_reports to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('app_reviews_per_day', '30'::jsonb, false, false, 'How many app reviews one member can write or change a day.', 'integer', 1, 1000, null, false, 'App reviews per member a day', 'Apps', 'reviews'),
  ('app_reviews_shown', '20'::jsonb, false, false, 'How many reviews an app''s page shows, newest first.', 'integer', 1, 100, null, false, 'Reviews shown on an app page', 'Apps', 'reviews')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'app-store', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('app_reviews_per_day', 'app_reviews_shown')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, description) values
  ('app_reviews', true, 'Members can give an app stars and words, and read what others said. Off: stars, reviews and the review form are hidden.')
on conflict (key) do nothing;

create or replace function horsegpt.app_review_save(p_app text, p_stars integer, p_words text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.app_flag('app_reviews') then raise exception 'HG_OFF: reviews' using errcode = '42501'; end if;
  if not horsegpt.app_choosable(p_app, v_me) then raise exception 'HG_NOT_FOUND: no such app' using errcode = 'P0002'; end if;
  if exists (select 1 from horsegpt.mini_apps m where 'mini-' || m.id = p_app and m.owner_id = v_me) then raise exception 'HG_BAD_VALUE: your own app' using errcode = '22023'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'HG_BAD_VALUE: stars' using errcode = '22023'; end if;
  if not horsegpt_lockbox.rate_ok('app_review', v_me::text, horsegpt.setting_int('app_reviews_per_day', 30), interval '1 day') then raise exception 'HG_TOO_MANY: reviews' using errcode = '54000'; end if;
  insert into horsegpt.app_reviews (app_key, user_id, stars, words) values (p_app, v_me, p_stars, nullif(btrim(p_words), ''))
  on conflict (user_id, app_key) do update set stars = excluded.stars, words = excluded.words, updated_at = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.app_review_delete(p_app text)
returns void language sql security definer set search_path = '' as $$
  -- A review staff hid loses its words but stays hidden, so it can't be written again to get round them.
  update horsegpt.app_reviews set words = null where user_id = (select auth.uid()) and app_key = p_app and hidden_at is not null;
  delete from horsegpt.app_reviews where user_id = (select auth.uid()) and app_key = p_app and hidden_at is null;
$$;

create or replace function horsegpt.app_reviews_for(p_app text)
returns table (id uuid, mine boolean, name text, stars integer, words text, updated_at timestamptz, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.user_id = (select auth.uid()), horsegpt.display_name_safe(r.user_id), r.stars, r.words, r.updated_at, r.hidden_at is not null
    from horsegpt.app_reviews r
   where r.app_key = p_app and horsegpt.is_member() and horsegpt.app_flag('app_reviews') and horsegpt.app_choosable(p_app, (select auth.uid()))
     and (r.user_id = (select auth.uid()) or (r.hidden_at is null and horsegpt.account_active(r.user_id) and not horsegpt.blocked_either(r.user_id)))
   order by (r.user_id = (select auth.uid())) desc, r.updated_at desc limit horsegpt.setting_int('app_reviews_shown', 20);
$$;

-- One average for everybody: a closed account's stars don't count, and blocking a member doesn't change the number.
create or replace function horsegpt.app_ratings()
returns table (app_key text, stars numeric, reviews bigint)
language sql stable security definer set search_path = '' as $$
  select r.app_key, round(avg(r.stars), 1), count(*) from horsegpt.app_reviews r join horsegpt.accounts a on a.user_id = r.user_id and a.status = 'active'
   where r.hidden_at is null and horsegpt.is_member() and horsegpt.app_flag('app_reviews') group by r.app_key;
$$;

-- "review" or "mini_app". A second report of the same thing by the same member while the first is open changes nothing.
create or replace function horsegpt.app_report(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind = 'review' and exists (select 1 from horsegpt.app_reviews where id = p_id and hidden_at is null and user_id <> v_me) then
    insert into horsegpt.app_reports (reporter, review_id, reason, note) values (v_me, p_id, p_reason, nullif(left(btrim(p_note), 1000), '')) on conflict do nothing;
  elsif p_kind = 'mini_app' and horsegpt.mini_app_visible(p_id, v_me) then
    insert into horsegpt.app_reports (reporter, mini_app_id, reason, note) values (v_me, p_id, p_reason, nullif(left(btrim(p_note), 1000), '')) on conflict do nothing;
  else raise exception 'HG_NOT_FOUND: nothing to report' using errcode = 'P0002';
  end if;
end $$;

-- The report is about something of this staff member's own (an app they made, a review they wrote or one of their app), and somebody
-- else on staff could settle it.
create or replace function horsegpt.app_report_needs_other(p_review uuid, p_app uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.mini_apps m where m.id = p_app and horsegpt.mini_app_needs_other(m.owner_id))
      or exists (select 1 from horsegpt.app_reviews r left join horsegpt.mini_apps m on 'mini-' || m.id = r.app_key
                  where r.id = p_review and (horsegpt.mini_app_needs_other(r.user_id) or horsegpt.mini_app_needs_other(m.owner_id)));
$$;

create or replace function horsegpt.admin_app_reports()
returns table (id uuid, kind text, about text, words text, stars integer, reason text, note text, created_at timestamptz, needs_other boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select p.id, case when p.review_id is null then 'mini_app' else 'review' end, coalesce(m.name, a.name, rm.name, r.app_key), r.words, r.stars, p.reason, p.note, p.created_at,
           horsegpt.app_report_needs_other(p.review_id, p.mini_app_id)
      from horsegpt.app_reports p
      left join horsegpt.mini_apps m on m.id = p.mini_app_id
      left join horsegpt.app_reviews r on r.id = p.review_id
      left join horsegpt.app_catalog a on a.app_key = r.app_key
      left join horsegpt.mini_apps rm on 'mini-' || rm.id = r.app_key
     where p.status = 'open' order by p.reason in ('minor', 'animal_welfare') desc, p.created_at limit 200;
end $$;

-- Hides the review or takes the app down, or leaves it, and closes every open report of the same thing.
create or replace function horsegpt.admin_app_report_close(p_report uuid, p_hide boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.app_reports%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_hide is null or char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  select * into p from horsegpt.app_reports where id = p_report and status = 'open' for update;
  if not found then raise exception 'HG_NOT_OPEN: already closed' using errcode = 'P0002'; end if;
  if horsegpt.app_report_needs_other(p.review_id, p.mini_app_id) then raise exception 'HG_NEEDS_OTHER: about your own' using errcode = '42501'; end if;
  if p_hide and p.review_id is not null then
    update horsegpt.app_reviews set hidden_at = now(), hidden_by = (select auth.uid()) where id = p.review_id;
  elsif p_hide and exists (select 1 from horsegpt.mini_apps where id = p.mini_app_id and state <> 'removed') then
    perform horsegpt.admin_mini_app_set(p.mini_app_id, 'remove', null, p_reason);
  end if;
  update horsegpt.app_reports set status = case when p_hide then 'hidden' else 'no_action' end, resolved_by = (select auth.uid()), resolved_at = now()
   where status = 'open' and coalesce(review_id, mini_app_id) = coalesce(p.review_id, p.mini_app_id);
  perform horsegpt.audit_write(case when p_hide then 'app_report.hide' else 'app_report.leave' end, 'app_report', p_report::text, null,
    jsonb_build_object('review', p.review_id, 'mini_app', p.mini_app_id), p_reason);
end $$;

revoke all on function horsegpt.app_review_save(text, integer, text), horsegpt.app_review_delete(text), horsegpt.app_reviews_for(text), horsegpt.app_ratings(),
  horsegpt.app_report(text, uuid, text, text), horsegpt.admin_app_reports(), horsegpt.admin_app_report_close(uuid, boolean, text),
  horsegpt.app_report_needs_other(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.app_review_save(text, integer, text), horsegpt.app_review_delete(text), horsegpt.app_reviews_for(text), horsegpt.app_ratings(),
  horsegpt.app_report(text, uuid, text, text), horsegpt.admin_app_reports(), horsegpt.admin_app_report_close(uuid, boolean, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('app_reviews', 'id', '{id}', 'post_media_content', 'app_review', null, null, 'user_id', 'created_by', true, true, 'One member''s stars and words on an app, made a node when first looked up'),
  ('app_reports', 'id', '{id}', 'document_artifact', 'app_report', null, null, 'reporter', 'created_by', true, true, 'A report of an app review or a member-made app, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger app_reviews_node after delete on horsegpt.app_reviews for each row execute function core.sync_node_trigger();
create trigger app_reports_node after delete on horsegpt.app_reports for each row execute function core.sync_node_trigger();
