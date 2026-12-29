-- Undo of 20261226210900_horsegpt_market_joined.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists ad_taken_down on horsegpt.listings;
drop trigger if exists ad_report_closed on horsegpt.reports;
drop trigger if exists ad_report_opened on horsegpt.reports;
drop function if exists
  horsegpt.ad_report_closed(),
  horsegpt.ad_report_opened(),
  horsegpt.ad_taken_down(),
  horsegpt.market_my_data() cascade;
