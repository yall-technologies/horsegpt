"use server";
import { revalidatePath } from "next/cache";
import { wikiVote } from "../services/wiki-vote";
import type { ActionResult } from "@/components/community/action-form";
import { back, uuid } from "../domain/wiki-actions-shared";

// "Looks right" / "Looks wrong" / take it back. Votes are only counted; they never change a fact.
export async function voteAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("fact"));
  const v = Number(f.get("vote"));
  if (!id || ![-1, 0, 1].includes(v)) return { ok: false, message: "That fact wasn't found." };
  const r = await wikiVote(id, v as -1 | 0 | 1);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(back(f));
  return { ok: true, message: v === 0 ? "Vote taken back." : "Thanks. Votes are counted and shown; they don't change the fact by themselves." };
}
