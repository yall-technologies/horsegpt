import { addDays, daysBetween } from "../../../../lib/care-dates.ts";
// League tables, worked out from each member's points per race day (race_league_days). Pure, unit-tested.
export type LeagueGame = "points" | "last_standing" | "head_to_head";
export const GAMES: Record<LeagueGame, { name: string; how: string }> = {
  points: { name: "Season points", how: "Every race you pick on the season's days adds up. Most points wins." },
  last_standing: { name: "Last one standing", how: "Each race day, mark one best pick. If it doesn't finish well enough you lose a life. The last member with a life wins." },
  head_to_head: { name: "Head to head", how: "Each week you meet one other member. More points that week wins the match." },
};
/** When a seat was taken, and left. Coming back is a second one. */
export type Span = { from: string; to: string | null };
export type DayRow = { seat: string; name: string; handle: string | null; is_me: boolean; gone: boolean; spans: Span[]; race_date: string | null; points: number; winners: number; safe: boolean | null };
export type Player = { id: string; name: string; handle: string | null; isMe: boolean; gone: boolean; spans: Span[]; joined: string; days: Map<string, { points: number; winners: number; safe: boolean | null }> };
export type Line = { id: string; name: string; handle: string | null; isMe: boolean; place: number; points: number; note: string };
export type Match = { a: Player; b: Player | null; aPoints: number; bPoints: number };
const WEEK = 7;

export function players(rows: DayRow[]): Player[] {
  const by = new Map<string, Player>();
  for (const r of rows) {
    const p = by.get(r.seat) ?? { id: r.seat, name: r.name, handle: r.handle, isMe: r.is_me, gone: r.gone, spans: r.spans, joined: r.spans[0]?.from ?? "", days: new Map() };
    if (r.race_date) p.days.set(r.race_date, { points: r.points, winners: r.winners, safe: r.safe });
    by.set(r.seat, p);
  }
  return [...by.values()];
}
const total = (p: Player, from?: string, to?: string) => [...p.days].filter(([d]) => (!from || d >= from) && (!to || d <= to)).reduce((s, [, x]) => s + x.points, 0);
/** Somebody who left keeps their past matches, and leaves the table. */
const here = (ps: Player[]) => ps.filter((p) => !p.gone);
const winners = (p: Player) => [...p.days.values()].reduce((s, d) => s + d.winners, 0);

/** Same standing, same place: 1, 2, 2, 4. */
function placed<T>(rows: T[], same: (a: T, b: T) => boolean): { row: T; place: number }[] {
  const out: { row: T; place: number }[] = [];
  rows.forEach((row, i) => { const last = out[i - 1]; out.push({ row, place: last && same(last.row, row) ? last.place : i + 1 }); });
  return out;
}
const line = (p: Player, place: number, note: string): Line => ({ id: p.id, name: p.name, handle: p.handle, isMe: p.isMe, place, points: total(p), note });

export function pointsTable(ps: Player[]): Line[] {
  const rows = here(ps).map((p) => ({ p, pts: total(p) })).sort((a, b) => b.pts - a.pts || winners(b.p) - winners(a.p) || a.p.name.localeCompare(b.p.name));
  return placed(rows, (a, b) => a.pts === b.pts).map(({ row, place }) => line(row.p, place, `${row.p.days.size} race ${row.p.days.size === 1 ? "day" : "days"}, ${winners(row.p)} ${winners(row.p) === 1 ? "winner" : "winners"}`));
}

