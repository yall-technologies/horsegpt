-- Undo 20261224132000: takes the exact rounding away and puts the marketplace count back exactly as it was. Shares already written stay.
drop trigger if exists learn_affiliate_earnings_exact on horsegpt.learn_affiliate_earnings;
drop function if exists horsegpt.learn_share_exact();

CREATE OR REPLACE FUNCTION horsegpt.lane4_accrue_tiers(p_tx uuid, p_spender uuid, p_cents integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cursor uuid := p_spender;
declare v_tier integer := 1;
declare v_inviter uuid;
declare v_pool integer;
declare v_bps integer;
declare v_share integer;
declare v_rows integer := 0;
begin
  v_pool := horsegpt.setting_int('learn_affiliate_pool_bps', 10000);
  while v_tier <= 4 loop
    select d.inviter_identity_id into v_inviter
      from horsegpt.affiliate_downline d where d.member_identity_id = v_cursor;
    exit when v_inviter is null;
    v_bps := horsegpt.lane4_tier_bps(v_tier);
    v_share := (p_cents * v_pool * v_bps) / 100000000;
    insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status)
    values (p_tx, v_inviter, v_tier, v_bps, v_share, horsegpt.lane4_hold_until(), 'held');
    insert into horsegpt.affiliate_gate2 (owner_id, hold_until, stage)
    values (v_inviter, horsegpt.lane4_hold_until(), 'held')
    on conflict (owner_id) do update set stage = case
      when horsegpt.affiliate_gate2.stage = 'released' then 'released' else 'held' end;
    v_cursor := v_inviter;
    v_tier := v_tier + 1;
    v_rows := v_rows + 1;
  end loop;
  return v_rows;
end $function$;

drop function if exists horsegpt.affiliate_tier_cents(integer, integer, integer);
