-- Undo for 20261226150000_horsegpt_refund_desk.sql. The older code can't tell a refunded gift, so those count again.
drop function horsegpt.svc_refund_answer(uuid, text, text);
drop function horsegpt.svc_gift_refunded(text);
drop function horsegpt.admin_refund_again(uuid, text);
drop function horsegpt.admin_start_refund(text, uuid, integer, text);
drop function horsegpt.admin_member_payments(uuid);
drop function horsegpt.member_payments(uuid);
CREATE OR REPLACE FUNCTION horsegpt.fundraiser_progress(p_ids uuid[])
 RETURNS TABLE(fundraiser_id uuid, raised_cents bigint, donors integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select f.id, coalesce(sum(d.amount_cents) filter (where d.status = 'paid'), 0)::bigint,
         (count(distinct d.donor_id) filter (where d.status = 'paid'))::int
  from horsegpt.fundraisers f
  left join horsegpt.fundraiser_donations d on d.fundraiser_id = f.id
  where f.id = any (p_ids) and horsegpt.is_member()
  group by f.id;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.fundraiser_donors(p_fundraiser uuid)
 RETURNS TABLE(id uuid, name text, amount_cents integer, message text, paid_at timestamp with time zone, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, case when d.show_name then horsegpt.community_name(d.donor_id) else null end,
         d.amount_cents, d.message, d.paid_at, d.donor_id = (select auth.uid())
  from horsegpt.fundraiser_donations d
  join horsegpt.fundraisers f on f.id = d.fundraiser_id
  where d.fundraiser_id = p_fundraiser and d.status = 'paid' and horsegpt.is_member()
    and (horsegpt.is_team_admin(f.profile_id) or not horsegpt.blocked_either(f.created_by))
  order by d.paid_at desc nulls last
  limit 500;
$function$;

alter table horsegpt.fundraiser_donations drop column refunded_at;
drop index horsegpt.refunds_paid_idx;
alter table horsegpt.refunds drop column paid_kind, drop column paid_id;
delete from horsegpt.feature_flags where key = 'refund_desk';
delete from horsegpt.setting_definitions where key in ('member_payments_rows', 'gift_wall_rows');
delete from horsegpt.system_settings where key in ('member_payments_rows', 'gift_wall_rows');
