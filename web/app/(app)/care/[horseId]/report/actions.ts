"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { loadReport, parseQuery } from "@/lib/data/care-report";
import { createShare, revokeShare } from "@/lib/data/care-share";
import { labelOf } from "@/lib/care-report-plus";
import { snapshotCsv } from "@/lib/care-share";
import { getTz } from "@core/config/tz";

export type ShareResult = { ok: boolean; message: string; url?: string } | null;

// Freeze the chosen sections into a link that stops working after 1, 7 or 30 days.
export async function shareReportAction(horseId: string, query: string, days: number): Promise<ShareResult> {
  try {
    const horse = await getHorse(horseId);
    if (!horse) return { ok: false, message: "That horse isn't on your list." };
    const today = todayIn(await getTz());
    const sp = Object.fromEntries([...new URLSearchParams(query)].map(([k], _, a) => [k, a.filter(([x]) => x === k).map(([, v]) => v)])) as Record<string, string[]>;
    const q = parseQuery(sp, today);
    const rep = await loadReport(horse, q);
    if (rep.missing || rep.failed) return { ok: false, message: "The report didn't load, so nothing was shared. Try again." };
    const expires = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const csv = snapshotCsv({
      title: `${callName(horse)}: care report`, sections: q.sections, made: longDate(today), expires: longDate(expires),
      subtitle: [horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean).join(" · ") + ` · ${q.from || q.to ? `${q.from ? longDate(q.from) : "the start"} to ${q.to ? longDate(q.to) : longDate(today)}` : "all records"} · ${q.sections.map(labelOf).join(", ")}`,
    }, rep.tables);
    const r = await createShare(csv, days);
    if (!r.ok) return { ok: false, message: r.error };
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    const proto = h.get("x-forwarded-proto") ?? "https";
    revalidatePath(`/care/${horseId}/report`);
    return { ok: true, message: `Link ready. It works for ${days} day${days === 1 ? "" : "s"}, and you can take it back any time below.`, url: `${proto}://${host}/api/care-share/${encodeURIComponent(r.token)}` };
  } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was shared: try again." }; }
}

export async function revokeShareAction(path: string, horseId: string): Promise<ShareResult> {
  try {
    const ok = await revokeShare(path);
    revalidatePath(`/care/${horseId}/report`);
    return ok ? { ok: true, message: "Link taken back. It no longer works." } : { ok: false, message: "That link couldn't be taken back. Try again." };
  } catch { return { ok: false, message: "No signal. The link is still on." }; }
}
