-- Mute reaches further: a group's posts and one private chat can go quiet, and a muted seller's ads leave the marketplace list.
-- Undo: supabase/undo/UNDO_20261226120000_horsegpt_mute_everywhere.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('mute_everywhere', true, false, 'Lets members mute a group or a private chat, and takes a muted seller''s ads off their marketplace list. Off: saved mutes of groups and chats are kept but do nothing.')
on conflict (key) do nothing;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('mute_list_rows', '500'::jsonb, false, false, 'The most muted people, pages, groups and chats the safety page lists for a member, newest first.', 'integer', 50, 2000, null, false, 'Muted list: most rows', 'Reports', 'rows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'trust-safety', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('mute_list_rows')
on conflict (key) do nothing;

-- Groups and private chats a member muted. People and pages stay in mutes, whose list of kinds can't grow.
create table horsegpt.muted_places (
  id uuid primary key default gen_random_uuid(),
  muter uuid not null default auth.uid() references auth.users(id) on delete cascade,
  target_kind text not null check (target_kind in ('group', 'chat')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (muter, target_kind, target_id)
);
comment on table horsegpt.muted_places is 'Groups and private chats a member muted. Only they can see it.';
alter table horsegpt.muted_places enable row level security;
alter table horsegpt.muted_places force row level security;
create policy muted_places_select on horsegpt.muted_places for select to authenticated using (muter = (select auth.uid()));
create policy muted_places_insert on horsegpt.muted_places for insert to authenticated with check (muter = (select auth.uid()) and horsegpt.is_member() and horsegpt.starter_switch_on('mute_everywhere'));
create policy muted_places_delete on horsegpt.muted_places for delete to authenticated using (muter = (select auth.uid()));
revoke all on horsegpt.muted_places from public, anon, authenticated;
grant select, delete on horsegpt.muted_places to authenticated;
grant insert (target_kind, target_id) on horsegpt.muted_places to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('muted_places', 'id', '{id}', 'crm_subscription_consent', 'mute', null, null, 'muter', 'belongs_to', true, false, 'A group or private chat a member muted')
on conflict (home_table) do nothing;
create trigger muted_places_node after insert or delete or update of muter, target_id on horsegpt.muted_places for each row execute function core.sync_node_trigger();

-- The other person in one of my private chats (both chat stores); empty when the chat isn't mine.
create or replace function horsegpt.chat_other(p_chat uuid) returns uuid
language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select case when t.member_a = (select auth.uid()) then t.member_b else t.member_a end from horsegpt.barnline_threads t
      where t.id = p_chat and (select auth.uid()) in (t.member_a, t.member_b)),
    (select c.other_id from horsegpt.dm_thread_card(p_chat) c));
$$;

-- Did I mute this member, or the page they act through?
create or replace function horsegpt.muted_by_me(p_member uuid, p_profile uuid default null) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.starter_switch_on('mute_everywhere') and exists (select 1 from horsegpt.mutes m where m.muter = (select auth.uid())
    and ((m.target_kind = 'member' and m.target_id = p_member) or (m.target_kind = 'profile' and m.target_id = p_profile)));
$$;

