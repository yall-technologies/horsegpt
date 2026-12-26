-- A stallion's or mare's offspring, the wall of posts that tag them, what is hidden, incentive deadlines and events near them, and a fuller stallion search. Additive.
-- Undo: web/supabase/undo/UNDO_20261225230500_horsegpt_offspring_and_finder.sql
-- Nothing here opens a horse or a post to anyone new: each row still passes that horse's or post's own rule.
create table if not exists horsegpt.offspring_choices (
  id uuid primary key default gen_random_uuid(),
  parent_animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  foal_animal_id uuid references horsegpt.animals (id) on delete cascade,
  post_id uuid references horsegpt.posts (id) on delete cascade,
  choice text not null check (choice in ('shown', 'hidden')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz not null default now(),
  check (num_nonnulls(foal_animal_id, post_id) = 1),
  unique (parent_animal_id, foal_animal_id),
  unique (parent_animal_id, post_id)
);
create index if not exists idx_offspring_choices_foal on horsegpt.offspring_choices (foal_animal_id);
create index if not exists idx_offspring_choices_post on horsegpt.offspring_choices (post_id);
create index if not exists idx_offspring_choices_by on horsegpt.offspring_choices (decided_by);

-- Who may arrange a parent's offspring page: a stallion's side, or whoever can change the mare.
create or replace function horsegpt.offspring_keeper(p_parent uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select horsegpt.stallion_side(p_parent); $$;

-- A foal counts when it is tied to this parent, or came from a tracked breeding. One that only names the parent in words is a suggestion the keeper answers.
create or replace function horsegpt.offspring_of(p_parent uuid)
returns table (foal_id uuid, how text, choice text) language sql stable security definer set search_path = '' as $$
  with p as (select a.id, lower(btrim(a.name)) as name, a.sex from horsegpt.animals a where a.id = p_parent and horsegpt.can_view_animal(p_parent)),
  found as (
    select t.animal_id as foal, 1 as rank from horsegpt.animal_parentage t, p where t.parent_animal_id = p.id and t.side in ('sire', 'dam')
    union all select b.foal_animal_id, 1 from horsegpt.breedings b, p where b.foal_animal_id is not null and p.id in (b.stallion_animal_id, b.mare_animal_id)
    union all select a.id, 2 from horsegpt.animals a, p
      where a.id <> p.id and char_length(p.name) > 2 and lower(btrim(case when p.sex in ('mare', 'filly') then a.dam else a.sire end)) = p.name and horsegpt.offspring_keeper(p.id)
        and not exists (select 1 from horsegpt.animal_parentage t where t.animal_id = a.id and t.parent_animal_id is not null and t.parent_animal_id <> p.id and t.side = case when p.sex in ('mare', 'filly') then 'dam' else 'sire' end)
    union all select c.foal_animal_id, 1 from horsegpt.offspring_choices c, p where c.parent_animal_id = p.id and c.choice = 'shown' and c.foal_animal_id is not null)
  select f.foal, case when min(f.rank) = 1 then 'tied' else 'named' end, max(c.choice)
    from found f join horsegpt.animals a on a.id = f.foal and a.hidden_at is null
    left join horsegpt.offspring_choices c on c.parent_animal_id = p_parent and c.foal_animal_id = f.foal
   where horsegpt.can_view_animal(f.foal) and not exists (select 1 from horsegpt.horse_merges m where m.copy_id = f.foal and m.undone_at is null)
   group by f.foal;
$$;

create or replace function horsegpt.offspring_list(p_parent uuid)
returns table (animal_id uuid, name text, unnamed boolean, sex text, color text, foal_year int, dam text, sire text, photo text, for_sale boolean, how text, state text, programs text[])
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.unnamed, a.sex, a.color, a.foal_year, a.dam, a.sire,
         coalesce((select ph.path from horsegpt.animal_photos ph where ph.animal_id = a.id and ph.is_cover limit 1), a.photo_path), a.sale_status = 'for_sale', o.how,
         case when o.choice = 'hidden' then 'hidden' when o.how = 'named' then 'suggested' else 'shown' end,
         (select coalesce(array_agg(distinct coalesce(pr.name, e.program_name)), '{}') from horsegpt.program_enrollments e left join horsegpt.programs pr on pr.id = e.program_id where e.animal_id = a.id)
    from horsegpt.offspring_of(p_parent) o join horsegpt.animals a on a.id = o.foal_id
   where (o.how = 'tied' and coalesce(o.choice, 'shown') = 'shown') or horsegpt.offspring_keeper(p_parent)
   order by a.foal_year desc nulls last, a.name limit 300;
$$;

create or replace function horsegpt.offspring_choose(p_parent uuid, p_foal uuid, p_post uuid, p_choice text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.offspring_keeper(p_parent) then raise exception 'HG_NOT_FOUND: that horse is not yours' using errcode = '42501'; end if;
  if (p_foal is not null and not exists (select 1 from horsegpt.offspring_of(p_parent) o where o.foal_id = p_foal)) or (p_post is not null and not horsegpt.can_see_post(p_post)) then
    raise exception 'HG_NOT_FOUND: that is not on this page' using errcode = '22023';
  end if;
  if p_foal is not null then
    insert into horsegpt.offspring_choices as c (parent_animal_id, foal_animal_id, choice, decided_by) values (p_parent, p_foal, p_choice, (select auth.uid()))
    on conflict (parent_animal_id, foal_animal_id) do update set choice = excluded.choice, decided_by = excluded.decided_by, decided_at = now();
  else
    insert into horsegpt.offspring_choices as c (parent_animal_id, post_id, choice, decided_by) values (p_parent, p_post, p_choice, (select auth.uid()))
    on conflict (parent_animal_id, post_id) do update set choice = excluded.choice, decided_by = excluded.decided_by, decided_at = now();
  end if;
end $$;

-- The wall. Posts that tag the parent or an offspring shown here, by the parent's own rule for tags. p_held gives the keeper what is waiting or hidden.
create or replace function horsegpt.offspring_wall(p_parent uuid, p_before timestamptz default null, p_limit int default 6, p_held boolean default false)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  with me as (select horsegpt.offspring_keeper(p_parent) as keeper, coalesce((select d.offspring_tag_rule from horsegpt.stallion_details d where d.animal_id = p_parent), 'anyone') as rule),
  kin as materialized (select o.foal_id as id from horsegpt.offspring_of(p_parent) o where o.how = 'tied' and coalesce(o.choice, 'shown') = 'shown' union all select p_parent where horsegpt.can_view_animal(p_parent)),
  tagged as materialized (
    select p.id, p.created_at, min(k.id::text) filter (where k.id <> p_parent) as foal, p.author,
           (select c.choice from horsegpt.offspring_choices c where c.parent_animal_id = p_parent and c.post_id = p.id) as choice
      from kin k join horsegpt.post_tags t on t.tag_kind = 'animal' and t.tag_id = k.id join horsegpt.posts p on p.id = t.post_id
     where p.kind = 'post' and p.created_at < coalesce(p_before, 'infinity'::timestamptz) and horsegpt.can_see_post(p.id)
     group by p.id, p.created_at, p.author),
  sorted as (
    select x.id, x.created_at, x.foal, case when x.choice is not null then x.choice when me.rule = 'anyone' then 'shown'
             when x.author = (select a.owner_id from horsegpt.animals a where a.id = p_parent) then 'shown' when me.rule = 'approve' then 'waiting' else 'hidden' end as state
      from tagged x, me),
  page as (select s.*, row_number() over (order by s.created_at desc) as n from sorted s, me where case when p_held then me.keeper and s.state <> 'shown' else s.state = 'shown' end
            order by s.created_at desc limit greatest(1, least(coalesce(p_limit, 6), 50)))
  select c.card || jsonb_build_object('wall_state', p.state, 'wall_foal', p.foal, 'wall_foal_name', (select a.name from horsegpt.animals a where a.id = p.foal::uuid))
    from page p join horsegpt.post_cards(array(select x.id from page x order by x.n)) c(card) on (c.card ->> 'id')::uuid = p.id order by p.n;
$$;

-- For the stallion's side: the next deadlines of the programs he is in, with his foals of the year each one is for.
create or replace function horsegpt.offspring_deadlines(p_parent uuid default null)
returns table (stallion_id uuid, stallion text, program_id uuid, program text, label text, due_on date, fee_cents bigint, applies_year int, foals jsonb)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, pr.id, pr.name, d.label, d.due_on, d.fee_cents, d.applies_year,
         (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'in', exists (select 1 from horsegpt.program_enrollments e where e.animal_id = a.id and (e.program_id = pr.id or lower(btrim(e.program_name)) = lower(pr.name)))) order by a.name), '[]'::jsonb)
            from horsegpt.offspring_of(s.id) o join horsegpt.animals a on a.id = o.foal_id where o.how = 'tied' and coalesce(o.choice, 'shown') = 'shown' and (d.applies_year is null or a.foal_year = d.applies_year))
    from horsegpt.my_stallions() s join horsegpt.stallion_details sd on sd.animal_id = s.id
    join horsegpt.programs pr on exists (select 1 from unnest(sd.incentives) i where lower(btrim(i)) = lower(btrim(pr.name)))
    join horsegpt.program_deadlines d on d.program_id = pr.id
   where (p_parent is null or s.id = p_parent) and d.due_on between current_date and current_date + horsegpt.setting_int('incentive_days_ahead', 120)
   order by d.due_on, s.name limit 200;
