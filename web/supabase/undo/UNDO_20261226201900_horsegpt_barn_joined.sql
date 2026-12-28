-- Undo of 20261226201900_horsegpt_barn_joined.sql: takes the list for "Download my data" away. Run after the undo of 20261226209000. No saved row changes.
drop function if exists horsegpt.barn_my_data();
