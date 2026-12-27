-- StableCover, the policy: more kinds, cover lines, notice hours, an agent page, a saved paper and the "Insured" line on a horse page. Builds on Money's stablecover_policies.
-- Undo: supabase/undo/UNDO_20261227010100_horsegpt_insurance_policies.sql
alter table horsegpt.stablecover_policies add column if not exists kind_key text check (kind_key ~ '^[a-z][a-z0-9_]{1,29}$');
alter table horsegpt.stablecover_policies add column if not exists notice_hours integer check (notice_hours between 1 and 8760);
alter table horsegpt.stablecover_policies add column if not exists agent_page_id uuid references horsegpt.profiles (id) on delete set null;
alter table horsegpt.stablecover_policies add column if not exists paper_upload_id uuid references horsegpt.uploads (id) on delete set null;
alter table horsegpt.stablecover_policies add column if not exists show_insured boolean not null default false;
create index if not exists stablecover_policies_horse_idx on horsegpt.stablecover_policies (horse_uuid) where horse_uuid is not null;
create index if not exists stablecover_policies_agent_idx on horsegpt.stablecover_policies (agent_page_id) where agent_page_id is not null;
create index if not exists stablecover_policies_paper_idx on horsegpt.stablecover_policies (paper_upload_id) where paper_upload_id is not null;

-- Whether the person asking keeps this policy: their own, or a barn's whose money they handle.
create or replace function horsegpt.cover_mine(p_policy uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.stablecover_policies s where s.id = p_policy and horsegpt.money_can(s.owner_id, s.barn_id, true));
$$;

create table if not exists horsegpt.stablecover_covers (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references horsegpt.stablecover_policies (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cover_key text not null check (cover_key ~ '^[a-z][a-z0-9_]{1,29}$'),
  limit_cents bigint check (limit_cents between 0 and 100000000000),
  note text check (char_length(note) <= 200),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists stablecover_covers_policy_idx on horsegpt.stablecover_covers (policy_id, position);
create index if not exists stablecover_covers_by_idx on horsegpt.stablecover_covers (created_by);
comment on table horsegpt.stablecover_covers is 'Extra cover a policy lists, like necropsy or tack, each with its own limit.';
alter table horsegpt.stablecover_covers enable row level security;
alter table horsegpt.stablecover_covers force row level security;
create policy stablecover_covers_read on horsegpt.stablecover_covers for select to authenticated using (horsegpt.cover_mine(policy_id));
revoke all on horsegpt.stablecover_covers from public, anon, authenticated;
grant select on horsegpt.stablecover_covers to authenticated;
grant select, insert, update, delete on horsegpt.stablecover_covers to service_role;
create trigger stablecover_covers_node after delete on horsegpt.stablecover_covers for each row execute function core.sync_node_trigger();

-- Saves a policy with everything StableCover adds. Money's own save still checks who may, the horse and the dates, and sets the reminder.
create or replace function horsegpt.cover_policy_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_key text := p ->> 'kind_key'; v_agent uuid := nullif(p ->> 'agent_page_id', '')::uuid; v_paper uuid := nullif(p ->> 'paper_upload_id', '')::uuid; v_old uuid; v_was uuid; c jsonb; n integer := 0;
begin
  if horsegpt.cover_word('insurance_kinds', v_key) is null and v_key is distinct from (select s.kind_key from horsegpt.stablecover_policies s where s.id = p_id) then
    raise exception 'HG_BAD_KIND: pick the kind of policy' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p -> 'covers', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p -> 'covers', '[]'::jsonb)) > 20 then raise exception 'HG_TOO_MANY: 20 cover lines at most' using errcode = '22023'; end if;
  v_id := horsegpt.money_policy_save(p_id, (p - 'status') || jsonb_build_object('kind', case when v_key in ('mortality', 'medical', 'liability', 'property', 'trailer') then v_key else 'other' end));
  select s.paper_upload_id, s.agent_page_id into v_old, v_was from horsegpt.stablecover_policies s where s.id = v_id;
  -- An agent already on the policy stays, also when their page is closed today.
  if v_agent is not null and v_agent is distinct from v_was and not exists (select 1 from horsegpt.profiles a where a.id = v_agent and a.service_kind = 'insurance' and a.hidden_at is null and a.visibility = 'members' and not horsegpt.blocked_either(a.owner_id)) then
    raise exception 'HG_NOT_FOUND: that agent''s page is gone' using errcode = '22023'; end if;
  if v_paper is not null and v_paper is distinct from v_old and not exists (select 1 from horsegpt.uploads u where u.id = v_paper and u.owner_id = v_me and u.status <> 'undone') then
    raise exception 'HG_NOT_FOUND: that paper is not one of yours' using errcode = '42501'; end if;
  update horsegpt.stablecover_policies set kind_key = v_key, notice_hours = (p ->> 'notice_hours')::integer, agent_page_id = v_agent, paper_upload_id = v_paper,
    show_insured = coalesce((p ->> 'show_insured')::boolean, false) where id = v_id;
  delete from horsegpt.stablecover_covers where policy_id = v_id;
  for c in select * from jsonb_array_elements(coalesce(p -> 'covers', '[]'::jsonb)) loop
    if horsegpt.cover_word('insurance_covers', c ->> 'key') is null then raise exception 'HG_BAD_COVER: pick each cover from the list' using errcode = '22023'; end if;
    n := n + 1;
    insert into horsegpt.stablecover_covers (policy_id, created_by, cover_key, limit_cents, note, position) values (v_id, v_me, c ->> 'key', (c ->> 'limit_cents')::bigint, nullif(btrim(c ->> 'note'), ''), n);
  end loop;
  return v_id;
