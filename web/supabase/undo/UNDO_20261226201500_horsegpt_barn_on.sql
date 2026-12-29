-- Undoes 20261226201500. The new barn tables stay; the switch no longer closes them.
-- Puts app_barn_manager back to the Day 1 seed value.
update horsegpt.feature_flags set enabled = true where key = 'app_barn_manager';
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
    execute format('drop trigger if exists %I on horsegpt.%I', t || '_switch', t);
    execute format('drop policy if exists %I on horsegpt.%I', t || '_switch', t);
  end loop;
end $$;
drop function if exists horsegpt.barn_must_be_on();
drop function if exists horsegpt.barn_on();
