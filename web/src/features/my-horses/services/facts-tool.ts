import "server-only";
import { randomUUID } from "node:crypto";
import { getMe, supabaseServer } from "@core/supabase/server";
import { mbToBytes } from "../domain/bytes";
import { uploadLimits } from "./upload-limits";

const REFUSALS: [RegExp, string][] = [
  [/HG_LOCKED/, "That field is locked. Ask for a fix instead."], [/HG_NOT_EDITOR/, "Only people who can edit this horse can do that."],
  [/HG_NOT_A_MATCH/, "That horse isn't a match any more."], [/HG_NOT_WAITING/, "That was already answered."],
  [/HG_RATE_LIMIT/, "That's the most fix requests for today. Try again tomorrow."], [/HG_OFF/, "Making new horse pages is off right now."],
  [/HG_PROOF_NEEDED|HG_BAD_PROOF/, "Add papers or a photo that shows the horse is yours."], [/HG_NOT_UNCLAIMED/, "Someone already owns this horse."],
];
const refusal = (m: string) => REFUSALS.find(([re]) => re.test(m))?.[1] ?? "That didn't save. Try again.";
type R = { ok: true } | { ok: false; error: string };
const done = (e: { message: string } | null): R => (e ? { ok: false, error: refusal(e.message) } : { ok: true });

// Facts writes (W8): Use this / Not this, ask for a fix, link a parent, make an unclaimed parent page, claim one.
export async function factsTool(tool: "pick" | "fix" | "link" | "unclaimed" | "claim",
  i: { horse: string; fact?: string; use?: boolean; field?: string; value?: string; note?: string; link?: string; side?: string; parent?: string; proof?: File | null }): Promise<R> {
  const sb = await supabaseServer();
  if (tool === "pick") return done((await sb.rpc("fact_pick", { p_fact: i.fact, p_use: Boolean(i.use) })).error);
  if (tool === "fix") return done((await sb.rpc("horse_fix_request", { p_animal: i.horse, p_field: i.field, p_value: i.value ?? "", p_note: i.note ?? "", p_link: i.link || null })).error);
  if (tool === "link") return done((await sb.rpc("parent_link", { p_animal: i.horse, p_side: i.side, p_parent: i.parent })).error);
  if (tool === "unclaimed") return done((await sb.rpc("parent_unclaimed_make", { p_animal: i.horse, p_side: i.side })).error);
  const me = await getMe();
  const f = i.proof;
  if (!me || !f || f.size === 0) return { ok: false, error: refusal("HG_PROOF_NEEDED") };
  if (f.size > mbToBytes((await uploadLimits()).fileMb)) return { ok: false, error: "That file is too big." };
  const path = `${me.userId}/claims/${randomUUID()}`;
  const up = await sb.storage.from("records").upload(path, f, { contentType: f.type || "application/octet-stream" });
  if (up.error) return { ok: false, error: "The proof didn't upload. Try again." };
  return done((await sb.rpc("horse_unclaimed_claim", { p_animal: i.horse, p_proof_path: path, p_note: i.note || null })).error);
}
