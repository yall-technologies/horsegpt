export type UnpaidWork = { crew_id: string; qty: number; amount_cents: number };
export type Clocked = { crew_id: string | null; name: string; hours: number | null; ok_hours: number | null };
type Hand = { id: string; name: string; pay_by: string };
export type ToPay = { name: string; paid_by: string; hours_ready: number; other_work_ready: number; pay_before_overtime_dollars: number; clocked_hours_waiting_for_yes: number };
const CENTS = 100;

/** What one place still owes for work, by person: work that is ready to pay, and clocked hours nobody has said yes to. People with neither are left out. */
export function toPay(crew: Hand[], work: UnpaidWork[], clocked: Clocked[]): ToPay[] {
  const waiting = new Map<string, number>();
  for (const h of clocked) if (h.crew_id && h.ok_hours === null && h.hours !== null) waiting.set(h.crew_id, (waiting.get(h.crew_id) ?? 0) + Number(h.hours));
  const people = crew.map((c) => {
    const mine = work.filter((w) => w.crew_id === c.id), qty = mine.reduce((n, w) => n + Number(w.qty), 0), hourly = c.pay_by === "hour", late = waiting.get(c.id) ?? 0;
    return { name: c.name, paid_by: c.pay_by, hours_ready: hourly ? qty : 0, other_work_ready: hourly ? 0 : qty, pay_before_overtime_dollars: mine.reduce((n, w) => n + Number(w.amount_cents), 0) / CENTS, clocked_hours_waiting_for_yes: late };
  });
  return people.filter((p) => p.hours_ready || p.other_work_ready || p.clocked_hours_waiting_for_yes);
}
