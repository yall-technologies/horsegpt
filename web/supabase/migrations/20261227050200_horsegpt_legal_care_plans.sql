-- DealPapers, the care plan: who takes a horse if something happens to its owner, what it needs, and the money set aside. For a will or a pet trust, with an attorney.
-- Undo: supabase/undo/UNDO_20261227050200_horsegpt_legal_care_plans.sql
create table if not exists horsegpt.legal_care_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  guardian_name text not null check (char_length(btrim(guardian_name)) between 1 and 120),
  guardian_contact text check (char_length(guardian_contact) <= 200),
  backup_name text check (char_length(backup_name) <= 120),
  backup_contact text check (char_length(backup_contact) <= 200),
  money_cents bigint check (money_cents between 0 and 100000000000),
  money_where text check (char_length(money_where) <= 300),
  care text check (char_length(care) <= 2000),
  wishes text check (char_length(wishes) <= 2000),
  papers_at text check (char_length(papers_at) <= 300),
  guardian_id uuid references auth.users (id) on delete set null,
  shared_at timestamptz,
  answer text check (answer in ('yes', 'no')),
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, animal_id)
);
create index if not exists legal_care_plans_guardian_idx on horsegpt.legal_care_plans (guardian_id) where guardian_id is not null;
create index if not exists legal_care_plans_animal_idx on horsegpt.legal_care_plans (animal_id);
comment on table horsegpt.legal_care_plans is 'One plan per horse and owner. Private to its writer, and to the guardian while it is shared and its writer still owns the horse.';
alter table horsegpt.legal_care_plans enable row level security;
alter table horsegpt.legal_care_plans force row level security;
create policy legal_care_plans_own on horsegpt.legal_care_plans for select to authenticated using (owner_id = (select auth.uid()));
revoke all on horsegpt.legal_care_plans from public, anon, authenticated;
grant select on horsegpt.legal_care_plans to authenticated;
grant select, insert, update, delete on horsegpt.legal_care_plans to service_role;

