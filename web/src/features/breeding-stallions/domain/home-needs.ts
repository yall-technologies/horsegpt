// What on the breeding home needs an answer from me, in words with the screen that answers it.
import { daysBetween } from "../../../../lib/care-dates.ts";
import { movesFor, type OrderSide, type OrderStep } from "./order-words.ts";

export type Need = { key: string; words: string; href: string };
export type OrderFacts = { side: OrderSide; state: OrderStep; container_back_on: string | null; container_due_on: string | null };
type Facts = { waiting: number; orders: OrderFacts[]; toSign: { breeding_id: string; mare_name: string | null }[]; deadlines: { stallion_id: string; stallion: string; due_on: string }[]; soonDays: number; today: string };

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Moves someone is waiting on. Cancelling, or a container that isn't late, can be done any time and isn't a to-do. */
const needsMe = (o: OrderFacts, today: string) => {
  const moves = movesFor(o.side, o.state, Boolean(o.container_back_on));
  const late = Boolean(o.container_due_on && o.container_due_on < today);
  return moves.some((m) => m === "accepted" || (m === "shipped") || (m === "arrived" && o.side === "mare") || (m === "container_back" && late));
};

export function homeNeeds(f: Facts): Need[] {
  const orders = f.orders.filter((o) => needsMe(o, f.today)).length;
  const soon = Map.groupBy(f.deadlines.filter((d) => daysBetween(f.today, d.due_on) <= f.soonDays), (d) => d.stallion_id);
  return [
    ...(f.waiting ? [{ key: "bookings", words: `${many(f.waiting, "breeding request")} waiting for your answer`, href: "/breeding/bookings" }] : []),
    ...f.toSign.map((c) => ({ key: `sign-${c.breeding_id}`, words: `Contract to sign for ${c.mare_name ?? "your mare"}`, href: `/breeding/${c.breeding_id}/contract` })),
    ...(orders ? [{ key: "orders", words: `${many(orders, "semen order")} need${orders === 1 ? "s" : ""} you`, href: "/breeding/orders" }] : []),
    ...[...soon].map(([id, all]) => ({ key: `due-${id}`, words: `${many(all.length, "incentive deadline")} in the next ${f.soonDays} days for ${all[0]?.stallion ?? "your stallion"}'s foals`, href: `/horses/a-${id}/offspring` })),
  ];
}
