-- Undoes 20261224173000: the two answers go back to telling nobody and logging nothing.
create or replace function horsegpt.admin_decide_producer(p_app uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide producer applications' using errcode = '42501'; end if;
  update horsegpt.producer_applications
     set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = (select auth.uid()), reviewed_at = now(),
         review_note = left(p_note, 500)
   where id = p_app and status = 'pending';
  if not found then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.admin_decide_event_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c horsegpt.event_claims%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide event claims' using errcode = '42501'; end if;
  select * into c from horsegpt.event_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  update horsegpt.event_claims set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = (select auth.uid()), decided_at = now(), decision_note = left(p_note, 500)
   where id = p_claim;
  if p_approve then
    insert into horsegpt.event_staff (event_id, user_id, role, added_by)
    values (c.event_id, c.claimer, 'secretary', (select auth.uid())) on conflict do nothing;
  end if;
end $$;
