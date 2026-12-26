"use server";
import { makeReportLink } from "@/lib/data/report-link";
import { hoursWords } from "@/lib/number-list";
import { healthLists } from "../data/lists";
import { linkAddress } from "../services/link-address";
import { showAgain } from "../services/show-again";

const LABEL_LETTERS = 80;
export type LinkResult = { ok: boolean; message: string; url?: string } | null;

/** Freezes what the report shows now into a link that ends by itself. */
export async function makeLinkAction(_: LinkResult, f: FormData): Promise<LinkResult> {
  const horse = String(f.get("horse") ?? ""), hours = Number(f.get("hours")), asked: Record<string, string[]> = {};
  for (const [k, v] of new URLSearchParams(String(f.get("report") ?? ""))) (asked[k] ??= []).push(v);
  const made = await makeReportLink(horse, asked, { hours, label: String(f.get("label") ?? "").trim().slice(0, LABEL_LETTERS), photos: f.get("photos") === "1", notes: f.get("notes") === "1", ranges: (await healthLists()).vitals });
  if (!made.ok) return { ok: false, message: made.error };
  await showAgain(horse);
  return { ok: true, message: `The link is ready. It works for ${hoursWords(hours)}, and you can take it back any time.`, url: await linkAddress(made.token) };
}
