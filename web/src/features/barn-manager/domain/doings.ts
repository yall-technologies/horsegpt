import type { Values } from "./spec";

// One-tap changes: which database function each button runs, what it may be handed and what it says after.
export type Doing = { fn: string; takes: readonly string[]; done: string; fixed?: Values };
export const DOINGS = {
  choreStart: { fn: "chore_report", takes: ["event", "occurs_at"], fixed: { p_state: "doing" }, done: "Started. The team can see you're on it." },
  choreDone: { fn: "chore_report", takes: ["event", "occurs_at"], fixed: { p_state: "done" }, done: "Done. Nice work." },
  choreReopen: { fn: "chore_reopen", takes: ["event", "occurs_at"], done: "Put back on the list." },
  orderReceive: { fn: "stock_order_receive", takes: ["order"], done: "In stock. Your counts went up." },
  swapTake: { fn: "shift_swap_answer", takes: ["swap"], fixed: { p_do: "take" }, done: "Thank you. A manager still has to say yes." },
  swapDrop: { fn: "shift_swap_answer", takes: ["swap"], fixed: { p_do: "take_back" }, done: "You're keeping the shift." },
  swapYes: { fn: "shift_swap_answer", takes: ["swap"], fixed: { p_do: "approve" }, done: "Swapped. Both people were told." },
  swapNo: { fn: "shift_swap_answer", takes: ["swap"], fixed: { p_do: "refuse" }, done: "Not swapped. Both people were told." },
  requestDrop: { fn: "boarder_answer", takes: ["request"], fixed: { p_do: "take_back" }, done: "Taken back." },
  linkAsk: { fn: "barn_link_ask", takes: ["barn", "child"], done: "Asked. The other owner has to say yes." },
  linkYes: { fn: "barn_link_answer", takes: ["link"], fixed: { p_yes: true }, done: "Linked. Each team can see the other's areas." },
  linkNo: { fn: "barn_link_answer", takes: ["link"], fixed: { p_yes: false }, done: "Not linked." },
} as const satisfies Record<string, Doing>;
export type DoingKey = keyof typeof DOINGS;
export const doingOf = (key: string): Doing | null => (Object.hasOwn(DOINGS, key) ? DOINGS[key as DoingKey] : null);

/** Rows a person may take away from a list without a form. */
export const DROPS = {
  booking: { table: "area_bookings", done: "Booking cancelled." },
  link: { table: "barn_links", done: "No longer linked." },
  screen: { table: "barn_screens", done: "That TV stopped showing the board." },
  pinned: { table: "pinned_farms", done: "Taken off your pinned ranches." },
} as const;
export type DropKey = keyof typeof DROPS;
