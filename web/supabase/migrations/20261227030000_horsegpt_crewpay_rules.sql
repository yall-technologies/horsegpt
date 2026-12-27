-- CrewPay's numbers, words and switches as Admin settings, overtime rules by state with the day each starts, and the list of papers to keep. Adds rows and two tables only.
-- Undo: supabase/undo/UNDO_20261227030000_horsegpt_crewpay_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('crewpay_note', to_jsonb('Not legal, tax or insurance advice. This adds up what you typed. Check your state''s rules, or ask an accountant or a lawyer.'::text), false, false, 'The line shown on every CrewPay screen.', 'text', null, null, 500, false, 'Words on CrewPay screens', 'CrewPay', null),
  ('crewpay_run_days', '14'::jsonb, false, false, 'How many days a new pay run covers until the member changes it.', 'integer', 1, 62, null, false, 'Days in a new pay run', 'CrewPay', 'days'),
  ('crewpay_rows_per_day', '300'::jsonb, false, false, 'How many people, papers, stays and notes one member can add to each CrewPay list in a day.', 'integer', 1, 10000, null, false, 'CrewPay rows added a day', 'CrewPay', 'rows'),
  ('crewpay_soon_days', '30'::jsonb, false, false, 'How many days ahead CrewPay says that a paper runs out.', 'integer', 1, 365, null, false, 'Days ahead for papers running out', 'CrewPay', 'days'),
  ('crewpay_shown', '200'::jsonb, false, false, 'How many rows one CrewPay list shows.', 'integer', 20, 1000, null, false, 'Rows in a CrewPay list', 'CrewPay', 'rows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'crew-payroll', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('crewpay_note', 'crewpay_run_days', 'crewpay_rows_per_day', 'crewpay_soon_days', 'crewpay_shown')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('app_crewpay', true, false, 'CrewPay: hiring, time cards, pay runs and crew papers. Off hides the screens and keeps every saved row.'),
  ('crew_partner_pay', false, true, 'Pay runs go through a payroll partner. No partner is connected, so this stays off and a pay run only writes down what was paid.')
on conflict (key) do nothing;

-- ---------- Overtime rules by state ----------
create table horsegpt.crew_pay_rules (
  id uuid primary key default gen_random_uuid(),
  state text not null check (state = 'US' or state ~ '^[A-Z]{2}$'),
  work_kind text not null check (work_kind in ('farm', 'other')),
  starts_on date not null,
  week_after numeric(5,2) check (week_after > 0 and week_after <= 168),
  day_after numeric(4,2) check (day_after > 0 and day_after <= 24),
  double_after numeric(4,2) check (double_after > 0 and double_after <= 24),
  seventh_day boolean not null default false,
  times numeric(4,2) not null default 1.5 check (times between 1 and 5),
  double_times numeric(4,2) not null default 2 check (double_times between 1 and 5),
  note text check (char_length(note) <= 500),
  source_name text not null check (char_length(btrim(source_name)) between 1 and 160),
  source_url text not null check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  checked_on date,
  active boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (double_after is null or day_after is null or double_after >= day_after),
  unique (state, work_kind, starts_on)
);
create index crew_pay_rules_by_idx on horsegpt.crew_pay_rules (updated_by) where updated_by is not null;
comment on table horsegpt.crew_pay_rules is 'When overtime starts, by state and kind of work, from the day each rule starts. Admin data: change a row, never the code.';
alter table horsegpt.crew_pay_rules enable row level security;
alter table horsegpt.crew_pay_rules force row level security;
create policy crew_pay_rules_read on horsegpt.crew_pay_rules for select to authenticated using ((select auth.uid()) is not null and horsegpt.is_member());
revoke all on horsegpt.crew_pay_rules from public, anon, authenticated;
grant select on horsegpt.crew_pay_rules to authenticated;
grant select, insert, update, delete on horsegpt.crew_pay_rules to service_role;

insert into horsegpt.crew_pay_rules (state, work_kind, starts_on, week_after, day_after, double_after, seventh_day, note, source_name, source_url, checked_on) values
  ('US', 'farm', '2025-01-01', null, null, null, false, 'Federal law has no overtime for farm work. Boarding, lessons and shows may not count as farm work.', 'U.S. Department of Labor, Fact Sheet 12', 'https://www.dol.gov/agencies/whd/fact-sheets/12-agricultural-employment-flsa', '2026-12-27'),
  ('US', 'other', '2025-01-01', 40, null, null, false, 'Some states add a daily rule. Check your state.', 'U.S. Department of Labor, Fact Sheet 23', 'https://www.dol.gov/agencies/whd/fact-sheets/23-flsa-overtime-pay', null),
  ('CA', 'farm', '2025-01-01', 40, 8, 12, true, null, 'California Department of Industrial Relations', 'https://www.dir.ca.gov/dlse/Overtime-for-Agricultural-Workers-FAQ.html', '2026-12-27'),
  ('CA', 'other', '2025-01-01', 40, 8, 12, true, null, 'California Department of Industrial Relations', 'https://www.dir.ca.gov/dlse/faq_overtime.htm', '2026-12-27'),
  ('CO', 'farm', '2025-01-01', 48, null, null, false, 'Some highly seasonal places may use 56 hours in busy weeks. CrewPay uses 48.', 'Colorado Department of Labor and Employment', 'https://cdle.colorado.gov/sites/cdle/files/2026_comps_order_poster_english_%5Baccessible%5D.pdf', '2026-12-27'),
  ('CO', 'other', '2025-01-01', 40, 12, null, false, 'Also after 12 hours in a row, even past midnight. CrewPay counts by the day.', 'Colorado Department of Labor and Employment', 'https://cdle.colorado.gov/sites/cdle/files/2026_comps_order_poster_english_%5Baccessible%5D.pdf', '2026-12-27'),
  ('MD', 'farm', '2025-01-01', 60, null, null, false, 'Small farms and range work may be left out.', 'Maryland Department of Agriculture', 'https://mda.maryland.gov/Documents/Maryland-Wage-and-Hour-Agriculture-Exemptions.pdf', '2026-12-27'),
  ('MN', 'farm', '2025-01-01', 48, null, null, false, 'Some workers on a weekly salary are left out.', 'Minnesota Department of Labor and Industry', 'https://dli.mn.gov/node/3401', '2026-12-27'),
  ('HI', 'farm', '2025-01-01', 48, null, null, false, 'Read on the National Agricultural Law Center page, not on the state''s own page.', 'National Agricultural Law Center', 'https://nationalaglawcenter.org/state-compilations/agpay/overtime/', null),
  ('NY', 'farm', '2026-01-01', 52, null, null, false, 'Goes down 4 hours every two years until 40 in 2032.', 'New York State Department of Labor', 'https://dol.ny.gov/farm-laborers-wage-board', '2026-12-27'),
  ('NY', 'farm', '2028-01-01', 48, null, null, false, null, 'New York State Department of Labor', 'https://dol.ny.gov/farm-laborers-wage-board', '2026-12-27'),
  ('NY', 'farm', '2030-01-01', 44, null, null, false, null, 'New York State Department of Labor', 'https://dol.ny.gov/farm-laborers-wage-board', '2026-12-27'),
  ('NY', 'farm', '2032-01-01', 40, null, null, false, null, 'New York State Department of Labor', 'https://dol.ny.gov/farm-laborers-wage-board', '2026-12-27'),
  ('OR', 'farm', '2025-01-01', 48, null, null, false, 'Range livestock workers are left out.', 'Oregon Bureau of Labor and Industries', 'https://www.oregon.gov/boli/employers/pages/minimum-wage-and-overtime-in-agriculture.aspx', '2026-12-27'),
  ('OR', 'farm', '2027-01-01', 40, null, null, false, 'Range livestock workers are left out.', 'Oregon Bureau of Labor and Industries', 'https://www.oregon.gov/boli/employers/pages/minimum-wage-and-overtime-in-agriculture.aspx', '2026-12-27'),
  ('WA', 'farm', '2025-01-01', 40, null, null, false, null, 'Washington State Department of Labor and Industries', 'https://lni.wa.gov/workers-rights/agriculture-policies/agricultural-overtime-faq', '2026-12-27');

create function horsegpt.admin_crew_pay_rule(p_id uuid, p jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; r horsegpt.crew_pay_rules%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change overtime rules' using errcode = '42501'; end if;
  if p_id is not null then
    select to_jsonb(x) into v_before from horsegpt.crew_pay_rules x where x.id = p_id for update;
    if v_before is null then raise exception 'HG_NOT_FOUND: that rule is gone' using errcode = '22023'; end if;
  end if;
  -- A state without a row uses the federal one, so the federal rows stay.
  if v_before ->> 'state' = 'US' and (not (p ->> 'active')::boolean or p ->> 'state' <> 'US' or p ->> 'work_kind' <> v_before ->> 'work_kind' or (p ->> 'starts_on')::date > current_date) then
    raise exception 'HG_KEEP_FEDERAL: the federal rule stays on, because states without their own rule use it' using errcode = '22023';
  end if;
  r := jsonb_populate_record(null::horsegpt.crew_pay_rules, p);
  insert into horsegpt.crew_pay_rules as x (id, state, work_kind, starts_on, week_after, day_after, double_after, seventh_day, times, double_times, note, source_name, source_url, checked_on, active, updated_by)
  values (coalesce(p_id, gen_random_uuid()), r.state, r.work_kind, r.starts_on, r.week_after, r.day_after, r.double_after, coalesce(r.seventh_day, false), r.times, r.double_times, r.note, r.source_name, r.source_url, r.checked_on, coalesce(r.active, true), (select auth.uid()))
  on conflict (id) do update set state = excluded.state, work_kind = excluded.work_kind, starts_on = excluded.starts_on, week_after = excluded.week_after, day_after = excluded.day_after, double_after = excluded.double_after,
    seventh_day = excluded.seventh_day, times = excluded.times, double_times = excluded.double_times, note = excluded.note, source_name = excluded.source_name, source_url = excluded.source_url,
    checked_on = excluded.checked_on, active = excluded.active, updated_by = excluded.updated_by, updated_at = now()
  returning x.* into r;
  perform horsegpt.audit_write('crew_pay_rule.save', 'crew_pay_rule', r.id::text, v_before, to_jsonb(r), p_reason);
  return r.id;
end $$;

-- ---------- Papers to keep on each person ----------
create table horsegpt.crew_paper_kinds (
  id uuid primary key default gen_random_uuid(),
  paper_key text not null unique check (paper_key ~ '^[a-z0-9_]{2,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  help text check (char_length(help) <= 400),
  who text not null check (who in ('everyone', 'employee', 'contractor', 'h2a', 'under_18', 'student')),
  keep_words text check (char_length(keep_words) <= 160),
  source_url text check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  active boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index crew_paper_kinds_by_idx on horsegpt.crew_paper_kinds (updated_by) where updated_by is not null;
comment on table horsegpt.crew_paper_kinds is 'The papers an employer keeps, and for which workers. Admin data.';
alter table horsegpt.crew_paper_kinds enable row level security;
alter table horsegpt.crew_paper_kinds force row level security;
create policy crew_paper_kinds_read on horsegpt.crew_paper_kinds for select to authenticated using ((select auth.uid()) is not null and horsegpt.is_member());
revoke all on horsegpt.crew_paper_kinds from public, anon, authenticated;
grant select on horsegpt.crew_paper_kinds to authenticated;
grant select, insert, update, delete on horsegpt.crew_paper_kinds to service_role;
insert into horsegpt.crew_paper_kinds (paper_key, label, help, who, keep_words, source_url, sort_order) values
  ('w4', 'W-4, tax withholding', 'They fill it out when they start.', 'employee', null, 'https://www.irs.gov/forms-pubs/about-form-w-4', 10),
  ('i9', 'I-9, allowed to work in the U.S.', 'They fill out their part by the first day of work.', 'employee', null, 'https://www.uscis.gov/sites/default/files/document/forms/i-9.pdf', 20),
  ('new_hire', 'New hire report to the state', null, 'employee', null, 'https://www.irs.gov/businesses/small-businesses-self-employed/hiring-employees', 30),
  ('w9', 'W-9, tax number form', 'Ask for it before you pay them.', 'contractor', null, null, 40),
  ('emergency', 'Emergency contact', null, 'everyone', null, null, 50),
  ('barn_rules', 'Read the barn rules', null, 'everyone', null, null, 60),
  ('waiver', 'Liability waiver', 'Signed by the worker, or by a parent if they are under 18.', 'student', null, null, 70),
  ('parent_ok', 'A parent''s written yes', 'Farm work before 16 has federal limits on hours and on dangerous jobs. States add their own.', 'under_18', null, 'https://www.dol.gov/agencies/whd/fact-sheets/40-child-labor-farms', 80),
  ('work_permit', 'Work permit, if your state asks for one', null, 'under_18', null, null, 90),
  ('proof_age', 'Proof of age', null, 'under_18', null, null, 100),
  ('h2a_order', 'Job order, approved application and petition', 'With the papers sent in with them.', 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 200),
  ('h2a_recruit', 'Proof you looked for U.S. workers', 'The recruitment report, resumes, and the reason for each no.', 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 210),
  ('h2a_earnings', 'Hours offered, hours worked and total pay', null, 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 220),
  ('h2a_travel', 'Travel and meal money paid back', null, 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 230),
  ('h2a_comp', 'Proof of workers'' compensation insurance', null, 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 240),
  ('h2a_agent', 'Contracts with an agent or recruiter', 'Only if you used one.', 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 250),
  ('h2a_left', 'Notice sent when a worker left early', 'Only if somebody left before the end date.', 'h2a', 'Keep 3 years', 'https://www.dol.gov/agencies/whd/fact-sheets/26c-records-retention-requirements-H-2A', 260);

create function horsegpt.admin_crew_paper_kind(p_id uuid, p jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; r horsegpt.crew_paper_kinds%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change the papers list' using errcode = '42501'; end if;
  if p_id is not null then
    select to_jsonb(x) into v_before from horsegpt.crew_paper_kinds x where x.id = p_id for update;
    if v_before is null then raise exception 'HG_NOT_FOUND: that paper is gone' using errcode = '22023'; end if;
  end if;
  r := jsonb_populate_record(null::horsegpt.crew_paper_kinds, p);
  insert into horsegpt.crew_paper_kinds as x (id, paper_key, label, help, who, keep_words, source_url, sort_order, active, updated_by)
  values (coalesce(p_id, gen_random_uuid()), coalesce(v_before ->> 'paper_key', r.paper_key), r.label, r.help, r.who, r.keep_words, r.source_url, coalesce(r.sort_order, 100), coalesce(r.active, true), (select auth.uid()))
  on conflict (id) do update set label = excluded.label, help = excluded.help, who = excluded.who, keep_words = excluded.keep_words, source_url = excluded.source_url, sort_order = excluded.sort_order, active = excluded.active,
    updated_by = excluded.updated_by, updated_at = now()
  returning x.* into r;
  perform horsegpt.audit_write('crew_paper_kind.save', 'crew_paper_kind', r.id::text, v_before, to_jsonb(r), p_reason);
  return r.id;
end $$;
revoke all on function horsegpt.admin_crew_pay_rule(uuid, jsonb, text), horsegpt.admin_crew_paper_kind(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_crew_pay_rule(uuid, jsonb, text), horsegpt.admin_crew_paper_kind(uuid, jsonb, text) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('crew_pay_rules', 'id', '{id}', 'financial_ledger_entry', 'crew_pay_rule', null, 'state', null, 'belongs_to', true, true, 'One overtime rule of a state, made a node when first looked up'),
  ('crew_paper_kinds', 'id', '{id}', 'contract_legal_waiver', 'crew_paper_kind', null, 'label', null, 'belongs_to', true, true, 'One kind of paper an employer keeps, made a node when first looked up');
create trigger crew_pay_rules_node after delete on horsegpt.crew_pay_rules for each row execute function core.sync_node_trigger();
create trigger crew_paper_kinds_node after delete on horsegpt.crew_paper_kinds for each row execute function core.sync_node_trigger();
