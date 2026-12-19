import "server-only";
import { longDate, todayIn } from "@/lib/care-dates";
import { labelOf } from "@/lib/care-report-plus";
import { snapshotCsv } from "@/lib/care-share";
import { getTz } from "@core/config/tz";
import { callName, getHorse } from "./care";
import { loadReport, parseQuery } from "./care-report";
import { createShare } from "./care-share";

/** The same frozen report the Report screen shares, for Quick log. Returns the signed token and the file path (for Undo). */
export async function makeShareLink(horseId: string, preset: "vet" | "sale" | "all", days: number): Promise<{ ok: true; token: string; path: string } | { ok: false; error: string }> {
  const horse = await getHorse(horseId);
  if (!horse) return { ok: false, error: "That horse isn't on your list." };
  const today = todayIn(await getTz());
  const q = parseQuery(preset === "all" ? {} : { preset: [preset] }, today);
  const rep = await loadReport(horse, q);
  if (rep.missing || rep.failed) return { ok: false, error: "The report didn't load, so nothing was shared. Try again." };
  const expires = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const csv = snapshotCsv({
    title: `${callName(horse)}: care report`, sections: q.sections, made: longDate(today), expires: longDate(expires),
    subtitle: [horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean).join(" · ") + ` · ${q.from || q.to ? `${q.from ? longDate(q.from) : "the start"} to ${q.to ? longDate(q.to) : longDate(today)}` : "all records"} · ${q.sections.map(labelOf).join(", ")}`,
  }, rep.tables);
  const r = await createShare(csv, days);
  if (!r.ok) return r;
  const body = JSON.parse(Buffer.from(r.token.split(".")[0] ?? "", "base64url").toString("utf8")) as { p: string };
  return { ok: true, token: r.token, path: body.p };
}
