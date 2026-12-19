-- Plan AI limits and storage as data (Phase 2, Dec 19). NOT APPLIED: waits for Kinnon's go by name, shown with its undo first.
-- Kinnon (Dec 19): limits he changes himself on the admin panel, not by recoding. Until now the Plans page kept
-- each plan's photo/PDF questions, Deep answers, paper reads, research reports, model choice, line priority and
-- storage GB in code (plan-catalog.ts AI_LIMITS and STORAGE_GB), plus a backup copy of the whole plans table.
-- This moves them into horsegpt.plans beside daily_cap, seeded with the same numbers, and adds
-- admin_set_plan_limits() so the Owner can change them (checked, audited). The $500 cap is untouched.
-- Undo: supabase/undo/UNDO_20261219080100_horsegpt_plan_ai_limits_as_data.sql
begin;

alter table horsegpt.plans
  add column photo_pdf_per_day int not null default 0 check (photo_pdf_per_day >= 0),
  add column deep_per_day int check (deep_per_day is null or deep_per_day >= 0),          -- null = every question may use Deep
  add column paper_reads_per_day int not null default 0 check (paper_reads_per_day >= 0),
  add column research_per_month int not null default 0 check (research_per_month >= 0),
  add column model_choice boolean not null default false,
  add column priority text not null default 'none' check (priority in ('none', 'busy', 'first')),
  add column storage_gb int not null default 5 check (storage_gb between 0 and 1000000);   -- per seat on Business

comment on column horsegpt.plans.deep_per_day is 'HorseGPT Deep answers a day; NULL = every question may use Deep.';
comment on column horsegpt.plans.storage_gb is 'Photo and video storage in GB (per seat when per_seat).';

-- Same numbers the code held (Kinnon Dec 16; PICK rows from the "AI limits per plan (Dec 16)" sheet tab).
update horsegpt.plans p set photo_pdf_per_day = v.photo, deep_per_day = v.deep, paper_reads_per_day = v.papers,
  research_per_month = v.research, model_choice = v.choice, priority = v.prio, storage_gb = v.gb
from (values
  ('free',     1,   0,    10,  0,   false, 'none',  5),
  ('starter',  5,   10,   25,  2,   false, 'none',  25),
  ('plus',     25,  null, 100, 10,  true,  'none',  100),
  ('pro',      100, null, 300, 50,  true,  'busy',  500),
  ('max',      200, null, 600, 150, true,  'first', 1000),
  ('business', 25,  null, 100, 10,  true,  'none',  100)
) as v(slug, photo, deep, papers, research, choice, prio, gb)
where p.slug = v.slug;

-- The Owner changes these from the admin Plans tab (questions a day included). Only these keys; the table's own checks guard the values.
create or replace function horsegpt.admin_set_plan_limits(p_slug text, p_patch jsonb, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_before horsegpt.plans%rowtype; v_after horsegpt.plans%rowtype; k text;
begin
  if not horsegpt.is_owner() then raise exception 'Only the Owner can change plans' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 3 then raise exception 'HG_REASON: say why' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(coalesce(p_patch, '{}'::jsonb)) loop
    if k not in ('daily_cap', 'photo_pdf_per_day', 'deep_per_day', 'paper_reads_per_day', 'research_per_month',
                 'model_choice', 'priority', 'storage_gb') then
      raise exception 'HG_BAD_FIELD: % cannot be changed here', k using errcode = '22023';
    end if;
  end loop;
  select * into v_before from horsegpt.plans where slug = p_slug for update;
  if not found then raise exception 'HG_NOT_FOUND: no such plan' using errcode = '22023'; end if;
  v_after := jsonb_populate_record(v_before, p_patch);
  update horsegpt.plans set
    daily_cap = v_after.daily_cap, photo_pdf_per_day = v_after.photo_pdf_per_day, deep_per_day = v_after.deep_per_day,
    paper_reads_per_day = v_after.paper_reads_per_day, research_per_month = v_after.research_per_month,
    model_choice = v_after.model_choice, priority = v_after.priority, storage_gb = v_after.storage_gb,
    updated_by = (select auth.uid())
  where slug = p_slug
  returning * into v_after;
  perform horsegpt.audit_write('plan.limits', 'plan', p_slug,
    to_jsonb(v_before) - 'updated_at' - 'updated_by', to_jsonb(v_after) - 'updated_at' - 'updated_by', p_reason);
end $$;
revoke all on function horsegpt.admin_set_plan_limits(text, jsonb, text) from public, anon;
grant execute on function horsegpt.admin_set_plan_limits(text, jsonb, text) to authenticated;

commit;
