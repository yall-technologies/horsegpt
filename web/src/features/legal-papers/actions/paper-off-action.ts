"use server";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id as idIn, LOST, say, type FormResult } from "../domain/form";
import { after } from "../services/after";

/** Deletes a paper nobody was sent, or calls off one that isn't signed by both. */
export async function paperOffAction(_: FormResult, f: FormData): Promise<FormResult> {
  const paper = idIn(f, "paper");
  if (!paper) return say(false, LOST);
  const r = await change<string>("paper_off", { p_paper: paper });
  const said = after(r, "Called off. The other side was told.");
  if (r.ok && r.id === "deleted") redirect("/deal-papers");
  return said;
}
