-- 20261217114000 horsegpt_learn_refund_hold
-- Fix found in the TEST refund proof (2026-12-16 06:58Z): a refund or chargeback row was dated "ready today", so a refunded
-- sale still inside its 14-day hold showed as "Ready to pay out -$12.00" next to "+$19.20 waiting". A refund now takes the
-- money back inside the same window as the sale it reverses (its available_on = the later of today and the sale's date),
-- for the creator row and (through the existing trigger) the affiliate rows. Rows already written are corrected below.
-- Undo: web/supabase/undo/UNDO_20261217114000_horsegpt_learn_refund_hold.sql (drops the trigger; dates already fixed stay).
create or replace function horsegpt.learn_refund_hold()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_sale date;
begin
  if new.entry_kind <> 'sale' then
    select max(ce.available_on) into v_sale from horsegpt.creator_earnings ce
    where ce.entry_kind = 'sale' and coalesce(ce.purchase_id, ce.membership_id) = coalesce(new.purchase_id, new.membership_id);
    new.available_on := greatest(new.available_on, coalesce(v_sale, new.available_on));
  end if;
  return new;
end $$;
revoke all on function horsegpt.learn_refund_hold() from public, anon, authenticated;

create trigger creator_earnings_refund_hold before insert on horsegpt.creator_earnings
  for each row execute function horsegpt.learn_refund_hold();

-- Correct unpaid refund rows written before this fix
update horsegpt.creator_earnings r set available_on = s.d
from (select coalesce(purchase_id, membership_id) k, max(available_on) d from horsegpt.creator_earnings
      where entry_kind = 'sale' group by 1) s
where r.entry_kind <> 'sale' and r.payout_id is null and coalesce(r.purchase_id, r.membership_id) = s.k and s.d > r.available_on;
update horsegpt.learn_affiliate_earnings x set available_on = r.available_on
from horsegpt.creator_earnings r
where x.earning_id = r.id and x.entry_kind <> 'sale' and x.payout_id is null and r.available_on > x.available_on;
