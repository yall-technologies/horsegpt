"use server";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { readSide } from "../domain/compare-side";
import { SIGN_IN, sorry, text } from "../data/member-forms";

export async function joinChallenge(_: ActionResult, f: FormData): Promise<ActionResult> {
  const side = readSide(text(f, "side"));
  if (!side) return { ok: false, message: "Pick a horse or rider first." };
  if (!(await readLiveFlag("results_challenges"))) return { ok: false, message: "Challenges are switched off right now." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("result_challenge_join", { p_code: text(f, "code"), p_kind: side.kind, p_src: side.src, p_ref: side.ref, p_name: text(f, "name") || side.ref });
  if (error?.message.includes("HG_NOT_FOUND")) return { ok: false, message: "This challenge is over or was ended." };
  if (error?.message.includes("HG_HELD")) return { ok: false, message: "This challenge has started, so your pick can't change." };
  if (error?.message.includes("HG_FULL")) return { ok: false, message: "This challenge is full." };
  if (error) return sorry("challenge join", error);
  redirect(`/results/challenges/${data as string}`);
}
