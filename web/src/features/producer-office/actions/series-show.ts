"use server";
import { change } from "../data/call";
import { id, LOST, num, on, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function seriesShowAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const series = id(f, "series");
  const event = id(f, "event");
  if (!series || !event) return said(false, LOST);
  const counts = on(f, "counts");
  const times = counts ? num(f, "times") : 0;
  if (times == null || (counts && times <= 0)) return said(false, "Type how many times the points count, like 1 or 2.");
  const r = await change("series_show_set", { p_series: series, p_event: event, p_times: times });
  return after(r, counts ? "Saved. This show counts." : "Saved. This show does not count.", null, `/producer/series/${series}`, `/series/${series}`);
}
