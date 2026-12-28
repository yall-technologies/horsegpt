"use server";
import { revalidatePath } from "next/cache";
import { adminGate } from "../services/admin-gate";
import { runWrite, type Written } from "../services/run-write";
import { UUID, str } from "../domain/form";

const NAME_MAX = 160;
const URL_MAX = 1000;
const ASSOCIATION_MAX = 80;
const RULE_MAX = 1000;
const PROOF_MAX = 2000;
const FEE_MAX_CENTS = 1_000_000;
const AD_FEE_MIN = 6;
const AD_FEE_MAX = 10;

/** Saves an event's video. It can only be on when the event's permission is written down. */
export async function saveSourceAction(f: FormData): Promise<Written<string>> {
  const gate = await adminGate(f);
  if (!gate.ok) return gate;
  const id = str(f, "id"), event_name = str(f, "event_name", NAME_MAX), stream_url = str(f, "stream_url", URL_MAX), proof = str(f, "permission_proof", PROOF_MAX);
  if (id && !UUID.test(id)) return { ok: false, error: "That event video is gone. Reload the page." };
  if (!event_name) return { ok: false, error: "Write the event's name." };
  if (!/^https:\/\/\S+$/.test(stream_url)) return { ok: false, error: "The video's address has to start with https://." };
  const enabled = f.get("enabled") === "on";
  if (enabled && !proof) return { ok: false, error: "Write down the event's permission before turning it on." };
  // An empty box means "use the app's setting".
  const num = (k: string, scale = 1) => (str(f, k) ? Math.round(Number(str(f, k)) * scale) : null);
  const fee = num("claim_fee", 100), ad = num("ad_fee_percent"), share = num("ad_member_percent");
  const inside = (n: number | null, min: number, max: number) => n === null || (n >= min && n <= max);
  if (!inside(fee, 0, FEE_MAX_CENTS) || !inside(ad, AD_FEE_MIN, AD_FEE_MAX) || !inside(share, 0, 100)) {
    return { ok: false, error: `The fee is 0 or more, our part of ads is ${AD_FEE_MIN} to ${AD_FEE_MAX} percent, and the rider's part is 0 to 100 percent.` };
  }
  const r = await runWrite<string>("admin_video_source_save", {
    p_id: id || null,
    p: { event_name, stream_url, association: str(f, "association", ASSOCIATION_MAX), filming_rule: str(f, "filming_rule", RULE_MAX), permission_proof: proof,
      claim_fee_cents: fee, ad_fee_percent: ad, ad_member_percent: share, enabled },
    p_reason: gate.reason,
  });
  if (r.ok) revalidatePath("/admin/video");
  return r;
}
