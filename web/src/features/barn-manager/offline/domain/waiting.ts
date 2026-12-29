/** One piece of barn work this phone keeps until there is signal. `ref` makes sure it only ever counts once. */
export type Waiting = {
  ref: string; who: string; kind: string; target: string; label: string;
  args: Record<string, unknown>; day: string; at: string;
  /** For a tick: what the box shows until the work is sent. */
  on?: boolean;
  /** Its target already says which date it is for, so the day it was tapped doesn't matter. */
  anyDay?: boolean;
  /** Why it couldn't be saved, once there was signal and the answer was no. */
  no?: string;
};
const MOST = 500;

/** Which box this was, and whose. The same box on another day is another piece of work: yesterday's feeding isn't today's. */
export type Box = Pick<Waiting, "who" | "target" | "day" | "anyDay">;
const sameBox = (a: Box, b: Box) => a.who === b.who && a.target === b.target && (a.day === b.day || Boolean(a.anyDay && b.anyDay));

/** Adds work in the order it was done. A second tap on the same box that day replaces the first. Null when the phone holds all it can. */
export function put(list: readonly Waiting[], w: Waiting): Waiting[] | null {
  const rest = list.filter((x) => !sameBox(x, w));
  return rest.length >= MOST ? null : [...rest, w];
}
export const without = (list: readonly Waiting[], ref: string): Waiting[] => list.filter((w) => w.ref !== ref);
/** Takes out what was waiting for a box that has just been saved. */
export const settle = (list: readonly Waiting[], box: Box): Waiting[] => list.filter((w) => !sameBox(w, box));
/** What a box should show on `day` from the work that is waiting, or undefined when none of it is for that box and day. */
export const shownFor = (list: readonly Waiting[], target: string, day: string): boolean | undefined => list.find((w) => w.target === target && w.day === day && !w.no)?.on;
export const refuse = (list: readonly Waiting[], ref: string, no: string | undefined): Waiting[] => list.map((w) => (w.ref === ref ? { ...w, no } : w));

/** What was read back from the phone. Anything odd is left out rather than breaking the screen. */
export function readKept(raw: string | null): Waiting[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((w): w is Waiting => Boolean(w) && [w.ref, w.who, w.kind, w.target, w.day, w.at].every((x) => typeof x === "string")) : [];
  } catch { return []; }
}
