-- Rests the saved barrel winners that mix two divisions or go-rounds in one place ("open, place 1" holding a 1D and a 2D winner).
-- Runs in one place with different times can't be a tie. Real ties (the same time) and lines without every time stay as they are.
-- Rested, not deleted: the row, its value and its history stay, and the results themselves are untouched. The AI reads those and saves the winners again by division.
-- Go live only after claude/fix-winner-divisions, or the AI would save the same mix again.
-- Undo: supabase/undo/UNDO_20261224219400_horsegpt_mixed_winner_facts.sql
select set_config('horsegpt.fact_reason', '20261224219400 mixed divisions or go-rounds in one place', true);
with mixed as (
  select k.id
    from horsegpt.known_facts k
    cross join lateral (
      select count(*) as timed, count(distinct t.m[1]::numeric) as times
        from regexp_matches(k.value, '\(([0-9]+(?:\.[0-9]+)?) sec[,)]', 'g') as t(m)) x
   where k.subject_kind = 'event' and k.created_via = 'producer' and k.status = 'official'
     and k.app_path like '/results/event/barrel/%' and k.value like '%; %'
     and x.timed > 1 and x.times > 1)
update horsegpt.known_facts k set status = 'retired' from mixed where k.id = mixed.id;
select set_config('horsegpt.fact_reason', '', true);
