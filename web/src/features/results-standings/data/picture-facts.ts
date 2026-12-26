import "server-only";
import { SRC_LABEL, day, timeOrScore, usd } from "@/components/results/format";
import { placeLabel, roundLabel } from "@/lib/data/results-read";
import { ratesOf } from "../domain/form";
import { fitPicture, type PictureFacts } from "../domain/picture";
import { readRunName } from "../domain/run-key";
import { oneRun } from "./one-run";
import { openRecord } from "./open-record";

export type PictureRead = PictureFacts | "error" | null;

/** What a run's share picture says, read fresh from the results we hold. */
export async function runPicture(token: string): Promise<PictureRead> {
  const name = readRunName(token);
  const got = name && (await oneRun(name));
  if (!name || !got || got.state === "gone") return null;
  if (got.state === "error") return "error";
  const { line: l, show } = got;
  return fitPicture({
    top: placeLabel(l.place) || "Run", name: l.rider ?? l.horse ?? "Not named",
    lines: [l.rider && l.horse ? `on ${l.horse}` : null, show?.name ?? null, [day(show?.start_date), l.class_name, roundLabel(l.go_round)].filter(Boolean).join(" · ")],
    figures: [["Time or score", timeOrScore(l.time_sec, l.score)], ["Money", l.money ? usd(l.money) : null]], source: SRC_LABEL[name.src] ?? "Published results",
  });
}

/** What a horse's, rider's or show's share picture says: the same counts as its page. */
export async function recordPicture(what: string, src: string, ref: string): Promise<PictureRead> {
  const got = await openRecord(what, src, ref);
  if (!got || got === "error") return got;
  const r = ratesOf(got.rows);
  return fitPicture({ top: what === "event" ? "Show results" : got.sub, name: got.title, lines: what === "event" ? [got.sub] : [],
    figures: [["Runs", String(r.runs)], what === "event" ? ["Classes", String(new Set(got.rows.map((l) => l.class_name)).size)] : ["Wins", String(r.won)], ["Money counted", usd(r.money)]], source: SRC_LABEL[src] ?? "Published results" });
}
