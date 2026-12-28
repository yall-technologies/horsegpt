-- Undo of 20261226230900_horsegpt_cattle_joined.sql: run it after the undo of 20261226239000, which puts the shared functions back. No saved row changes.

drop function if exists horsegpt.stock_my_data();
