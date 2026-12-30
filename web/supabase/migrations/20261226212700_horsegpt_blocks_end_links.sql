-- A block means stop. It ends a page helper either way round, and ends an ask to connect a parent that is still open.
-- A parent already connected is not cut off by a block (a teen could otherwise shut a real parent out): our team is told and decides.
-- Undo: web/supabase/undo/UNDO_20261226212700_horsegpt_blocks_end_links.sql
create or replace function horsegpt.can_act_for(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.delegates d
    where d.owner_id = p_owner and d.delegate_id = (select auth.uid()) and horsegpt.account_active(p_owner) and not horsegpt.blocked_either(p_owner));
$$;

create or replace function horsegpt._block_ends_links()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_a uuid; v_b uuid; v_teen uuid; r record;
begin
  delete from horsegpt.delegates d where (d.owner_id, d.delegate_id) in ((new.blocker, new.blocked), (new.blocked, new.blocker));
  select l.link_id into v_a from horsegpt_lockbox.links l where l.user_id = new.blocker;
  select l.link_id into v_b from horsegpt_lockbox.links l where l.user_id = new.blocked;
  update horsegpt_lockbox.guardian_links g set ended_at = now(), end_reason = 'removed'
   where (g.guardian_link, g.minor_link) in ((v_a, v_b), (v_b, v_a)) and g.approved_at is null and g.ended_at is null;
  select horsegpt.user_of_link(g.minor_link) into v_teen from horsegpt_lockbox.guardian_links g
   where (g.guardian_link, g.minor_link) in ((v_a, v_b), (v_b, v_a)) and g.approved_at is not null and g.ended_at is null limit 1;
  -- Once a day for one teen, so blocking over and over doesn't fill our team's notices.
  if v_teen is not null and not exists (select 1 from horsegpt.notifications n where n.kind = 'parent_blocked' and n.ref_id = v_teen and n.created_at > now() - interval '1 day') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'parent_blocked', 'A teen and their connected parent have a block between them', null, '/admin/parents', null, 'member', v_teen);
    end loop;
  end if;
  return null;
end $$;
create trigger blocks_end_links after insert on horsegpt.blocks for each row execute function horsegpt._block_ends_links();
revoke all on function horsegpt._block_ends_links() from public, anon, authenticated;
