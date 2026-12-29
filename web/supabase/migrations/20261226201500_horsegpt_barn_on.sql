-- Barn stays closed unless Admin's app_barn_manager switch is on. Missing or off keeps the new barn tables closed.
-- Does not replace barn_can. Undo: supabase/undo/UNDO_20261226201500_horsegpt_barn_on.sql
create or replace function horsegpt.barn_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.feature_flags f where f.key = 'app_barn_manager' and f.enabled);
$$;
revoke all on function horsegpt.barn_on() from public, anon, authenticated;
grant execute on function horsegpt.barn_on() to authenticated, service_role;

create or replace function horsegpt.barn_must_be_on()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.barn_on() then
    raise exception 'HG_OFF: Barn is switched off' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function horsegpt.barn_must_be_on() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'barn_sites','barn_member_cards','barn_rules','barn_pins','barn_files','barn_horse_cards','barn_horse_jobs','barn_job_ticks',
    'barn_keep_apart','turnout_ticks','chore_details','chore_reports','shift_templates','shift_swaps','stock_moves','stock_orders',
    'stock_order_lines','barn_repairs','field_jobs','boarder_requests','barn_charges','area_bookings','barn_links','barn_screens',
    'barn_pin_codes','barn_code_looks','barn_staff_pins','barn_kiosk_misses','barn_announcement_reads','pinned_farms','barn_late_sends'
  ]
  loop
    execute format('drop policy if exists %I on horsegpt.%I', t || '_switch', t);
    execute format('create policy %I on horsegpt.%I as restrictive for all to authenticated using (horsegpt.barn_on()) with check (horsegpt.barn_on())', t || '_switch', t);
    execute format('drop trigger if exists %I on horsegpt.%I', t || '_switch', t);
    execute format('create trigger %I before insert or update or delete on horsegpt.%I for each row execute function horsegpt.barn_must_be_on()', t || '_switch', t);
  end loop;
end $$;
-- The Day 1 seed left this switch on. Barn stays closed until Admin turns it on in Settings.
update horsegpt.feature_flags set enabled = false where key = 'app_barn_manager';
