"use server";
import { change } from "../data/call";
import { id, LOST, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function awardDropAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const award = id(f, "award");
  const series = id(f, "series");
  if (!award) return said(false, LOST);
  const r = await change("award_drop", { p_id: award });
  return after(r, "Award removed.", id(f, "event"), ...(series ? [`/producer/series/${series}`, `/series/${series}`] : []));
}
