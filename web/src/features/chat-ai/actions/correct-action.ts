"use server";
import { revalidatePath } from "next/cache";
import { wikiChallenge } from "../services/wiki-challenge";
import type { ActionResult } from "@/components/community/action-form";
import { back, uuid } from "../domain/wiki-actions-shared";

// "This is wrong": a suggested value, why, and a proof link. Goes to the review queue; the fact stays until decided.
const BARE_3 = 3;
const BARE_1000 = 1000;
export async function correctAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("fact"));
  const reason = String(f.get("reason") ?? "").trim().slice(0, BARE_1000);
  const value = String(f.get("value") ?? "").trim().slice(0, BARE_1000) || null;
  const proof = String(f.get("proof") ?? "").trim().slice(0, BARE_1000) || null;
  if (!id) return { ok: false, message: "That fact wasn't found." };
  if (reason.length < BARE_3) return { ok: false, message: "Say why it's wrong." };
  if (proof && !/^https?:\/\/\S+$/i.test(proof)) return { ok: false, message: "The proof link must start with https://" };
  const r = await wikiChallenge(id, reason, value, proof);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(back(f));
  return { ok: true, message: "Sent for review. The fact stays as it is until a reviewer checks your proof. Nothing is deleted." };
}
