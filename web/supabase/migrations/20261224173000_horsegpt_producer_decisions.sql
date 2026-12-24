-- Staff's answer to "I run events" and "this event is mine" now reaches the member and the audit log. Before, both functions existed but no screen
-- called them, so nobody could be approved, and they told nobody and logged nothing. Same doors, same rules. Changes no data.
-- Undo: supabase/undo/UNDO_20261224173000_horsegpt_producer_decisions.sql
create or replace function horsegpt.admin_decide_producer(p_app uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare a horsegpt.producer_applications%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide producer applications' using errcode = '42501'; end if;
  update horsegpt.producer_applications
     set status = case when p_approve then 'approved' else 'rejected' end, reviewed_by = (select auth.uid()), reviewed_at = now(),
         review_note = left(p_note, 500)
   where id = p_app and status = 'pending' returning * into a;
  if not found then raise exception 'HG_NOT_PENDING' using errcode = '22023'; end if;
  perform horsegpt.audit_write('producer_decide', 'producer_application', a.id::text, null, jsonb_build_object('status', a.status, 'member', a.user_id), a.review_note);
  perform horsegpt.notify(a.user_id, 'account', 'producer_decided', case when p_approve then 'You can run events now' else 'Your request to run events was turned down' end,
    case when p_approve then a.org_name || ' is checked. Open your producer page to start.' else coalesce(a.review_note, 'Open your producer page to ask again.') end, '/producer');
end $$;

create or replace function horsegpt.admin_decide_event_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c horsegpt.event_claims%rowtype; v_event text;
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
  select name into v_event from horsegpt.events where id = c.event_id;
  perform horsegpt.audit_write('event_claim_decide', 'event_claim', c.id::text, null,
    jsonb_build_object('approved', p_approve, 'event', c.event_id, 'member', c.claimer), left(p_note, 500));
  perform horsegpt.notify(c.claimer, 'account', 'event_claim_decided', left(case when p_approve then 'You now run ' else 'Your claim was turned down: ' end || v_event, 200),
    case when p_approve then 'It''s on your producer page.' else p_note end, '/producer');
end $$;
