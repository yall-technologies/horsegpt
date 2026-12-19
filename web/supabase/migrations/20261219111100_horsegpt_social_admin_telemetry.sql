-- Corral W23 (Phase 3 Track A), spec sections 9.5 and 10: Admin Studio screens for Corral and its telemetry.
--   Admin can turn a live stream or community off with a reason (logged; the owner still sees it, members don't).
--   admin_social_telemetry() returns every measure the database can count today, each with its alert line from
--   settings. Timing measures (feed speed, post time, uploads) need the app's timing log and are listed as such.
-- Additive only (two new columns each on streams and communities, a restrictive read policy). Undo:
--   supabase/undo/UNDO_20261219111100_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_telemetry_days', '7'::jsonb, false, false, 'Days the Corral telemetry looks back over.', 'integer', 1, 90, 'Telemetry: window', 'Social', 'days'),
  ('social_scheduled_late_minutes', '5'::jsonb, false, false, 'A scheduled post this many minutes past due counts as late.', 'integer', 1, 120, 'Telemetry: scheduled post late after', 'Social', 'minutes'),
  ('social_link_fail_alert_pct', '10'::jsonb, false, false, 'Alert when more link previews than this fail in the window.', 'integer', 1, 100, 'Telemetry: link preview failure alert', 'Social', 'percent'),
  ('social_connect_target', '7'::jsonb, false, false, 'Two-way connections a new member should reach in the window.', 'integer', 1, 50, 'Telemetry: connections goal', 'Social', 'connections')
on conflict (key) do nothing;

alter table horsegpt.streams add column turned_off_at timestamptz;
alter table horsegpt.streams add column turned_off_reason text check (turned_off_reason is null or char_length(turned_off_reason) <= 500);
alter table horsegpt.communities add column turned_off_at timestamptz;
alter table horsegpt.communities add column turned_off_reason text check (turned_off_reason is null or char_length(turned_off_reason) <= 500);

create policy streams_not_off on horsegpt.streams as restrictive for select to authenticated
  using (turned_off_at is null or owner_id = (select auth.uid()) or horsegpt.is_admin());
create policy communities_not_off on horsegpt.communities as restrictive for select to authenticated
  using (turned_off_at is null or owner_id = (select auth.uid()) or horsegpt.is_admin());

-- Communities list and join leave out ones Admin turned off.
create or replace function horsegpt.community_list(p_limit integer default 50)
  returns table (id uuid, slug text, name text, about text, paid boolean, members integer, joined boolean, mine boolean)
  language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.about, c.price_ref is not null,
         (select count(*)::int from horsegpt.community_members m where m.community_id = c.id),
         exists (select 1 from horsegpt.community_members m where m.community_id = c.id and m.user_id = (select auth.uid())),
         c.owner_id = (select auth.uid())
  from horsegpt.communities c
  where horsegpt.is_member() and horsegpt.social_item_visible(c.owner_id, c.audience)
    and (c.turned_off_at is null or c.owner_id = (select auth.uid()))
  order by c.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

create or replace function horsegpt.community_join(p_community uuid) returns void
  language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.communities%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.communities where id = p_community;
  if not found or c.turned_off_at is not null or not horsegpt.social_item_visible(c.owner_id, c.audience) then
    raise exception 'HG_NOT_FOUND: no such community' using errcode = '22023';
  end if;
  if c.price_ref is not null then raise exception 'HG_PAID: this community is paid; join through checkout' using errcode = '22023'; end if;
  insert into horsegpt.community_members (community_id, user_id, share_contact)
  values (c.id, v_me, horsegpt.social_setting_bool('social_share_contact_default')
                      and not exists (select 1 from horsegpt.contact_optouts o where o.user_id = v_me and o.all_businesses))
  on conflict do nothing;
end $$;

-- Admin: turn a stream or community off (or back on) with a reason. Logged with the old and new state.
create function horsegpt.admin_social_item_off(p_kind text, p_id uuid, p_off boolean, p_reason text) returns void
  language plpgsql volatile security definer set search_path = '' as $$
declare v_before timestamptz;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'HG_REASON: say why (5 letters or more)' using errcode = '22023'; end if;
  if p_kind = 'stream' then
    select turned_off_at into v_before from horsegpt.streams where id = p_id;
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    update horsegpt.streams set turned_off_at = case when p_off then now() end, turned_off_reason = case when p_off then p_reason end,
           status = case when p_off and status = 'live' then 'ended' else status end where id = p_id;
  elsif p_kind = 'community' then
    select turned_off_at into v_before from horsegpt.communities where id = p_id;
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    update horsegpt.communities set turned_off_at = case when p_off then now() end, turned_off_reason = case when p_off then p_reason end where id = p_id;
  else
    raise exception 'HG_KIND: stream or community' using errcode = '22023';
  end if;
  perform horsegpt.audit_write('social.item_off', p_kind, p_id::text, jsonb_build_object('off', v_before is not null), jsonb_build_object('off', p_off), p_reason);
end $$;
alter function horsegpt.admin_social_item_off(text, uuid, boolean, text) owner to postgres;
revoke all on function horsegpt.admin_social_item_off(text, uuid, boolean, text) from public, anon;
grant execute on function horsegpt.admin_social_item_off(text, uuid, boolean, text) to authenticated;

-- Admin: Corral telemetry from the database. Each row: measure, value, whether it is over its alert line, and note.
create function horsegpt.admin_social_telemetry()
  returns table (measure text, value numeric, alert boolean, note text)
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_days int := horsegpt.social_setting_int('social_telemetry_days');
  v_late int := horsegpt.social_setting_int('social_scheduled_late_minutes');
  v_fail int := horsegpt.social_setting_int('social_link_fail_alert_pct');
  v_goal int := horsegpt.social_setting_int('social_connect_target');
  v_since timestamptz;
  v_n numeric; v_m numeric;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  v_since := now() - make_interval(days => v_days);

  select count(*) into v_n from horsegpt.scheduled_posts s where s.status = 'scheduled' and s.post_at < now() - make_interval(mins => v_late);
  measure := 'scheduled_late'; value := v_n; alert := v_n > 0; note := 'Scheduled posts past due by more than the late setting'; return next;

  select count(*) into v_n from horsegpt.scheduled_posts s where s.status = 'failed' and s.post_at >= v_since;
  measure := 'scheduled_failed'; value := v_n; alert := v_n > 0; note := 'Scheduled posts that could not go up in the window'; return next;

  select count(*) into v_n from horsegpt.accounts a
   where a.setup_done_at >= v_since and not a.is_test
     and not exists (select 1 from horsegpt.follows f where f.follower = a.user_id);
  measure := 'day_one_zero_follows'; value := v_n; alert := v_n > 0; note := 'New members in the window who follow nobody'; return next;

  select count(*) filter (where n >= v_goal), count(*) into v_n, v_m from (
    select a.user_id, (select count(*) from horsegpt.follows f
                        where f.follower = a.user_id and f.target_kind = 'member'
                          and exists (select 1 from horsegpt.follows b where b.follower = f.target_id and b.target_kind = 'member' and b.target_id = a.user_id)) as n
    from horsegpt.accounts a where a.setup_done_at >= v_since and not a.is_test) t;
  measure := 'new_members_reaching_goal'; value := v_n; alert := false; note := format('%s of %s new members reached the two-way connections goal', v_n, v_m); return next;

  select count(*) filter (where not c.ok), count(*) into v_n, v_m from horsegpt.link_cards c where c.fetched_at >= v_since;
  measure := 'link_card_fail_pct'; value := case when v_m = 0 then 0 else round(100 * v_n / v_m, 1) end;
  alert := v_m > 0 and 100 * v_n / v_m > v_fail; note := format('%s of %s link previews failed', v_n, v_m); return next;

  select count(*) into v_n from horsegpt.follows f where f.share_contact and f.created_at >= v_since;
  measure := 'follows_contact_shared'; value := v_n; alert := false; note := 'Follows that shared contact in the window'; return next;

  select count(*) into v_n from horsegpt.audit_log l where l.action = 'social.follower_export' and l.at >= v_since;
  measure := 'follower_exports'; value := v_n; alert := false; note := 'Follower list exports in the window (only owners can export)'; return next;

  select count(*) into v_n from horsegpt.streams s where s.starts_at >= v_since and s.status <> 'scheduled';
  measure := 'streams_started'; value := v_n; alert := false; note := 'Live streams started in the window'; return next;

  select count(*) into v_n from horsegpt.meet_profiles m join horsegpt.accounts a on a.user_id = m.user_id
   where m.is_on and (a.age_group = '13_17' or a.adult_on > current_date or a.is_18_plus is false);
  measure := 'meet_open_under_18'; value := v_n; alert := v_n > 0; note := 'Meet cards switched on by under-18 accounts (stop-ship if any)'; return next;

  select count(*) into v_n from horsegpt.posts p join horsegpt.accounts a on a.user_id = p.author
   where a.is_test and p.audience = 'everyone' and p.hidden_at is null and p.created_at >= v_since;
  measure := 'test_posts_public'; value := v_n; alert := false; note := 'Posts by test accounts at Everyone (members never see test rows)'; return next;
end $$;
alter function horsegpt.admin_social_telemetry() owner to postgres;
revoke all on function horsegpt.admin_social_telemetry() from public, anon;
grant execute on function horsegpt.admin_social_telemetry() to authenticated;

-- Admins see every stream and community (to turn one off), whatever its audience.
create policy streams_admin_read on horsegpt.streams for select to authenticated using (horsegpt.is_admin());
create policy communities_admin_read on horsegpt.communities for select to authenticated using (horsegpt.is_admin());
