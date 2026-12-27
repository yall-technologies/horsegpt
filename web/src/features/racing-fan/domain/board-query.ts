import { TRACK_MAX } from "../config/limits.ts";
import { DISCIPLINES } from "./race.ts";
import { isScope, isSpan, type Scope, type Span } from "./spans.ts";
// The leaderboard's filters, read from the address and written back into it, so every link keeps them. Pure, unit-tested.
export const VIEWS = [["points", "Points"], ["winners", "Winners"], ["share", "Best pickers"]] as const;
export type View = (typeof VIEWS)[number][0];
export type BoardQuery = { span: Span; who: Scope; view: View; sport: string; track: string; show: boolean };
export type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isView = (s: string | undefined): s is View => VIEWS.some(([k]) => k === s);

export function readBoardQuery(sp: Params): BoardQuery {
  const span = one(sp.span), who = one(sp.who), view = one(sp.view), sport = one(sp.sport);
  return {
    span: isSpan(span) ? span : "month", who: isScope(who) ? who : "all", view: isView(view) ? view : "points",
    sport: DISCIPLINES.some(([k]) => k === sport) ? sport! : "", track: (one(sp.track) ?? "").trim().slice(0, TRACK_MAX), show: one(sp.show) === "1",
  };
}

/** The address of the leaders page with these filters. Usual choices are left out. */
export function boardHref(q: BoardQuery, change: Partial<BoardQuery> = {}): string {
  const n = { ...q, ...change };
  const p = new URLSearchParams();
  if (n.span !== "month") p.set("span", n.span);
  if (n.who !== "all") p.set("who", n.who);
  if (n.view !== "points") p.set("view", n.view);
  if (n.sport) p.set("sport", n.sport);
  if (n.track) p.set("track", n.track);
  if (n.show) p.set("show", "1");
  const s = p.toString();
  return `/race-picks/leaders${s ? `?${s}` : ""}`;
}
