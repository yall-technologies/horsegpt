-- Registration numbers as horse keys. Add-only. Undo: UNDO_20261219_ident.sql
-- Found Dec 19: equine_db.horses.reg_no is empty, so SGP's registration numbers matched nothing. Our registration
-- numbers live in barrel_db.horses.reg_no (57,578 rows). Its horse_key is unique and already tied to exactly one
-- horse UUID, so a registration number there points to one horse. 3,275 of 3,697 SGP horses with a usable number
-- match one by number AND name.

create or replace function ident.reg_norm(p text) returns text language sql immutable as $$
  select case when p ~ '\d{5,}' then nullif(ltrim(upper(regexp_replace(p, '[^A-Za-z0-9]', '', 'g')), '0'), '') end;
$$;

-- 1. Registration numbers we hold become source ids, but only when the number belongs to one horse UUID.
--    A number shared by more than one horse goes to ident.key_conflicts instead of picking one.
create or replace function ident.seed_reg_numbers() returns jsonb language plpgsql as $$
declare n_ok int; n_conf int;
begin
  drop table if exists _r;
  create temp table _r on commit drop as
  select ident.reg_norm(bh.reg_no) as reg, s.thing_uuid
  from barrel_db.horses bh
  join ident.source_ids s on s.kind = 'horse' and s.system = 'barrel' and s.source_key = bh.horse_key
  where ident.reg_norm(bh.reg_no) is not null;
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'reg_no', reg, min(thing_uuid::text)::uuid, 'id', 'registration number on barrel_db.horses'
  from _r group by reg having count(distinct thing_uuid) = 1
  on conflict do nothing;
  get diagnostics n_ok = row_count;
  insert into ident.key_conflicts (kind, system, source_key, claimed_by, held_by)
  select distinct 'horse', 'reg_no', r.reg, r.thing_uuid, null::uuid
  from _r r where r.reg in (select reg from _r group by reg having count(distinct thing_uuid) > 1)
  on conflict do nothing;
  get diagnostics n_conf = row_count;
  return jsonb_build_object('reg_numbers_linked', n_ok, 'shared_numbers_sent_to_conflicts', n_conf);
end $$;

-- 2. SGP horses: same registration number and same name as one horse UUID is an exact match. This also clears
--    horses that were waiting for review: their right candidate is marked auto_linked and the others rejected.
create or replace function ident.link_sgp_by_reg() returns jsonb language plpgsql as $$
declare n_link int; n_closed int;
begin
  drop table if exists _s;
  create temp table _s on commit drop as
  select r.horse_site_id as hid, max(r.horse_name) as name, max(ident.reg_norm(r.registration_number)) as reg
  from raw.sgp_runs_pull r
  where ident.reg_norm(r.registration_number) is not null
    and not exists (select 1 from ident.source_ids s where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = r.horse_site_id)
  group by r.horse_site_id;
  drop table if exists _m;
  create temp table _m on commit drop as
  select distinct x0.hid, t.thing_uuid
  from _s x0
  join ident.source_ids s on s.kind = 'horse' and s.system = 'reg_no' and s.source_key = x0.reg
  join ident.things t on t.thing_uuid = s.thing_uuid and ident.norm(t.label) = ident.norm(x0.name);
  insert into ident.source_ids (kind, system, source_key, thing_uuid, key_type, method)
  select 'horse', 'sgp_horse', m.hid, m.thing_uuid, 'id', 'same registration number and name'
  from _m m where m.hid in (select hid from _m group by hid having count(*) = 1)
  on conflict do nothing;
  get diagnostics n_link = row_count;
  update pipeline.match_candidates m
  set status = case when m.right_ref = s.thing_uuid::text then 'auto_linked' else 'rejected' end,
      reviewed_by = 'registration number', reviewed_at = now()
  from ident.source_ids s
  where s.kind = 'horse' and s.system = 'sgp_horse' and s.method = 'same registration number and name'
    and m.kind = 'horse' and m.left_ref = 'sgp_horse:' || s.source_key and m.status = 'review';
  get diagnostics n_closed = row_count;
  update ident.source_waiting w set reason = 'linked by registration number', checked_at = now()
  from ident.source_ids s
  where s.kind = 'horse' and s.system = 'sgp_horse' and s.source_key = w.source_key and w.system = 'sgp_horse'
    and w.reason <> 'linked by registration number';
  return jsonb_build_object('linked_by_registration', n_link, 'review_rows_closed', n_closed);
end $$;

create or replace view ident.review_waiting as
select kind, system, count(*) as ids from ident.source_waiting where reason not like 'linked%' group by 1, 2;