$$;

-- Events coming up near where an offspring lives, using only farm pages open to members. Distance when both have a map point, else the same state.
create or replace function horsegpt.offspring_events(p_parent uuid)
returns table (event_id uuid, slug text, name text, starts_on date, city text, state text, foals text[], miles int)
language sql stable security definer set search_path = '' as $$
  with home as materialized (
    select a.name as foal, p.state, p.lat::float8 as lat, p.lng::float8 as lng from horsegpt.offspring_of(p_parent) o join horsegpt.animals a on a.id = o.foal_id
      join horsegpt.profiles p on p.id = coalesce(a.lives_at_profile_id, a.farm_id) and p.visibility = 'members' and p.hidden_at is null
     where o.how = 'tied' and coalesce(o.choice, 'shown') = 'shown'),
  near as (
    select e.id, h.foal, case when e.lat is not null and h.lat is not null then
             (3958.8 * 2 * asin(sqrt(least(1, power(sin(radians(e.lat::float8 - h.lat) / 2), 2) + cos(radians(h.lat)) * cos(radians(e.lat::float8)) * power(sin(radians(e.lng::float8 - h.lng) / 2), 2)))))::int end as mi, e.state = h.state as same
      from horsegpt.events e cross join home h
     where e.starts_on between current_date and current_date + horsegpt.setting_int('offspring_event_days', 60) and e.status <> 'draft' and e.hidden_at is null)
  select e.id, e.slug, e.name, e.starts_on, e.city, e.state, array_agg(distinct n.foal), min(n.mi)
    from near n join horsegpt.events e on e.id = n.id
   where (n.mi <= horsegpt.setting_int('offspring_event_miles', 100) or (n.mi is null and n.same)) and horsegpt.can_view_event(e.id)
   group by e.id order by e.starts_on, e.name limit 30;
