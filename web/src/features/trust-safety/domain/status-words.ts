// The status page's shapes and words. Pure, so it is unit tested.
export type StatusState = "looking" | "found" | "watching" | "fixed";
export type StatusNotice = { id: string; title: string; parts: string[]; started_at: string; fixed_at: string | null; updates: { state: StatusState; body: string; at: string }[] };
export type StatusBoard = { parts: string[]; days: number; notices: StatusNotice[] };
export type LiveCheck = { name: string; ok: boolean };

export const STATE_WORDS: Record<StatusState, string> = {
  looking: "Looking into it", found: "Found the cause", watching: "Fixed, watching it", fixed: "Fixed",
};

/** The one line at the top. Something we checked ourselves counts even when nobody has posted yet. */
export function headline(checks: LiveCheck[], notices: StatusNotice[] | null): { ok: boolean; words: string } {
  const down = checks.filter((c) => !c.ok).map((c) => c.name);
  if (down.length) return { ok: false, words: `Not working right now: ${down.join(", ")}` };
  if (!notices) return { ok: false, words: "We can't read our own notices right now" };
  const open = notices.filter((n) => !n.fixed_at).length;
  if (open) return { ok: false, words: open === 1 ? "We're working on 1 problem" : `We're working on ${open} problems` };
  return { ok: true, words: "Everything we check is working" };
}
