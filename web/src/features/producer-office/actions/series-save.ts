"use server";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, num, on, said, text, TEXT, type OfficeResult } from "../domain/form";
import { parsePoints } from "../domain/series-points";
import { after } from "../services/after";

/** Makes a series (then opens it) or saves one. */
export async function seriesSaveAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const series = id(f, "series");
  const name = text(f, "name");
  const typed = text(f, "points", TEXT.long);
  const points = typed ? parsePoints(typed) : null;
  if (name.length < 2) return said(false, "Give the series a name.");
  if (typed && !points) return said(false, "Type the points as numbers, first place first, like 10, 9, 8.");
  const least = num(f, "min_shows");
  const p = {
    name, about: text(f, "about", TEXT.body), counts_for: text(f, "counts_for") || undefined,
    best_shows: num(f, "best_shows"), min_shows: least ?? undefined, is_public: on(f, "is_public"), points: points ?? undefined,
  };
  const r = await change<string>("series_save", { p_id: series, p });
  if (!r.ok) return said(false, r.error);
  if (!series) redirect(`/producer/series/${r.id}`);
  return after(r, "Series saved.", null, "/producer/series", `/producer/series/${series}`, `/series/${series}`);
}
