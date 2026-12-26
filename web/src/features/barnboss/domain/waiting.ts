/** One piece of barn work this phone keeps until there is signal. `ref` makes sure it only ever counts once. */
export type Waiting = {
  ref: string; who: string; kind: string; target: string; label: string;
  args: Record<string, unknown>; day: string; at: string;
  /** For a tick: what the box shows until the work is sent. */
  on?: boolean;
  /** Why it couldn't be saved, once there was signal and the answer was no. */
  no?: string;
};
const MOST = 500;

/** Adds work in the order it was done. A second tap on the same box replaces the first. Null when the phone holds all it can. */
export function put(list: readonly Waiting[], w: Waiting): Waiting[] | null {
  const rest = list.filter((x) => x.who !== w.who || x.target !== w.target);
  return rest.length >= MOST ? null : [...rest, w];
}
export const without = (list: readonly Waiting[], ref: string): Waiting[] => list.filter((w) => w.ref !== ref);
export const settle = (list: readonly Waiting[], who: string | null, target: string): Waiting[] => list.filter((w) => w.who !== who || w.target !== target);
export const refuse = (list: readonly Waiting[], ref: string, no: string | undefined): Waiting[] => list.map((w) => (w.ref === ref ? { ...w, no } : w));

/** What was read back from the phone. Anything odd is left out rather than breaking the screen. */
export function readKept(raw: string | null): Waiting[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((w): w is Waiting => Boolean(w) && [w.ref, w.who, w.kind, w.target, w.day, w.at].every((x) => typeof x === "string")) : [];
  } catch { return []; }
}
