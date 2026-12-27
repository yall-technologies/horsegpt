-- FarmFund: every number, list, word and switch the farm loans, grants and programs app goes by, as Admin settings at their starting values. Adds rows only.
-- Undo: supabase/undo/UNDO_20261227040000_horsegpt_farmfund_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('farmfund_remind_days', '14'::jsonb, false, false, 'How many days before a program date, a loss notice date or a loan payment the member is reminded.', 'integer', 1, 120, null, false, 'Days before a date to remind', 'FarmFund', 'days'),
  ('farmfund_loan_remind_days', '5'::jsonb, false, false, 'How many days before a loan payment the member is reminded.', 'integer', 1, 60, null, false, 'Days before a loan payment to remind', 'FarmFund', 'days'),
  ('farmfund_loss_kinds', to_jsonb('livestock=Animals that died or were hurt; feed=Feed or hay; grazing=Grazing; water=Hauling water; fence=Fence; building=Barn or building; equipment=Equipment; other=Something else'::text), false, false, 'What a member can log as lost. Write each as a short key, an equals sign and its name, with semicolons between. Keep a key once people use it; the name can change.', 'text', null, null, 2000, false, 'Kinds of loss', 'FarmFund', null),
  ('farmfund_loss_causes', to_jsonb('storm=Storm or tornado; lightning=Lightning; flood=Flood; blizzard=Blizzard or winter storm; cold=Extreme cold; heat=Extreme heat; drought=Drought; wildfire=Wildfire; disease=Disease; attack=Attack by wild animals; other=Something else'::text), false, false, 'What caused a loss. Write each as key=Name, with semicolons between.', 'text', null, null, 2000, false, 'Causes of loss', 'FarmFund', null),
  ('farmfund_losses_max', '1000'::jsonb, false, false, 'How many losses one member can log.', 'integer', 10, 100000, null, false, 'Losses one member can log', 'FarmFund', 'losses'),
  ('farmfund_photos_max', '20'::jsonb, false, false, 'How many photos or papers one loss can hold.', 'integer', 1, 100, null, false, 'Photos on one loss', 'FarmFund', 'photos'),
  ('farmfund_applications_max', '200'::jsonb, false, false, 'How many applications one member can keep.', 'integer', 5, 5000, null, false, 'Applications one member can keep', 'FarmFund', 'applications'),
  ('farmfund_papers_max', '100'::jsonb, false, false, 'How many papers one application''s list can hold.', 'integer', 10, 1000, null, false, 'Papers on one application', 'FarmFund', 'papers'),
  ('farmfund_loans_max', '200'::jsonb, false, false, 'How many loans one member can keep.', 'integer', 5, 5000, null, false, 'Loans one member can keep', 'FarmFund', 'loans'),
  ('farmfund_stale_days', '365'::jsonb, false, false, 'A program not checked against its official page for this many days says so.', 'integer', 30, 1095, null, false, 'Days until a program needs a new check', 'FarmFund', 'days'),
  ('farmfund_advice_note', to_jsonb('HorseGPT keeps your papers in order. It does not lend money, decide who qualifies, or give legal, tax or financial advice, and it sends nothing to an agency for you. The agency decides. Check its own page before you count on anything here.'::text), false, false, 'The line shown on every FarmFund screen.', 'text', null, null, 600, false, 'Words on FarmFund screens', 'FarmFund', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'farm-funding', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('farmfund_remind_days', 'farmfund_loan_remind_days', 'farmfund_loss_kinds', 'farmfund_loss_causes', 'farmfund_losses_max', 'farmfund_photos_max', 'farmfund_applications_max', 'farmfund_papers_max', 'farmfund_loans_max', 'farmfund_stale_days', 'farmfund_advice_note')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('app_farmfund', true, false, 'FarmFund: farm loans, grants, disaster programs and scholarships. Off hides it everywhere; everything saved is kept.')
on conflict (key) do nothing;

insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, description, words, pages) values
  ('farm_programs', 'farm-funding', 'read', false, false, '{find_programs}', 'Look up farm loans, grants, disaster programs and scholarships', '{loan,loans,grant,grants,program,programs,scholarship,scholarships,usda,fsa,disaster,microloan,préstamo,préstamos,beca,becas,subvención,programa}', '{/fund}')
on conflict (tool_key) do nothing;

-- The name behind a key in one of the lists above ("key=Name; key=Name"), or null when the list doesn't have it.
create or replace function horsegpt.fund_word(p_setting text, p_key text)
returns text language sql stable security definer set search_path = '' as $$
  select btrim(substr(x, strpos(x, '=') + 1)) from horsegpt.system_settings s, regexp_split_to_table(s.value #>> '{}', ';') x
   where s.key = p_setting and p_setting in ('farmfund_loss_kinds', 'farmfund_loss_causes') and strpos(x, '=') > 0 and lower(btrim(split_part(x, '=', 1))) = lower(btrim(p_key)) limit 1;
$$;
revoke all on function horsegpt.fund_word(text, text) from public, anon, authenticated;
