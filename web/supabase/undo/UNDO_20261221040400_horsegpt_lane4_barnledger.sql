drop function if exists horsegpt.lane4_tax_package(uuid, integer);
drop function if exists horsegpt.lane4_barn_pnl(uuid, date, date);
drop function if exists horsegpt.lane4_coowner_splits(uuid, date);
drop table if exists horsegpt.barnledger_receipts;
drop table if exists horsegpt.barnledger_mileage;
drop table if exists horsegpt.barnledger_invoices;
drop table if exists horsegpt.barnledger_entries;
drop table if exists horsegpt.barnledger_categories;
