-- Takes away the nightly horse compare and the pairs it left on the list. Pairs someone decided stay.
select cron.unschedule('horsegpt-horse-registries');
delete from horsegpt_read.ent_maybe_same m using horsegpt_read.ent_horse_pair o
  where m.kind = 'horse' and m.status = 'open' and (m.slug_a, m.slug_b) = (o.slug_a, o.slug_b);
drop function if exists horsegpt_read.horse_registries();
drop function if exists horsegpt_read.horse_compare(text, text, text, int, boolean, text, text, text, text, text, int, boolean, text, text);
drop function if exists horsegpt_read.registry_of(text, text);
drop function if exists horsegpt_read.registry_no(text);
drop table if exists horsegpt_read.ent_registry, horsegpt_read.ent_horse_pair;
delete from pipeline.settings where key in ('horse_same_name', 'horse_same_parent', 'horse_long_name', 'horse_crowd');
