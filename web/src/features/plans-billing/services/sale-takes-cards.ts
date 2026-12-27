import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** What is sold: an event ticket, a paid course or video, a creator's membership (the creator's id), or a gift to a fundraiser. */
export type SaleKind = "ticket" | "course" | "video" | "creator" | "gift";

/** Can this be paid by card? While seller sign-up is on, only if Stripe has cleared the person selling it. A failed read means no card. */
export async function saleTakesCards(kind: SaleKind, id: string): Promise<boolean> {
  const { data } = await (await supabaseServer()).rpc("sale_takes_cards", { p_kind: kind, p_id: id });
  return data === true;
}
