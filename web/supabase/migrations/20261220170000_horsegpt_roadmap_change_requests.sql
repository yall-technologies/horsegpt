-- Roadmap change-request governance (S-0-04-05, RC-1..RC-6). Add-only.
-- Undo: supabase/undo/UNDO_20261220170000_horsegpt_roadmap_change_requests.sql

create table if not exists horsegpt.roadmap_change_requests (
  id uuid primary key default gen_random_uuid(),
  change_type text not null check (change_type in ('add', 'remove', 'reorder', 'rescope')),
  item_id text not null check (char_length(btrim(item_id)) between 2 and 64),
  rationale text not null check (char_length(btrim(rationale)) between 8 and 2000),
  pr_link text check (pr_link is null or char_length(btrim(pr_link)) between 8 and 500),
  requested_by uuid,
  approval_status text not null default 'proposed'
    check (approval_status in ('proposed', 'accepted', 'rejected')),
  approved_by uuid,
  approved_at timestamptz,
  inspector_verdict text check (inspector_verdict is null or char_length(inspector_verdict) <= 500),
  merge_commit text check (merge_commit is null or merge_commit ~ '^[0-9a-f]{7,40}$'),
  lesson_ref text check (lesson_ref is null or char_length(lesson_ref) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (approval_status = 'proposed' or (approved_by is not null and approved_at is not null))
);

create index if not exists idx_roadmap_change_requests_status
  on horsegpt.roadmap_change_requests (approval_status, created_at desc);
create index if not exists idx_roadmap_change_requests_item
  on horsegpt.roadmap_change_requests (item_id, created_at desc);

alter table horsegpt.roadmap_change_requests enable row level security;
alter table horsegpt.roadmap_change_requests force row level security;

create policy roadmap_change_requests_admin on horsegpt.roadmap_change_requests
  for select to authenticated using (horsegpt.is_admin());

revoke all on horsegpt.roadmap_change_requests from public, anon, authenticated;
grant select on horsegpt.roadmap_change_requests to authenticated;

create or replace function horsegpt.studio_create_roadmap_change_request(
  p_change_type text,
  p_item_id text,
  p_rationale text,
  p_pr_link text default null,
  p_reason text default ''
)
returns horsegpt.roadmap_change_requests
language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.roadmap_change_requests;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can log a roadmap change request' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  insert into horsegpt.roadmap_change_requests (
    change_type, item_id, rationale, pr_link, requested_by
  ) values (
    btrim(p_change_type),
    btrim(p_item_id),
    btrim(p_rationale),
    nullif(btrim(coalesce(p_pr_link, '')), ''),
    (select auth.uid())
  ) returning * into v_row;
  perform horsegpt.audit_write(
    'studio.roadmap_change_create', 'roadmap_change_request', v_row.id::text, null,
    jsonb_build_object('item_id', v_row.item_id, 'change_type', v_row.change_type),
    btrim(p_reason)
  );
  return v_row;
end $$;

create or replace function horsegpt.studio_list_roadmap_change_requests()
returns setof horsegpt.roadmap_change_requests
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can list roadmap change requests' using errcode = '42501';
  end if;
  return query
    select * from horsegpt.roadmap_change_requests
    order by created_at desc, id desc;
end $$;

create or replace function horsegpt.studio_decide_roadmap_change_request(
  p_id uuid,
  p_decision text,
  p_reason text default ''
)
returns horsegpt.roadmap_change_requests
language plpgsql volatile security definer set search_path = '' as $$
declare v_prev horsegpt.roadmap_change_requests; v_row horsegpt.roadmap_change_requests;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can decide a roadmap change request' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if btrim(coalesce(p_decision, '')) not in ('accepted', 'rejected') then
    raise exception 'HG_BAD_VALUE: decision' using errcode = '22023';
  end if;
  select * into v_prev from horsegpt.roadmap_change_requests where id = p_id for update;
  if not found then
    raise exception 'HG_NOT_FOUND: roadmap change request' using errcode = '22023';
  end if;
  if v_prev.approval_status <> 'proposed' then
    raise exception 'HG_GATE_LOCKED: change request already decided' using errcode = '22023';
  end if;
  update horsegpt.roadmap_change_requests
     set approval_status = btrim(p_decision),
         approved_by = (select auth.uid()),
         approved_at = now(),
         updated_at = now()
   where id = p_id
   returning * into v_row;
  perform horsegpt.audit_write(
    'studio.roadmap_change_decide', 'roadmap_change_request', v_row.id::text,
    jsonb_build_object('approval_status', v_prev.approval_status),
    jsonb_build_object('approval_status', v_row.approval_status),
    btrim(p_reason)
  );
  return v_row;
end $$;

revoke all on function horsegpt.studio_create_roadmap_change_request(text, text, text, text, text) from public, anon;
revoke all on function horsegpt.studio_list_roadmap_change_requests() from public, anon;
revoke all on function horsegpt.studio_decide_roadmap_change_request(uuid, text, text) from public, anon;
grant execute on function horsegpt.studio_create_roadmap_change_request(text, text, text, text, text) to authenticated;
grant execute on function horsegpt.studio_list_roadmap_change_requests() to authenticated;
grant execute on function horsegpt.studio_decide_roadmap_change_request(uuid, text, text) to authenticated;
