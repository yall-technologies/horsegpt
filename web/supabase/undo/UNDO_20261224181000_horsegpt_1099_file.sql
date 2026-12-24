-- Undo of 20261224181000_horsegpt_1099_file.sql. Undo this branch's code first: the plans page calls these functions. No saved row is touched.
drop function if exists horsegpt.admin_1099_file(integer);
drop function if exists horsegpt.admin_1099_summary(integer);
drop function if exists horsegpt.tax_1099_lines(integer);
