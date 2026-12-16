-- PRD review gaps (Dec 16):
-- 1. Recurring bills, monthly budgets and first-aid kit ticks were saved only in the browser. They now live on the
--    member's own member_settings row (existing RLS policy member_settings_own: a member sees and changes only theirs).
-- 2. Two arena designers saved to different tables (arena_layouts for /arena, arena_designs for /tools/arena).
--    /arena is the one designer now; any arena_designs rows are copied into arena_layouts with the same id, and
--    arena_designs is kept, archived (not dropped), and no longer used by the app.
alter table horsegpt.member_settings
  add column if not exists recurring_bills jsonb not null default '[]'::jsonb,
  add column if not exists budgets jsonb not null default '{}'::jsonb,
  add column if not exists first_aid_kit jsonb not null default '[]'::jsonb;

alter table horsegpt.member_settings
  drop constraint if exists member_settings_recurring_bills_shape,
  add constraint member_settings_recurring_bills_shape check (jsonb_typeof(recurring_bills) = 'array' and jsonb_array_length(recurring_bills) <= 100 and pg_column_size(recurring_bills) <= 60000),
  drop constraint if exists member_settings_budgets_shape,
  add constraint member_settings_budgets_shape check (jsonb_typeof(budgets) = 'object' and pg_column_size(budgets) <= 8000),
  drop constraint if exists member_settings_first_aid_kit_shape,
  add constraint member_settings_first_aid_kit_shape check (jsonb_typeof(first_aid_kit) = 'array' and jsonb_array_length(first_aid_kit) <= 200);

-- Copy old /tools/arena designs into the one designer. x/y were 0-1 of the arena; arena_layouts keeps metres.
-- letter/marker -> labelled cone, line -> start line. Kinds map to 'custom'.
insert into horsegpt.arena_layouts (id, user_id, name, kind, unit, width, length, stride, elements, created_at, updated_at)
select d.id, d.user_id, left(btrim(d.title), 80), 'custom', 'm',
       greatest(10, d.width_m), greatest(10, d.length_m), 3.7,
       coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                  'id', substr(md5(d.id::text || i.ord::text), 1, 12),
                  'type', case i.it->>'t' when 'letter' then 'cone' when 'marker' then 'cone' when 'line' then 'start' else i.it->>'t' end,
                  'x', round(((i.it->>'x')::numeric * greatest(10, d.width_m)), 2),
                  'y', round(((i.it->>'y')::numeric * greatest(10, d.length_m)), 2),
                  'rot', coalesce((i.it->>'r')::numeric, 0),
                  'label', nullif(left(coalesce(i.it->>'label', ''), 12), ''))) order by i.ord)
                 from jsonb_array_elements(d.items) with ordinality as i(it, ord)
                 where i.it->>'t' in ('barrel','jump','cone','pole','letter','marker','line')), '[]'::jsonb),
       d.created_at, d.updated_at
from horsegpt.arena_designs d
on conflict (id) do nothing;

comment on table horsegpt.arena_designs is 'ARCHIVED 2026-12-16: merged into horsegpt.arena_layouts (the one arena designer at /arena). Kept, not dropped; the app no longer reads or writes it.';
