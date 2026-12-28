-- Undo of 20261227060900_horsegpt_business_joined.sql. Run it after the undo of 20261227090000, which stops calling this function, and before the other business files are undone.

drop function if exists horsegpt.business_my_data();
