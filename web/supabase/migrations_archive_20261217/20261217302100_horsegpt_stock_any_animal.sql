-- Stock: allow any kind of animal (dogs, cats, chickens, pigs...) with a free-text type for "Other".
-- Loosens the kind and sex checks and adds kind_other. No data is changed.
alter table horsegpt.stock_animals drop constraint if exists stock_animals_kind_check;
alter table horsegpt.stock_animals add constraint stock_animals_kind_check
  check (kind in ('cattle', 'goat', 'sheep', 'pig', 'chicken', 'duck', 'turkey', 'llama', 'alpaca', 'rabbit', 'dog', 'cat', 'other'));
alter table horsegpt.stock_animals add column if not exists kind_other text
  check (kind_other is null or char_length(btrim(kind_other)) between 1 and 60);
alter table horsegpt.stock_animals drop constraint if exists stock_animals_sex_check;
alter table horsegpt.stock_animals add constraint stock_animals_sex_check
  check (sex is null or sex in ('steer', 'heifer', 'cow', 'bull', 'wether', 'doe', 'buck', 'ewe', 'ram', 'male', 'female', 'other'));
