-- The waitlist can be used (SAAS-120): one place per person, only a real email or phone number, and a screen where admins read it.
-- Adds two functions and replaces save_waitlist_lead. Changes no saved row. Undo: supabase/undo/UNDO_20261224198000_horsegpt_waitlist_desk.sql
create or replace function horsegpt.save_waitlist_lead(p_contact text, p_house text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_contact text := btrim(coalesce(p_contact, ''));
  v_mail boolean := v_contact ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$';
  v_digits text := regexp_replace(v_contact, '\D', '', 'g');
  v_hash text;
begin
  if p_house is null or p_house !~ '^[a-z0-9]{8,24}$' then
    raise exception 'house code required' using errcode = '22023';
  end if;
  if char_length(v_contact) > 200 or not (v_mail or (v_contact ~ '^[0-9+() .-]+$' and char_length(v_digits) between 10 and 15)) then
    raise exception 'contact required' using errcode = '22023';
  end if;
  v_hash := encode(sha256(convert_to(case when v_mail then lower(v_contact) else right(v_digits, 10) end, 'UTF8')), 'hex');
  perform pg_advisory_xact_lock(hashtextextended(v_hash, 0));
  -- Asking twice keeps the first place. The caller can't tell, so nobody can look up who is on the list.
  if exists (select 1 from horsegpt.invite_waitlist w where v_hash in (w.email_hash, w.phone_hash)) then return p_house; end if;
  insert into horsegpt.invite_waitlist (house_code, email_hash, phone_hash, status)
  values (p_house, case when v_mail then v_hash end, case when not v_mail then v_hash end, 'waiting') returning id into v_id;
  insert into horsegpt_lockbox.waitlist_contacts (waitlist_id, contact) values (v_id, v_contact);
  return p_house;
end $$;

-- Who is waiting, longest first. Someone who joined with that email since then shows as joined.
create or replace function horsegpt.admin_waitlist(p_status text default 'waiting', p_limit integer default 100)
returns table (id uuid, contact text, status text, created_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    with l as (
      select w.id, c.contact, w.created_at,
             case when exists (select 1 from auth.users u where lower(u.email) = lower(c.contact)) then 'joined' else w.status end as status
        from horsegpt.invite_waitlist w join horsegpt_lockbox.waitlist_contacts c on c.waitlist_id = w.id)
    select l.id, l.contact, l.status, l.created_at, count(*) over () from l
     where l.status = p_status order by l.created_at limit greatest(1, least(p_limit, 500));
end $$;

create or replace function horsegpt.admin_waitlist_set(p_id uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was text;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('waiting', 'invited', 'closed') then raise exception 'HG_BAD_VALUE: waiting, invited or closed' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: write a reason' using errcode = '22023'; end if;
  select w.status into v_was from horsegpt.invite_waitlist w where w.id = p_id for update;
  if not found then raise exception 'HG_NOT_FOUND: nobody there' using errcode = '22023'; end if;
  update horsegpt.invite_waitlist set status = p_status where id = p_id;
  perform horsegpt.audit_write('waitlist.' || p_status, 'invite_waitlist', p_id::text, jsonb_build_object('status', v_was), jsonb_build_object('status', p_status), p_reason);
end $$;
revoke all on function horsegpt.save_waitlist_lead(text, text), horsegpt.admin_waitlist(text, integer), horsegpt.admin_waitlist_set(uuid, text, text) from public, anon, authenticated;
grant execute on function horsegpt.save_waitlist_lead(text, text) to service_role;
grant execute on function horsegpt.admin_waitlist(text, integer), horsegpt.admin_waitlist_set(uuid, text, text) to authenticated;