/** Every scored race day counts while a member is in the league. No best pick that day, or one that didn't finish well enough, costs a life. */
export function standingTable(ps: Player[], lives: number): Line[] {
  const days = [...new Set(ps.flatMap((p) => [...p.days.keys()]))].sort();
  const rows = here(ps).map((p) => {
    let left = lives, out: string | null = null, safe = 0;
    for (const d of days.filter((x) => p.spans.some((s) => s.from <= x && (!s.to || s.to >= x)))) {
      if (out) break;
      if (p.days.get(d)?.safe) safe++;
      else if (--left <= 0) out = d;
    }
    return { p, left: Math.max(0, left), out, safe };
  }).sort((a, b) => Number(Boolean(a.out)) - Number(Boolean(b.out)) || (b.out ?? "").localeCompare(a.out ?? "") || b.left - a.left || b.safe - a.safe || a.p.name.localeCompare(b.p.name));
  return placed(rows, (a, b) => a.out === b.out && a.left === b.left && a.safe === b.safe)
    .map(({ row, place }) => line(row.p, place, row.out ? `Out since ${row.out}` : `Still in, ${row.left} ${row.left === 1 ? "life" : "lives"} left`));
}

export const weekOf = (starts: string, day: string) => Math.floor(daysBetween(starts, day) / WEEK);
export const weekDates = (starts: string, ends: string, week: number) => { const from = addDays(starts, week * WEEK), to = addDays(from, WEEK - 1); return { from, to: to > ends ? ends : to }; };

/** Who meets whom that week: everyone turns one seat a week, so all members meet before anybody meets twice. An odd one out rests.
 * It goes only by who had a seat when the week began (or joined during the first one), so a finished week never changes and reads the same for everybody. */
export function matches(ps: Player[], starts: string, ends: string, week: number): Match[] {
  const { from, to } = weekDates(starts, ends, week);
  const seats: (Player | null)[] = ps.filter((p) => p.spans.some((s) => s.from <= (week ? from : to) && (!s.to || s.to >= from))).sort((a, b) => a.joined.localeCompare(b.joined) || a.id.localeCompare(b.id));
  if (seats.length % 2) seats.push(null);
  const [first, ...rest] = seats;
  if (first === undefined || !rest.length) return [];
  const turn = week % rest.length, ring = [first, ...rest.slice(turn), ...rest.slice(0, turn)];
  return ring.slice(0, ring.length / 2).flatMap((x, i) => {
    const y = ring[ring.length - 1 - i] ?? null, a = x ?? y, b = x ? y : null;
    return a ? [{ a, b, aPoints: total(a, from, to), bPoints: b ? total(b, from, to) : 0 }] : [];
  });
}
export function matchTable(ps: Player[], starts: string, ends: string, today: string): Line[] {
  const rec = new Map(ps.map((p) => [p.id, { w: 0, l: 0, t: 0 }]));
  for (let w = 0; weekDates(starts, ends, w).from <= ends && weekDates(starts, ends, w).to < today; w++) {
    for (const m of matches(ps, starts, ends, w)) {
      if (!m.b) continue;
      const a = rec.get(m.a.id)!, b = rec.get(m.b.id)!;
      if (m.aPoints === m.bPoints) { a.t++; b.t++; } else if (m.aPoints > m.bPoints) { a.w++; b.l++; } else { b.w++; a.l++; }
    }
  }
  const rows = here(ps).map((p) => ({ p, r: rec.get(p.id)!, pts: total(p) })).sort((a, b) => b.r.w - a.r.w || a.r.l - b.r.l || b.pts - a.pts || a.p.name.localeCompare(b.p.name));
  return placed(rows, (a, b) => a.r.w === b.r.w && a.r.l === b.r.l && a.pts === b.pts).map(({ row, place }) => line(row.p, place, `Won ${row.r.w}, lost ${row.r.l}, tied ${row.r.t}`));
}
export type LeaguePhase = "soon" | "on" | "over";
export const leaguePhase = (l: { starts_on: string | null; ends_on: string | null }, today: string): LeaguePhase => (l.starts_on && today < l.starts_on ? "soon" : l.ends_on && today > l.ends_on ? "over" : "on");
export const LEAGUE_PHASES = { soon: { label: "Not started", tone: "neutral" }, on: { label: "On now", tone: "teal" }, over: { label: "Finished", tone: "ok" } } as const;
