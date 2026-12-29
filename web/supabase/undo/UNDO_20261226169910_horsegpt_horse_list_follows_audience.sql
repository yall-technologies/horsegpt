-- Undo of 20261226169910_horsegpt_horse_list_follows_audience.sql: the trigger as it was. Lines already brought up to date stay as they are, since they say what the owner chose.
create or replace trigger animals_register after insert or delete or update of name, owner_id, claim_status, visibility, hidden_at, species, lives_at_profile_id
  on horsegpt.animals for each row execute function core.register_home_trigger('id');
