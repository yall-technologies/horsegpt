-- Taking a child rider off keeps their name in the lockbox, where no member can read it, instead of writing "Removed" over it (DATA-1).
-- Nothing about that child can be changed afterwards. What these apps add to "download my data" is in 20261226213900.
-- Undo: web/supabase/undo/UNDO_20261226212800_horsegpt_child_names_kept.sql
create or replace function horsegpt.guardian_remove_child(p_child uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c horsegpt_lockbox.child_riders%rowtype;
begin
  select * into c from horsegpt_lockbox.child_riders ch where ch.id = p_child and ch.guardian_link = horsegpt_lockbox.my_link() and ch.moved_at is null
     and not exists (select 1 from horsegpt_lockbox.guardian_links g where g.child_id = ch.id and g.end_reason = 'removed') for update;
  if not found then raise exception 'Not your child rider' using errcode = '42501'; end if;
  -- An invite to their own account stops working, and the "turns 18 soon" reminder has nobody left to be about.
  update horsegpt.invite_links i set revoked_at = now() where i.id = c.release_invite_id and i.used_at is null and i.revoked_at is null;
  update horsegpt_lockbox.child_riders set release_invite_id = null, adult_notice_at = coalesce(adult_notice_at, now()) where id = p_child;
  update horsegpt_lockbox.consent_records set withdrawn_at = now() where child_id = p_child and withdrawn_at is null;
  delete from horsegpt.profiles where id = c.profile_id;
  update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where child_id = p_child and ended_at is null;  -- last: from here on the record is closed
end $$;

create or replace function horsegpt._child_taken_off_stays()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_child uuid;
begin
  if tg_table_name = 'child_riders' then v_child := old.id; else v_child := new.child_id; end if;
  if exists (select 1 from horsegpt_lockbox.guardian_links g where g.child_id = v_child and g.end_reason = 'removed') then
    raise exception 'Not your child rider' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger child_riders_taken_off_stays before update on horsegpt_lockbox.child_riders for each row execute function horsegpt._child_taken_off_stays();
create trigger consent_records_taken_off_stays before insert on horsegpt_lockbox.consent_records for each row when (new.child_id is not null) execute function horsegpt._child_taken_off_stays();
revoke all on function horsegpt._child_taken_off_stays() from public, anon, authenticated;
