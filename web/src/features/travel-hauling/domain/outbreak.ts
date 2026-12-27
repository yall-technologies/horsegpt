import { judgePaper, type PaperJudge } from "./papers.ts";

// Outbreak orders: rules that depend on the state a horse comes FROM. Staff edit them on the state rules page. No server imports.
export type OutbreakOrder = {
  id: string; state: string; disease: string; fromStates: string[]; nextDoor: boolean; certificateDays: number | null; words: string; zoneWords: string | null;
  sourceName: string; sourceUrl: string; checkedOn: string; endsOn: string | null; active: boolean;
};
export type TripOutbreak = {
  /** The orders this trip has to meet, going and coming home. */
  orders: OutbreakOrder[];
  /** States on the trip where the disease has been found. */
  found: string[];
  diseases: string[];
  /** States on the trip with no order read here. That is "call first", never "no rule". */
  unread: string[];
};
export type Need = { days: number; states: string[]; allKnown: boolean } | null;

/** Every state on the trip counts as somewhere the horse has been: a round trip crosses each line both ways. */
export function tripOutbreak(all: OutbreakOrder[], tripStates: string[], leaveOn: string): TripOutbreak {
  const on = new Set(tripStates), active = all.filter((o) => o.active), main = active.filter((o) => !o.nextDoor);
  const orders = active.filter((o) => on.has(o.state) && o.fromStates.some((s) => on.has(s)) && (!o.endsOn || o.endsOn >= leaveOn));
  const found = [...on].filter((s) => main.some((o) => o.fromStates.includes(s)));
  return {
    orders, found, diseases: [...new Set((found.length ? main : orders).filter((o) => o.fromStates.some((s) => on.has(s))).map((o) => o.disease))],
    unread: found.length ? [...on].filter((s) => !orders.some((o) => o.state === s)) : [],
  };
}

export const outbreakApplies = (t: TripOutbreak) => t.orders.length > 0 || t.unread.length > 0;

/** The certificate's days once the orders are counted: an order can only make it stricter. */
export function withOrders(need: Need, orders: OutbreakOrder[]): Need {
  const days = Math.min(...orders.map((o) => o.certificateDays ?? Infinity));
  if (!need || days > need.days) return need;
  const states = [...new Set(orders.filter((o) => o.certificateDays === days).map((o) => o.state))];
  return days < need.days ? { days, states, allKnown: true } : { ...need, states: [...new Set([...need.states, ...states])] };
}

/** A paper that would pass is only "call first" while an outbreak order applies or couldn't be checked. */
export function judgeInOutbreak(dated: string | null | undefined, leaveOn: string, backOn: string | null, days: number, outbreak: boolean): PaperJudge | "call_first" {
  const judge = judgePaper(dated, leaveOn, backOn, days);
  return judge === "ok" && outbreak ? "call_first" : judge;
}
