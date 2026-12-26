"use server";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isYmd } from "@/lib/care-dates";
import { readLiveFlag } from "@core/policy/live-flag";
import { resultNumbers } from "../data/numbers";
import { SIGN_IN, sorry, text } from "../data/member-forms";

const NAME_MAX = 80;

export async function startChallenge(_: ActionResult, f: FormData): Promise<ActionResult> {
  const [name, from, to] = [text(f, "name", NAME_MAX), text(f, "from"), text(f, "to")];
  if (!name) return { ok: false, message: "Give the challenge a name." };
  if (!isYmd(from) || !isYmd(to) || to < from) return { ok: false, message: "Pick a first and a last day. The last day can't be before the first." };
  if (!(await readLiveFlag("results_challenges"))) return { ok: false, message: "Challenges are switched off right now." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("result_challenge_start", { p_name: name, p_from: from, p_to: to });
  if (error?.message.includes("HG_BAD_DATES")) {
    const n = await resultNumbers(["challenge_days_max"]);
    return { ok: false, message: n ? `A challenge can run ${n.challenge_days_max} days at most.` : "That's too long for a challenge. Pick an earlier last day." };
  }
  if (error?.message.includes("HG_RATE_LIMIT")) return { ok: false, message: "You have as many open challenges as one member can start. End one first." };
  if (error) return sorry("challenge start", error);
  redirect(`/results/challenges/${data as string}`);
}
