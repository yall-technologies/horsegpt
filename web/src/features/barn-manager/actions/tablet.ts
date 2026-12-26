"use server";
import { send } from "../data/call";
import { barnChanged } from "../data/words";
import { hm } from "@/lib/barn-hours";
import { isId } from "../domain/parse-form";

type Answer = { state: "in" | "out" | "wrong" | "paused"; name?: string; hours?: number; minutes?: number };
export type TabletTold = { tone: "ok" | "error"; words: string };
const PIN = /^\d{4,8}$/;

/** One PIN on the shared tablet: clocks that person in, or out when they were in. */
export async function tabletClock(barn: string, pin: string): Promise<TabletTold> {
  if (!isId(barn) || !PIN.test(pin)) return { tone: "error", words: "A PIN is 4 to 8 numbers." };
  const r = await send<Answer>("barn_kiosk_clock", (sb) => sb.rpc("barn_kiosk_clock", { p_barn: barn, p_pin: pin }));
  if (!r.ok) return { tone: "error", words: r.error };
  const { state, name = "", hours = 0, minutes = 0 } = r.data;
  if (state === "wrong") return { tone: "error", words: "That PIN isn't right. Try again." };
  if (state === "paused") return { tone: "error", words: `Too many wrong PINs. Wait ${minutes} minutes and try again.` };
  barnChanged();
  return { tone: "ok", words: state === "in" ? `Hello, ${name}. You're clocked in.` : `Goodbye, ${name}. You worked ${hm(Number(hours))}.` };
}