end $$;

-- Whether this person owns the horse, alone or with a share. A barn that only keeps or cares for a horse doesn't speak for its insurance.
create or replace function horsegpt.cover_owns(p_user uuid, p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = p_user)
      or exists (select 1 from horsegpt.horse_ownership_shares h where h.animal_id = p_animal and h.user_id = p_user and h.status = 'active');
$$;

-- The horses the person asking owns, alone or with a share, by the name they use. A co-owner is listed too, also for a horse whose page is private.
create or replace function horsegpt.cover_own_horses()
returns table (id uuid, name text) language sql stable security definer set search_path = '' as $$
  select a.id, coalesce(nullif(btrim(a.barn_name), ''), a.name) from horsegpt.animals a
   where horsegpt.is_member() and (a.owner_id = (select auth.uid()) or a.id in (select h.animal_id from horsegpt.horse_ownership_shares h where h.user_id = (select auth.uid()) and h.status = 'active'))
   order by 2, 1;
$$;

-- "Insured" on a horse page: yes only while a policy runs today, its keeper owns the horse, and they left the box ticked. Says nothing else about the policy.
create or replace function horsegpt.horse_insured(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('app_insurance') and horsegpt.flag_on('insurance_badge') and horsegpt.can_view_animal(p_animal) and exists (
    select 1 from horsegpt.stablecover_policies s where s.horse_uuid = p_animal and s.show_insured and s.status = 'bound'
       and s.ends_on >= current_date and coalesce(s.starts_on, current_date) <= current_date and horsegpt.account_active(horsegpt.money_keeper(s.owner_id, s.barn_id)) and horsegpt.cover_owns(horsegpt.money_keeper(s.owner_id, s.barn_id), p_animal));
$$;

-- Prices horses of the same breed and sex brought, and this horse's own last sale. Runs as the person asking, so it reads only sales they may see.
create or replace function horsegpt.cover_sales_like(p_animal uuid, p_years integer)
returns table (sales integer, low_cents bigint, middle_cents bigint, high_cents bigint, own_cents bigint, own_on date, own_sale text) language sql stable set search_path = '' as $$
  with h as (select a.id, lower(btrim(a.breed)) breed, a.sex::text sex from horsegpt.animals a where a.id = p_animal),
  like_it as (select r.price_cents from horsegpt.sale_results r join horsegpt.animals a on a.id = r.animal_id cross join h
               where a.id <> h.id and lower(btrim(a.breed)) = h.breed and a.sex::text = h.sex and r.outcome = 'sold' and r.price_cents > 0
                 and r.sale_date > current_date - make_interval(years => least(greatest(p_years, 1), 20))),
  mine as (select r.price_cents, r.sale_date, r.sale_name from horsegpt.sale_results r where r.animal_id = p_animal and r.outcome = 'sold' and r.price_cents > 0 order by r.sale_date desc nulls last limit 1)
  select count(*)::integer, (percentile_cont(0.25) within group (order by l.price_cents))::bigint, (percentile_cont(0.5) within group (order by l.price_cents))::bigint, (percentile_cont(0.75) within group (order by l.price_cents))::bigint,
         (select m.price_cents from mine m), (select m.sale_date from mine m), (select m.sale_name from mine m)
    from like_it l;
$$;

revoke all on function horsegpt.cover_mine(uuid), horsegpt.cover_policy_save(uuid, jsonb), horsegpt.cover_owns(uuid, uuid), horsegpt.cover_own_horses(), horsegpt.horse_insured(uuid), horsegpt.cover_sales_like(uuid, integer) from public, anon, authenticated;
grant execute on function horsegpt.cover_own_horses(), horsegpt.cover_mine(uuid), horsegpt.cover_policy_save(uuid, jsonb), horsegpt.horse_insured(uuid), horsegpt.cover_sales_like(uuid, integer) to authenticated, service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('stablecover_covers', 'id', '{id}', 'contract_legal_waiver', 'stablecover_cover', null, null, 'created_by', 'belongs_to', true, true, 'A cover line on a policy, made a node when first looked up')
on conflict (home_table) do nothing;