-- True while the person named may read the plan: not after a no, a sale, or a block between the two. The writer's account need not be open: that is when a plan is needed.
create or replace function horsegpt.care_plan_shown(p horsegpt.legal_care_plans, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p.guardian_id = p_user and p.shared_at is not null and p.answer is distinct from 'no' and horsegpt.papers_owns(p.owner_id, p.animal_id)
     and not exists (select 1 from horsegpt.blocks b where (b.blocker = p.owner_id and b.blocked = p_user) or (b.blocker = p_user and b.blocked = p.owner_id));
$$;

-- Saves a plan from its form. The same words again change nothing. On a shared plan, new words take the answer off, tell the person named and count as a send, as a changed paper does.
-- A new name for who takes the horse ends the sharing, and so does a person who can't be reached any more. A no stays a no until the plan is shared again.
create or replace function horsegpt.care_plan_save(p_animal uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_money text := nullif(btrim(coalesce(p ->> 'money_cents', '')), ''); n horsegpt.legal_care_plans%rowtype; c horsegpt.legal_care_plans%rowtype; v_reach boolean; v_stop boolean;
begin
  if not horsegpt.is_member() then raise exception 'HG_NOT_MEMBER: sign in' using errcode = '42501'; end if;
  if not (horsegpt.flag_on('app_contracts_legal') and horsegpt.flag_on('papers_care_plans')) then raise exception 'HG_OFF: care plans' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS: a parent makes papers for somebody under 18' using errcode = '42501'; end if;
  if not horsegpt.papers_owns(v_me, p_animal) then raise exception 'HG_NOT_YOURS: horse' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p ->> 'guardian_name', '')), '') is null then raise exception 'HG_MISSING: Who takes the horse' using errcode = '22023'; end if;
  if v_money is not null and v_money !~ '^[0-9]{1,11}$' then raise exception 'HG_BAD_NUMBER: Money set aside' using errcode = '22023'; end if;
  n.guardian_name := left(btrim(p ->> 'guardian_name'), 120); n.guardian_contact := left(nullif(btrim(p ->> 'guardian_contact'), ''), 200);
  n.backup_name := left(nullif(btrim(p ->> 'backup_name'), ''), 120); n.backup_contact := left(nullif(btrim(p ->> 'backup_contact'), ''), 200);
  n.money_cents := v_money::bigint; n.money_where := left(nullif(btrim(p ->> 'money_where'), ''), 300);
  n.care := left(nullif(btrim(p ->> 'care'), ''), 2000); n.wishes := left(nullif(btrim(p ->> 'wishes'), ''), 2000); n.papers_at := left(nullif(btrim(p ->> 'papers_at'), ''), 300);
  insert into horsegpt.legal_care_plans (owner_id, animal_id, guardian_name, guardian_contact, backup_name, backup_contact, money_cents, money_where, care, wishes, papers_at)
  values (v_me, p_animal, n.guardian_name, n.guardian_contact, n.backup_name, n.backup_contact, n.money_cents, n.money_where, n.care, n.wishes, n.papers_at)
  on conflict (owner_id, animal_id) do nothing returning id into v_id;
  if v_id is not null then return v_id; end if;
  select * into c from horsegpt.legal_care_plans where owner_id = v_me and animal_id = p_animal for update;
  if c.id is null then raise exception 'HG_NOT_FOUND: plan' using errcode = '22023'; end if;
  if (c.guardian_name, c.guardian_contact, c.backup_name, c.backup_contact, c.money_cents, c.money_where, c.care, c.wishes, c.papers_at)
     is not distinct from (n.guardian_name, n.guardian_contact, n.backup_name, n.backup_contact, n.money_cents, n.money_where, n.care, n.wishes, n.papers_at) then return c.id; end if;
  v_reach := coalesce(c.guardian_id is not null and horsegpt.account_active(c.guardian_id) and not horsegpt.blocked_either(c.guardian_id), false);
  v_stop := c.shared_at is not null and (c.guardian_name <> n.guardian_name or not v_reach);
  if c.shared_at is not null and v_reach and c.answer is distinct from 'no' then
    if v_stop then perform horsegpt.notify(c.guardian_id, 'messages', 'care_plan', 'A care plan you were named in now names somebody else', null, '/deal-papers/care-plans', v_me, 'care_plan', c.id);
    else
      perform horsegpt.papers_count_send('care_plan', c.id);
      perform horsegpt.notify(c.guardian_id, 'messages', 'care_plan', 'A care plan that names you changed. Read it and answer again', null, '/deal-papers/care-plans/' || c.id, v_me, 'care_plan', c.id);
    end if;
  end if;
  update horsegpt.legal_care_plans set guardian_name = n.guardian_name, guardian_contact = n.guardian_contact, backup_name = n.backup_name, backup_contact = n.backup_contact, money_cents = n.money_cents,
    money_where = n.money_where, care = n.care, wishes = n.wishes, papers_at = n.papers_at, updated_at = now(),
    guardian_id = case when not v_stop then c.guardian_id end, shared_at = case when not v_stop then c.shared_at end,
    answer = case when not v_stop and c.answer = 'no' then c.answer end, answered_at = case when not v_stop and c.answer = 'no' then c.answered_at end where id = c.id;
  return c.id;
end $$;

