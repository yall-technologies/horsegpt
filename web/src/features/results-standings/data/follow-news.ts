import "server-only";
import { day, eventHref, historyHref, timeOrScore, usd } from "@/components/results/format";
import { eventsAt } from "@/lib/data/event-pages";
import { getEvent, placeLabel, resultsFor, sireProgeny, standings, standingsBoards, type Src } from "@/lib/data/results-read";
import { SEEN_RUNS } from "../config/limits";
import { followHref, type FollowTarget } from "../domain/follow";
import { newsFor, type News, type Tell } from "../domain/news";
import { runHref, runKey, runName } from "../domain/run-key";
import { resultNumbers } from "./numbers";

const say = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

async function runs(kind: "horse" | "rider", src: Src, ref: string): Promise<News[] | null> {
  const got = await resultsFor(kind, src, ref, SEEN_RUNS);
  return got.ok ? got.data.flatMap((l) => {
    const n = runName(l);
    return n ? [{ key: runKey(n), href: runHref(n), words: say(placeLabel(l.place), timeOrScore(l.time_sec, l.score), l.money ? usd(l.money) : null, l.event_name, day(l.event_date)), on: l.event_date, paid: (l.money ?? 0) > 0, won: l.place === "1" }] : [];
  }) : null;
}

/** A show is news once when it is listed and once more when its results are in. */
async function shows(what: "venue" | "producer" | "town", name: string): Promise<News[] | null> {
  const got = await eventsAt(what, name, SEEN_RUNS, 0);
  return got.ok ? got.data.map((e) => ({ key: `${e.src}:${e.ref}:${e.results ? "in" : "listed"}`, href: eventHref(e.src, e.ref), words: say(e.name, day(e.start_date), e.results ? "Results in" : null), on: e.start_date })) : null;
}

async function show(src: Src, ref: string): Promise<News[] | null> {
  const got = await getEvent(src, ref);
  if (!got.ok) return null;
  const results = Number(got.data?.results ?? 0);
  return results ? [{ key: `results:${results}`, href: eventHref(src, ref), words: say(`${results} results in`, day(got.data?.start_date)), on: got.data?.start_date ?? null }] : [];
}

async function offspring(sire: string): Promise<News[] | null> {
  const got = await sireProgeny(sire);
  if (!got.ok) return null;
  const latest = [...got.data].sort((a, b) => (b.last_date ?? "").localeCompare(a.last_date ?? "")).slice(0, SEEN_RUNS);
  return latest.map((p) => ({ key: `${p.src}:${p.ref}:${p.last_date ?? ""}`, href: historyHref("horse", p.src, p.ref, p.horse), words: say(p.horse, p.last_date ? day(p.last_date) : null), on: p.last_date }));
}

/** The top of a board in its newest season. A name that moves to another place is news. */
async function board(id: string): Promise<News[] | null> {
  const [boards, n] = await Promise.all([standingsBoards(), resultNumbers(["standings_finals_rank"])]);
  if (!boards.ok || !n) return null;
  const season = boards.data.find((b) => b.board === id)?.seasons[0];
  if (!season) return [];
  const got = await standings(id, season);
  return got.ok ? got.data.slice(0, n.standings_finals_rank).map((r) => ({
    key: `${season}:${r.rank}:${r.ref ?? r.name}`, words: say(`${r.rank}. ${r.name}`, r.money != null ? usd(r.money) : null), href: r.ref ? historyHref(r.kind, r.src, r.ref, r.name) : followHref({ kind: "board", src: "any", ref: id }), on: null,
  })) : null;
}

/** The latest things about what someone follows, newest first. Null when the results didn't answer. */
export async function newsOf({ kind, src, ref }: FollowTarget): Promise<News[] | null> {
  if (kind === "sire") return offspring(ref);
  if (kind === "board") return board(ref);
  if (kind === "venue" || kind === "producer" || kind === "town") return shows(kind, ref);
  if (src === "any") return null;
  return kind === "event" ? show(src, ref) : runs(kind, src, ref);
}
const keysOf = (news: News[]) => [...new Set(news.map((n) => n.key))].slice(0, SEEN_RUNS);
export const newsKeys = async (t: FollowTarget) => { const news = await newsOf(t); return news && keysOf(news); };
/** For the timed job: everything there is, and the part that counts for each choice. */
export async function newsByTell(t: FollowTarget, tells: Tell[]): Promise<{ all: string[]; by: [Tell, string[]][] } | null> {
  const news = await newsOf(t);
  return news && { all: keysOf(news), by: tells.map((tell) => [tell, keysOf(newsFor(news, tell))]) };
}
