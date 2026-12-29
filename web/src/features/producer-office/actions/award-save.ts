"use server";
import { change } from "../data/call";
import { id, said, text, TEXT, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function awardSaveAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event");
  const series = id(f, "series");
  const result = id(f, "result");
  const p = {
    event_id: event, series_id: series, result_id: result, kind: text(f, "kind", TEXT.short), title: text(f, "title"),
    winner_name: text(f, "winner_name"), winner_horse: text(f, "winner_horse"), sponsor_id: id(f, "sponsor"), note: text(f, "note", TEXT.long),
  };
  if (!p.kind || p.title.length < 2) return said(false, "Pick the kind of award and give it a title.");
  if (!result && !p.winner_name) return said(false, "Pick a winner from the results or type the name.");
  const r = await change("award_save", { p_id: null, p });
  return after(r, "Award saved.", event, ...(series ? [`/producer/series/${series}`, `/series/${series}`] : []));
}
