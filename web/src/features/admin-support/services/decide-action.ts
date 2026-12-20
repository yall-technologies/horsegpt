"use server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { revalidatePath } from "next/cache";
import { REASON_MAX } from "@/lib/community-core";
import { castVote, decideClaim } from "@/lib/data/community";
import type { ActionResult } from "@/components/community/action-form";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
const VOTE_WORDS = { agree: "agree", disagree: "disagree", cant_tell: "can't tell" } as const;

async function voteAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  const vote = String(f.get("vote") ?? "") as keyof typeof VOTE_WORDS;
  const note = String(f.get("note") ?? "").trim().slice(0, REASON_MAX) || null;
  if (!id || !(vote in VOTE_WORDS)) return { ok: false, message: "Pick Agree, Disagree or Can't tell." };
  if (vote === "disagree" && !note) return { ok: false, message: "Say why you disagree. A short note is enough." };
  const r = await castVote(id, vote, note);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/audit");
  return { ok: true, message: `Vote saved: you ${VOTE_WORDS[vote]}.` };
}

export async function decideAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = uuid(f.get("claim"));
  const outcome = String(f.get("outcome") ?? "");
  const reason = String(f.get("reason") ?? "").trim().slice(0, REASON_MAX);
  if (!id || !["corrected", "upheld", "rejected"].includes(outcome)) return { ok: false, message: "Pick a decision." };
  if (reason.length < (await readAuditReasonMin())) return { ok: false, message: "Write the reason. It's shown on the record." };
  const r = await decideClaim(id, outcome as "corrected" | "upheld" | "rejected", reason);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/audit");
  return { ok: true, message: "Closed. The record shows the decision and the reason." };
}
