"use server";
import { change } from "../data/call";
import { LOST, id, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function dropSponsorAsk(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const ask = id(f, "id");
  if (!ask) return said(false, LOST);
  return after(await change("sponsor_ask_drop", { p_id: ask }), "Taken back.", null, "/sponsors");
}
