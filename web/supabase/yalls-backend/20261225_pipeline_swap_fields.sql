-- Teaches the stop on swapped columns (pipeline.stop_swapped) the name columns of four more sites. Their tables say
-- competitor, rider, horse, jockey or contestant_name where the general rules look for rider_name and horse_name,
-- so a swapped load went in and was called good. Each new rule copies the general rider or horse rule's pattern.
-- Adds seven rows to pipeline.quality_rules and changes no saved row. Undo: UNDO_20261225_pipeline_swap_fields.sql
begin;
insert into pipeline.quality_rules (source_slug, field, min_fill_pct, swap_pattern, swap_kind, note)
select v.source_slug, v.field, v.min_fill_pct, g.swap_pattern, v.kind, 'swap fields: this site''s own name column'
from (values ('apra_australian_pro_rodeo', 'competitor', 98, 'rider'),
             ('ewu_european_western', 'rider', 98, 'rider'),
             ('ewu_european_western', 'horse', 95, 'horse'),
             ('france_galop', 'jockey', 90, 'rider'),
             ('france_galop', 'horse', 95, 'horse'),
             ('prca_prorodeo', 'contestant_name', 98, 'rider'),
             ('prca_prorodeo', 'stock_name', 0, 'horse')) v (source_slug, field, min_fill_pct, kind)
join pipeline.quality_rules g on g.source_slug is null and g.field = v.kind || '_name'
on conflict (source_slug, field) do nothing;
do $$ begin
  if (select count(*) from pipeline.quality_rules where note = 'swap fields: this site''s own name column') <> 7 then
    raise exception 'expected 7 new rules'; end if;
end $$;
commit;
