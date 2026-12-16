-- Fix 3: side classes run at the same rodeo don't count toward WPRA world standings
-- (proof: Grimes +5,947.73 = Salina Calgary Qualifier + Open 4D; Alley +1,577.23 same; Graham/Cross +809.20 = Calgary Qualifier;
--  Aldridge +480 = Waco Divisional Circuit Sidepot). Kept as DATA in the rules table, like the rest of the season rules.
-- Undo: alter table horsegpt_read.season_rules drop column exclude_class_regex; then rerun step 4 (old version).
alter table horsegpt_read.season_rules add column if not exists exclude_class_regex text;
comment on column horsegpt_read.season_rules.exclude_class_regex is 'Case-insensitive regex on class_name: classes at a sanctioned rodeo whose money does not count toward world standings.';
update horsegpt_read.season_rules set exclude_class_regex = 'calgary qualifier|open 4d|sidepot' where assoc = 'wpra';
select assoc, nfr_counts_to, exclude_class_regex from horsegpt_read.season_rules;
select class_name, count(*), sum(payoff) from barrel_db.wpra_placings p
 where payoff>0 and class_name ~* (select exclude_class_regex from horsegpt_read.season_rules where assoc='wpra') group by 1 order by 3 desc limit 20;
