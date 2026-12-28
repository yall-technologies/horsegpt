-- Undo of 20261226204500_horsegpt_race_download.sql: takes the list for "Download my data" away. Run after the undo of 20261226209000. No saved row changes.
drop function if exists horsegpt.racing_my_data();