$$;

-- The directory with the season in it. Free for every stallion; the few shown first change by the day and nobody pays for it.
create or replace function horsegpt.stallion_finder(p_q text default null, p_method text default null, p_state text default null, p_breed text default null, p_max_fee_cents bigint default null, p_program text default null, p_year int default null, p_open boolean default false, p_sort text default 'name', p_limit int default 200)
returns table (animal_id uuid, name text, breed text, color text, foal_year int, sire text, dam text, registry_ref text, photo text, fee_cents bigint, fee_year int, methods text[], incentives text[], station_name text, state text, standing_profile_slug text,
  season_open boolean, places_left int, live_foal boolean, accepting boolean, foals int, day_pick boolean)
language sql stable security definer set search_path = '' as $$
  with y as (select coalesce(p_year, extract(year from now())::int) as year),
  rows as (
    select a.*, sd.fee_cents as d_fee, sd.fee_year as d_year, sd.methods, sd.incentives, sd.station_name, sd.accepting_bookings, coalesce(sp.state, fp.state) as at_state, case when sp.visibility = 'members' and sp.hidden_at is null then sp.slug end as at_slug,
           s.fee_cents as s_fee, s.season_year, s.is_open, s.live_foal, horsegpt.stallion_places_left(a.id, y.year) as places, md5(current_date::text || a.id::text) as draw
      from y cross join horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
      left join horsegpt.stallion_seasons s on s.animal_id = a.id and s.season_year = y.year
      left join horsegpt.profiles sp on sp.id = sd.standing_at_profile_id
      left join horsegpt.profiles fp on fp.id = a.farm_id and fp.visibility = 'members' and fp.hidden_at is null
     where horsegpt.is_member() and a.visibility = 'members' and a.hidden_at is null and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id) and horsegpt.test_row_visible(a.owner_id)),
  picks as (select r.id from rows r where r.accepting_bookings and coalesce(r.is_open, true) and horsegpt.horse_switch('stallions_featured_on') order by r.draw limit horsegpt.setting_int('stallions_featured', 6))
  select r.id, r.name, r.breed, r.color, r.foal_year, r.sire, r.dam, r.registry_ref, coalesce((select ph.path from horsegpt.animal_photos ph where ph.animal_id = r.id and ph.is_cover limit 1), r.photo_path),
         coalesce(r.s_fee, r.d_fee), case when r.s_fee is not null then r.season_year else r.d_year end, r.methods, r.incentives, r.station_name, r.at_state, r.at_slug,
         r.accepting_bookings and coalesce(r.is_open, true) and coalesce(r.places, 1) > 0, r.places, coalesce(r.live_foal, false), r.accepting_bookings,
         (select count(*)::int from horsegpt.animal_parentage t where t.parent_animal_id = r.id and t.side = 'sire'), r.id in (select p.id from picks p)
    from rows r
   where (coalesce(btrim(p_q), '') = '' or concat_ws(' ', r.name, r.sire, r.dam) ilike '%' || left(btrim(translate(p_q, '%_\', '')), 80) || '%')
     and (p_method is null or p_method = any (r.methods)) and (p_state is null or r.at_state = upper(p_state)) and (p_breed is null or lower(r.breed) = lower(p_breed))
     and (p_max_fee_cents is null or coalesce(r.s_fee, r.d_fee) <= p_max_fee_cents)
     and (p_program is null or exists (select 1 from unnest(r.incentives) i where lower(btrim(i)) = lower(btrim(p_program))))
     and (not coalesce(p_open, false) or (r.accepting_bookings and coalesce(r.is_open, true) and coalesce(r.places, 1) > 0))
   order by case when p_sort = 'fee_low' then coalesce(r.s_fee, r.d_fee) end nulls last, case when p_sort = 'fee_high' then coalesce(r.s_fee, r.d_fee) end desc nulls last, case when p_sort = 'newest' then r.created_at end desc nulls last, lower(r.name), r.id
   limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

-- Everything a stallion's side can add keeps a horse from being merged away while it is there, like his bookings already do.
CREATE OR REPLACE FUNCTION horsegpt.horse_merge_busy(p_animal uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_horses' where exists (select 1 from horsegpt.barn_horses x where x.animal_id = p_animal)
  union all select 'board_plans' where exists (select 1 from horsegpt.board_plans x where x.animal_id = p_animal)
  union all select 'bookings' where exists (select 1 from horsegpt.bookings x where x.animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.foal_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.mare_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.recipient_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.stallion_animal_id = p_animal)
  union all select 'care_helper_asks' where exists (select 1 from horsegpt.care_helper_asks x where x.animal_id = p_animal)
  union all select 'care_invites' where exists (select 1 from horsegpt.care_invites x where x.animal_id = p_animal)
  union all select 'client_contracts' where exists (select 1 from horsegpt.client_contracts x where x.animal_id = p_animal)
  union all select 'entries' where exists (select 1 from horsegpt.entries x where x.animal_id = p_animal)
  union all select 'groups' where exists (select 1 from horsegpt.groups x where x.animal_id = p_animal)
  union all select 'horse_links' where exists (select 1 from horsegpt.horse_links x where x.animal_id = p_animal)
  union all select 'horse_shares' where exists (select 1 from horsegpt.horse_shares x where x.animal_id = p_animal)
  union all select 'invoice_lines' where exists (select 1 from horsegpt.invoice_lines x where x.animal_id = p_animal)
  union all select 'listings' where exists (select 1 from horsegpt.listings x where x.animal_id = p_animal)
  union all select 'ownership_changes' where exists (select 1 from horsegpt.ownership_changes x where x.animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.mare_animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.stallion_animal_id = p_animal)
  union all select 'provider_horses' where exists (select 1 from horsegpt.provider_horses x where x.animal_id = p_animal)
  union all select 'race_entries' where exists (select 1 from horsegpt.race_entries x where x.animal_id = p_animal)
  union all select 'racing_partnerships' where exists (select 1 from horsegpt.racing_partnerships x where x.animal_id = p_animal)
  union all select 'sale_results' where exists (select 1 from horsegpt.sale_results x where x.animal_id = p_animal)
  union all select 'sales_leads' where exists (select 1 from horsegpt.sales_leads x where x.animal_id = p_animal)
  union all select 'stall_bookings' where exists (select 1 from horsegpt.stall_bookings x where x.animal_id = p_animal)
  union all select 'stallion_details' where exists (select 1 from horsegpt.stallion_details x where x.animal_id = p_animal)
  union all select 'stallion_semen_log' where exists (select 1 from horsegpt.stallion_semen_log x where x.animal_id = p_animal)
  union all select 'stallion_seasons' where exists (select 1 from horsegpt.stallion_seasons x where x.animal_id = p_animal)
  union all select 'breeding_rights' where exists (select 1 from horsegpt.breeding_rights x where x.stallion_animal_id = p_animal)
  union all select 'breeding_contract_templates' where exists (select 1 from horsegpt.breeding_contract_templates x where x.stallion_animal_id = p_animal)
  union all select 'offspring_choices' where exists (select 1 from horsegpt.offspring_choices x where x.parent_animal_id = p_animal)
  union all select 'offspring_choices' where exists (select 1 from horsegpt.offspring_choices x where x.foal_animal_id = p_animal)
  union all select 'safety_checkins' where exists (select 1 from horsegpt_lockbox.safety_checkins x where x.animal_id = p_animal)) b(home) limit 1;
$function$;

alter table horsegpt.offspring_choices enable row level security;
alter table horsegpt.offspring_choices force row level security;
create policy offspring_choices_select on horsegpt.offspring_choices for select to authenticated using (horsegpt.offspring_keeper(parent_animal_id));
revoke all on horsegpt.offspring_choices from public, anon, authenticated;
grant select on horsegpt.offspring_choices to authenticated;
grant select, insert, update, delete on horsegpt.offspring_choices to service_role;
revoke all on function horsegpt.offspring_keeper(uuid), horsegpt.offspring_of(uuid), horsegpt.offspring_list(uuid), horsegpt.offspring_choose(uuid, uuid, uuid, text), horsegpt.offspring_wall(uuid, timestamptz, int, boolean), horsegpt.offspring_deadlines(uuid), horsegpt.offspring_events(uuid),
  horsegpt.stallion_finder(text, text, text, text, bigint, text, int, boolean, text, int) from public, anon, authenticated;
grant execute on function horsegpt.offspring_keeper(uuid), horsegpt.offspring_list(uuid), horsegpt.offspring_choose(uuid, uuid, uuid, text), horsegpt.offspring_wall(uuid, timestamptz, int, boolean), horsegpt.offspring_deadlines(uuid), horsegpt.offspring_events(uuid),
  horsegpt.stallion_finder(text, text, text, text, bigint, text, int, boolean, text, int) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('offspring_choices', 'id', '{id}', 'document_artifact', 'offspring_choice', null, null, 'decided_by', 'created_by', true, false, 'What a horse''s offspring page shows or hides')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'offspring_choices__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A choice is about a horse', 'offspring_choices', 'id', '{parent_animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger offspring_choices_node after insert or delete or update of parent_animal_id, decided_by on horsegpt.offspring_choices for each row execute function core.sync_node_trigger();
