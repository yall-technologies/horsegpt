-- Only safe while no row uses the new kinds or sexes.
alter table horsegpt.stock_animals drop column if exists kind_other;
alter table horsegpt.stock_animals drop constraint if exists stock_animals_kind_check;
alter table horsegpt.stock_animals add constraint stock_animals_kind_check check (kind in ('cattle', 'goat', 'sheep', 'other'));
alter table horsegpt.stock_animals drop constraint if exists stock_animals_sex_check;
alter table horsegpt.stock_animals add constraint stock_animals_sex_check
  check (sex is null or sex in ('steer', 'heifer', 'cow', 'bull', 'wether', 'doe', 'buck', 'ewe', 'ram', 'other'));