-- Did this member mute the group or private chat a notice is about? Invites and join requests still arrive.
create or replace function horsegpt.muted_place(p_user uuid, p_ref_kind text, p_ref_id uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.starter_switch_on('mute_everywhere') and exists (select 1 from horsegpt.muted_places m where m.muter = p_user
    and ((p_ref_kind = 'thread' and m.target_kind = 'chat' and m.target_id = p_ref_id)
      or (p_ref_kind = 'group_post' and m.target_kind = 'group'
          and m.target_id = (select p.group_id from horsegpt.group_posts p where p.id = p_ref_id))));
$$;
revoke all on function horsegpt.chat_other(uuid), horsegpt.muted_by_me(uuid, uuid), horsegpt.muted_place(uuid, text, uuid) from public, anon;
revoke all on function horsegpt.muted_place(uuid, text, uuid) from authenticated;
grant execute on function horsegpt.chat_other(uuid), horsegpt.muted_by_me(uuid, uuid) to authenticated, service_role;
grant execute on function horsegpt.muted_place(uuid, text, uuid) to service_role;

CREATE OR REPLACE FUNCTION horsegpt.notify(p_user uuid, p_category text, p_kind text, p_title text, p_body text DEFAULT NULL::text, p_link text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid, p_ref_kind text DEFAULT NULL::text, p_ref_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_in boolean; v_em boolean; v_id uuid;
begin
  if p_user is null or not horsegpt.account_active(p_user) or p_user = p_actor then return null; end if;
  if p_actor is not null and p_category <> 'safety' and (
       exists (select 1 from horsegpt.blocks b where b.blocker = p_user and b.blocked = p_actor)
       or exists (select 1 from horsegpt.mutes m where m.muter = p_user and m.target_kind = 'member' and m.target_id = p_actor)
       or horsegpt.muted_place(p_user, p_ref_kind, p_ref_id)) then
    return null;
  end if;
  select np.in_app, np.email into v_in, v_em from horsegpt.notification_pref(p_user, p_category) np;
  if not v_in and not v_em then return null; end if;
  insert into horsegpt.notifications (user_id, category, kind, title, body, link, actor, ref_kind, ref_id, show_in_app, email_state)
  values (p_user, p_category, p_kind, left(p_title, 200), left(p_body, 1000), p_link, p_actor, p_ref_kind, p_ref_id,
          v_in, case when v_em then 'pending' else 'none' end)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.market_search(p_kind text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_breed text DEFAULT NULL::text, p_sex text DEFAULT NULL::text, p_discipline text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_min_cents bigint DEFAULT NULL::bigint, p_max_cents bigint DEFAULT NULL::bigint, p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_sort text DEFAULT 'new'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, kind text, title text, price_cents bigint, price_mode text, breed text, sex text, color text, foal_year integer, city text, state text, photo_path text, featured boolean, saved boolean, seller_label text, created_at timestamp with time zone, total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with f as (
    select left(btrim(translate(coalesce(p_q, ''), '%_\', '')), 80) q,
           extract(year from now())::int y
  )
  select l.id, l.kind, l.title, l.price_cents, l.price_mode, l.breed, l.sex, l.color, l.foal_year, l.city, l.state,
         l.photos -> 0 ->> 'path', coalesce(l.featured_until > now(), false),
         exists (select 1 from horsegpt.listing_saves s where s.listing_id = l.id and s.user_id = (select auth.uid())),
         horsegpt.member_label(l.seller_id, l.profile_id), l.created_at, count(*) over ()
  from horsegpt.listings l, f
  where horsegpt.is_member() and l.status = 'active' and l.expires_at > now()
    and not horsegpt.muted_by_me(l.seller_id, l.profile_id)
    and (p_kind is null or l.kind = p_kind
         or (p_kind = 'lease_share' and l.kind in ('horse_lease', 'horse_share')))
    and (f.q = '' or l.title ilike '%' || f.q || '%' or l.description ilike '%' || f.q || '%'
         or l.breed ilike '%' || f.q || '%' or l.sire ilike '%' || f.q || '%' or l.dam ilike '%' || f.q || '%')
    and (p_breed is null or l.breed ilike p_breed)
    and (p_sex is null or l.sex = p_sex)
    and (p_discipline is null or p_discipline = any (l.disciplines))
    and (p_state is null or l.state = upper(p_state))
    and (p_min_cents is null or l.price_cents >= p_min_cents)
    and (p_max_cents is null or l.price_cents <= p_max_cents)
    and (p_min_age is null or l.foal_year <= f.y - p_min_age)
    and (p_max_age is null or l.foal_year >= f.y - p_max_age)
  order by
    case when p_sort = 'featured' or p_sort is null then coalesce(l.featured_until > now(), false) end desc nulls last,
    case when p_sort = 'price_low' then l.price_cents end asc nulls last,
    case when p_sort = 'price_high' then l.price_cents end desc nulls last,
    l.created_at desc, l.id
  limit least(greatest(coalesce(p_limit, 24), 1), 50) offset least(greatest(coalesce(p_offset, 0), 0), 5000);
$function$;

CREATE OR REPLACE FUNCTION horsegpt.social_my_mutes()
 RETURNS TABLE(target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              when 'group' then coalesce((select g.name from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)), 'A group')
              when 'chat' then coalesce('Chat with ' || horsegpt.display_name(horsegpt.chat_other(m.target_id)), 'A private chat')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case m.target_kind
              when 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id))
              when 'group' then (select g.slug from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)) end,
         m.created_at
  from (select x.muter, x.target_kind, x.target_id, x.created_at from horsegpt.mutes x
        union all select y.muter, y.target_kind, y.target_id, y.created_at from horsegpt.muted_places y) m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit horsegpt.setting_int('mute_list_rows');
$function$;
