-- HorseGPT referral ledger. PROPOSAL ONLY.
-- This file is tested against a throwaway local Postgres (db/test). It has NOT been applied to any
-- live database. The live database is managed by the supabase-backend repo; this goes there as a
-- reviewed pull request only after Kinnon says yes.
--
-- Rules the database itself enforces, so no app bug or script can break them:
--   1. A person's referrer is set once and never changes. No self-referral. No loops.
--   2. Ledger lines and rule versions are never edited or deleted. Fixes are new lines.
--   3. Signed-in people can only read their own lines and their own referrals. Nobody but the
--      server (service_role) can write.
--   4. Money is whole cents (bigint). USDC conversion happens at payout time (1 cent = 10,000 units).

create schema if not exists app;

create or replace function app.forbid_change() returns trigger language plpgsql as $$
begin
  raise exception '% on %.% is not allowed: this table is append-only', tg_op, tg_table_schema, tg_table_name
    using errcode = 'insufficient_privilege';
end;
$$;

create table app.referral_rules (
  id text primary key,
  effective_from timestamptz not null,
  pool_numerator int not null check (pool_numerator >= 0),
  pool_denominator int not null check (pool_denominator > 0 and pool_numerator <= pool_denominator),
  level_bps int[] not null check (array_length(level_bps, 1) between 1 and 10),
  maturation_days int not null check (maturation_days >= 0),
  cash_levels int not null check (cash_levels >= 0 and cash_levels <= array_length(level_bps, 1)),
  min_payout_cents bigint not null check (min_payout_cents >= 0),
  -- Name of the person who approved this version (Kinnon plus counsel). Null means draft.
  approved_by text,
  created_at timestamptz not null default now()
);

create or replace function app.check_rule_levels() returns trigger language plpgsql as $$
begin
  if (select coalesce(sum(b), 0) from unnest(new.level_bps) b) > 10000 then
    raise exception 'level shares add up to more than 100%% of the pool';
  end if;
  if exists (select 1 from unnest(new.level_bps) b where b < 0) then
    raise exception 'level shares cannot be negative';
  end if;
  return new;
end;
$$;

create trigger referral_rules_levels before insert on app.referral_rules
  for each row execute function app.check_rule_levels();
create trigger referral_rules_append_only before update or delete on app.referral_rules
  for each row execute function app.forbid_change();

create table app.referral_attributions (
  user_id uuid primary key references auth.users (id),
  referrer_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  check (user_id <> referrer_id)
);

create index referral_attributions_referrer on app.referral_attributions (referrer_id);

create or replace function app.check_no_loop() returns trigger language plpgsql as $$
begin
  if exists (
    with recursive up(id, depth) as (
      select new.referrer_id, 1
      union all
      select a.referrer_id, up.depth + 1
      from app.referral_attributions a join up on a.user_id = up.id
      where up.depth < 1000
    )
    select 1 from up where id = new.user_id
  ) then
    raise exception 'that referral would make a loop';
  end if;
  return new;
end;
$$;

create trigger referral_attributions_no_loop before insert on app.referral_attributions
  for each row execute function app.check_no_loop();
create trigger referral_attributions_append_only before update or delete on app.referral_attributions
  for each row execute function app.forbid_change();

create table app.referral_ledger_lines (
  id text primary key,
  kind text not null check (kind in ('commission', 'reversal', 'payout', 'adjustment')),
  earner_id uuid references auth.users (id),
  amount_cents bigint not null,
  sale_id text,
  level int check (level is null or level >= 1),
  rules_version text references app.referral_rules (id),
  matures_at timestamptz,
  held boolean not null default false,
  payout_batch_id text,
  note text,
  created_at timestamptz not null default now(),
  check (kind <> 'commission' or (amount_cents > 0 and sale_id is not null and level is not null and rules_version is not null and earner_id is not null)),
  check (kind <> 'reversal' or amount_cents < 0),
  check (kind <> 'payout' or (amount_cents < 0 and payout_batch_id is not null))
);

create index referral_ledger_lines_earner on app.referral_ledger_lines (earner_id, created_at);
create index referral_ledger_lines_sale on app.referral_ledger_lines (sale_id);

create trigger referral_ledger_lines_append_only before update or delete on app.referral_ledger_lines
  for each row execute function app.forbid_change();

-- Truncate skips row triggers, so block it separately.
create trigger referral_ledger_lines_no_truncate before truncate on app.referral_ledger_lines
  for each statement execute function app.forbid_change();
create trigger referral_attributions_no_truncate before truncate on app.referral_attributions
  for each statement execute function app.forbid_change();

alter table app.referral_rules enable row level security;
alter table app.referral_attributions enable row level security;
alter table app.referral_ledger_lines enable row level security;

grant usage on schema app to authenticated, service_role;
revoke all on app.referral_rules, app.referral_attributions, app.referral_ledger_lines from anon, authenticated;
grant select on app.referral_rules, app.referral_attributions, app.referral_ledger_lines to authenticated;
grant select, insert on app.referral_rules, app.referral_attributions, app.referral_ledger_lines to service_role;

create policy "anyone signed in can read approved rules" on app.referral_rules
  for select to authenticated using (approved_by is not null);
create policy "people see who they referred and who referred them" on app.referral_attributions
  for select to authenticated using (user_id = auth.uid() or referrer_id = auth.uid());
create policy "people see only their own ledger lines" on app.referral_ledger_lines
  for select to authenticated using (earner_id = auth.uid());
