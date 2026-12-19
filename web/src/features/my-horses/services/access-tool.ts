import "server-only";
import { supabaseServer } from "@core/supabase/server";

const REFUSALS: [RegExp, string][] = [
  [/HG_NOT_OWNER/, "Only the owner can do that."], [/HG_BAD_PERSON/, "We couldn't find that member. Check their @name."],
  [/HG_BAD_PRESET/, "Pick who they are."], [/HG_BAD_LEVEL/, "Pick what they can do."], [/HG_BAD_END/, "The end date has passed."],
  [/HG_BAD_DAYS/, "Pick a shorter time."], [/HG_OFF/, "Lending cards is off right now."], [/HG_FROZEN/, "This horse's people are frozen while a dispute is open."],
];
const refusal = (m: string) => REFUSALS.find(([re]) => re.test(m))?.[1] ?? "That didn't save. Try again.";

type In = { horse: string; who?: string; preset?: string; level?: string | null; end?: string | null; label?: string | null;
  days?: number | null; shows?: string[]; phone?: string | null; notes?: string | null; card?: string };

// Share and lend writes (S12): give a member access from a preset, lend the horse's card, end a lent card.
export async function accessTool(tool: "give" | "lend" | "end", i: In): Promise<{ ok: true; token?: string } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  let who: string | null = null;
  if (i.who) {
    const { data } = await sb.rpc("shares_holder_find", { p_words: i.who });
    const hit = ((data ?? []) as { kind: string; id: string }[])[0];
    if (!hit || hit.kind !== "member") return { ok: false, error: refusal("HG_BAD_PERSON") };
    who = hit.id;
  }
  if (tool === "give") {
    if (!who) return { ok: false, error: refusal("HG_BAD_PERSON") };
    const r = await sb.rpc("access_give", { p_animal: i.horse, p_user: who, p_preset: i.preset ?? "", p_level: i.level ?? null, p_end: i.end || null });
    return r.error ? { ok: false, error: refusal(r.error.message) } : { ok: true };
  }
  if (tool === "end") {
    const r = await sb.rpc("lent_card_end", { p_card: i.card ?? "" });
    return r.error ? { ok: false, error: refusal(r.error.message) } : { ok: true };
  }
  const r = await sb.rpc("lent_card_make", { p_animal: i.horse, p_to_user: who, p_to_label: i.label ?? null, p_days: i.days ?? null,
    p_shows: i.shows ?? [], p_contact_phone: i.phone ?? null, p_notes: i.notes ?? null });
  return r.error ? { ok: false, error: refusal(r.error.message) } : { ok: true, token: (r.data as { token: string }).token };
}
