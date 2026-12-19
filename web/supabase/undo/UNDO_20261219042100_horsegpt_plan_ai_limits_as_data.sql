-- Undo of 20261219042100_horsegpt_plan_ai_limits_as_data.sql. The numbers return to code (plan-catalog.ts at its
-- earlier commit); the code from this change must be rolled back with it.
begin;
drop function if exists horsegpt.admin_set_plan_limits(text, jsonb, text);
alter table horsegpt.plans
  drop column if exists photo_pdf_per_day, drop column if exists deep_per_day, drop column if exists paper_reads_per_day,
  drop column if exists research_per_month, drop column if exists model_choice, drop column if exists priority,
  drop column if exists storage_gb;
commit;
