-- Waitlist contact stays in the lockbox. Turnstile is a database setting, off until keys are set.
-- Undo: supabase/undo/UNDO_20261221001500_horsegpt_waitlist_turnstile.sql

create table if not exists horsegpt_lockbox.waitlist_contacts (
  id uuid primary key default gen_random_uuid(),
  waitlist_id uuid not null unique references horsegpt.invite_waitlist(id),
  contact text not null,
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.waitlist_contacts enable row level security;
alter table horsegpt_lockbox.waitlist_contacts force row level security;
create policy waitlist_contacts_admin on horsegpt_lockbox.waitlist_contacts
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt_lockbox.waitlist_contacts from public, anon, authenticated;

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

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('turnstile_on', 'false'::jsonb, false, true, 'Require Cloudflare Turnstile before a join text is sent.', 'boolean', null, null, null, false, 'Turnstile on join', 'Sign-in', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'accounts-signin', s.category, s.value_kind, '{}'::jsonb, s.unit,
       coalesce(s.label, s.key), s.description, 'low'
  from horsegpt.system_settings s
 where s.key = 'turnstile_on'
on conflict (key) do nothing;