create or replace function horsegpt.care_plan_share(p_plan uuid, p_handle text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.legal_care_plans%rowtype; v_other uuid;
begin
  select * into c from horsegpt.legal_care_plans where id = p_plan and owner_id = v_me for update;
  if c.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: plan' using errcode = '22023'; end if;
  if not (horsegpt.flag_on('app_contracts_legal') and horsegpt.flag_on('papers_care_plans')) then raise exception 'HG_OFF: care plans' using errcode = '22023'; end if;
  if not horsegpt.papers_owns(v_me, c.animal_id) then raise exception 'HG_NOT_YOURS: horse' using errcode = '42501'; end if;
  v_other := horsegpt.papers_other(p_handle);
  perform horsegpt.papers_count_send('care_plan', p_plan);
  update horsegpt.legal_care_plans set guardian_id = v_other, shared_at = now(), answer = null, answered_at = null where id = p_plan;
  perform horsegpt.notify(v_other, 'messages', 'care_plan', 'Somebody named you to take a horse if something happens to them', null, '/deal-papers/care-plans/' || p_plan, v_me, 'care_plan', p_plan);
end $$;
create or replace function horsegpt.care_plan_unshare(p_plan uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.legal_care_plans set guardian_id = null, shared_at = null, answer = null, answered_at = null where id = p_plan and owner_id = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: plan' using errcode = '22023'; end if;
end $$;
-- p_seen is the updated_at of the words on the screen. A yes counts only for those words; a no needs none.
create or replace function horsegpt.care_plan_answer(p_plan uuid, p_yes boolean, p_seen timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.legal_care_plans%rowtype;
begin
  select * into c from horsegpt.legal_care_plans where id = p_plan for update;
  if c.id is null or not horsegpt.is_member() or not coalesce(horsegpt.care_plan_shown(c, v_me), false) then raise exception 'HG_NOT_FOUND: plan' using errcode = '22023'; end if;
  if p_yes is null then raise exception 'HG_MISSING: yes or no' using errcode = '22023'; end if;
  if p_yes and c.updated_at is distinct from p_seen then raise exception 'HG_PLAN_CHANGED: read it again' using errcode = '22023'; end if;
  if c.answer is not distinct from (case when p_yes then 'yes' else 'no' end) then return; end if;
  update horsegpt.legal_care_plans set answer = case when p_yes then 'yes' else 'no' end, answered_at = now() where id = p_plan;
  perform horsegpt.notify(c.owner_id, 'messages', 'care_plan', case when p_yes then 'The person you named said yes to taking your horse' else 'The person you named can''t take your horse. Pick somebody else' end, null, '/deal-papers/care-plans/' || p_plan, v_me, 'care_plan', p_plan);
end $$;
create or replace function horsegpt.care_plan_drop(p_plan uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.legal_care_plans where id = p_plan and owner_id = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: plan' using errcode = '22023'; end if;
end $$;

-- The plans a member wrote and the ones shared with them, with the horse's name, which a guardian may have no other way to see.
create or replace function horsegpt.care_plans_mine(p_plan uuid default null)
returns table (id uuid, mine boolean, animal_id uuid, horse text, writer text, guardian_member text, guardian_name text, guardian_contact text, backup_name text, backup_contact text, money_cents bigint, money_where text, care text, wishes text, papers_at text,
  shared_at timestamptz, answer text, still_owner boolean, updated_at timestamptz) language sql stable security definer set search_path = '' as $$
  select c.id, c.owner_id = (select auth.uid()), case when c.owner_id = (select auth.uid()) then c.animal_id end, a.name, horsegpt.display_name(c.owner_id), horsegpt.display_name(c.guardian_id), c.guardian_name, c.guardian_contact, c.backup_name, c.backup_contact, c.money_cents,
         c.money_where, c.care, c.wishes, c.papers_at, c.shared_at, c.answer, horsegpt.papers_owns(c.owner_id, c.animal_id), c.updated_at
    from horsegpt.legal_care_plans c join horsegpt.animals a on a.id = c.animal_id
   where horsegpt.is_member() and (p_plan is null or c.id = p_plan) and (c.owner_id = (select auth.uid()) or (c.guardian_id = (select auth.uid()) and horsegpt.care_plan_shown(c, (select auth.uid()))))
   order by c.owner_id = (select auth.uid()) desc, a.name;
$$;
revoke all on function horsegpt.care_plan_shown(horsegpt.legal_care_plans, uuid), horsegpt.care_plan_save(uuid, jsonb), horsegpt.care_plan_share(uuid, text), horsegpt.care_plan_unshare(uuid), horsegpt.care_plan_answer(uuid, boolean, timestamptz), horsegpt.care_plan_drop(uuid), horsegpt.care_plans_mine(uuid) from public, anon, authenticated;
grant execute on function horsegpt.care_plan_save(uuid, jsonb), horsegpt.care_plan_share(uuid, text), horsegpt.care_plan_unshare(uuid), horsegpt.care_plan_answer(uuid, boolean, timestamptz), horsegpt.care_plan_drop(uuid), horsegpt.care_plans_mine(uuid) to authenticated, service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('legal_care_plans', 'id', '{id}', 'document_artifact', 'care_plan', null, null, 'owner_id', 'belongs_to', true, true, 'Who takes a horse if something happens to its owner, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger legal_care_plans_node after delete on horsegpt.legal_care_plans for each row execute function core.sync_node_trigger();
