-- One CrewPay lookup for the AI (unpaid crew hours) as one row under Admin > AI tools. It starts off, so what the AI is sent stays the same
-- until an answer test with a real AI has passed and an admin turns the row on. Adds one row only.
-- Undo: supabase/undo/UNDO_20261227030500_horsegpt_crewpay_ai_lookup.sql
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, words, pages, description) values
  ('crew_hours_to_pay', 'crew-payroll', 'read', false, false, '{hours_to_pay}', '{crew,payroll,payday,wage,worker,overtime,hours,hand,cuadrilla,nomina,sueldo,salario,trabajador,horas}', '{/crew,/money/crew}', 'Adds up unpaid crew hours and clocked hours waiting for a yes, by place and person')
on conflict (tool_key) do nothing;
