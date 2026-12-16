"use server";
import { revalidatePath } from "next/cache";
import { wikiChallenge, wikiVote } from "@/lib/data/wiki";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
const back = (f: FormData) => { const p = String(f.get("back") ?? ""); return /^\/wiki\/[a-z]+\/[^?#]+$/.test(p) ? p : "/wiki"; };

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

// "This is wrong": a suggested value, why, and a proof link. Goes to the review queue; the fact stays until decided.
export async function correctAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("fact"));
  const reason = String(f.get("reason") ?? "").trim().slice(0, 1000);
  const value = String(f.get("value") ?? "").trim().slice(0, 1000) || null;
  const proof = String(f.get("proof") ?? "").trim().slice(0, 1000) || null;
  if (!id) return { ok: false, message: "That fact wasn't found." };
  if (reason.length < 3) return { ok: false, message: "Say why it's wrong." };
  if (proof && !/^https?:\/\/\S+$/i.test(proof)) return { ok: false, message: "The proof link must start with https://" };
  const r = await wikiChallenge(id, reason, value, proof);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(back(f));
  return { ok: true, message: "Sent for review. The fact stays as it is until a reviewer checks your proof. Nothing is deleted." };
}
