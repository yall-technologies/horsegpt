-- Undoes 20261224103000. Ads stop offering the microchip check. No record is changed.
drop function if exists horsegpt.listing_chip_check(uuid, text);
drop function if exists horsegpt.listing_has_chip(uuid);
