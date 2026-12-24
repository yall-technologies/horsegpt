-- Undo of 20261224198000_horsegpt_waitlist_desk.sql: the earlier save_waitlist_lead comes back. Everyone on the list stays on it.
drop function if exists horsegpt.admin_waitlist_set(uuid, text, text);
drop function if exists horsegpt.admin_waitlist(text, integer);
create or replace function horsegpt.save_waitlist_lead(p_contact text, p_house text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_contact text := btrim(coalesce(p_contact, ''));
  v_email text;
  v_phone text;
begin
  if char_length(v_contact) < 5 then
    raise exception 'contact required' using errcode = '22023';
  end if;
  if p_house is null or p_house !~ '^[a-z0-9]{8,24}$' then
    raise exception 'house code required' using errcode = '22023';
  end if;
  if position('@' in v_contact) > 0 then
    v_email := encode(sha256(convert_to(lower(v_contact), 'UTF8')), 'hex');
  else
    v_phone := encode(sha256(convert_to(v_contact, 'UTF8')), 'hex');
  end if;
  insert into horsegpt.invite_waitlist (house_code, email_hash, phone_hash, status)
  values (p_house, v_email, v_phone, 'waiting')
  returning id into v_id;
  insert into horsegpt_lockbox.waitlist_contacts (waitlist_id, contact)
  values (v_id, v_contact);
  return p_house;
end $$;
revoke all on function horsegpt.save_waitlist_lead(text, text) from public, anon, authenticated;
grant execute on function horsegpt.save_waitlist_lead(text, text) to service_role;
