import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { saleAnswers } from "./page-people-more";
import { animalIdOf, type PageRef } from "./page-people-shared";

/** Is a sale of this horse waiting for the signed-in co-owner and nobody else? Then leaving the horse lets it go through. */
export async function saleWaitsOnlyForMe(page: PageRef): Promise<boolean> {
  if (page.kind !== "animal") return false;
  const [me, a] = await Promise.all([getMe(), animalIdOf(page.ref)]);
  if (!me || !a.id) return false;
  const sb = await supabaseServer();
  const sales = await loadRows<{ id: string }>(sb.from("animal_transfers").select("id").eq("animal_id", a.id).eq("status", "pending").not("buyer_yes_at", "is", null).limit(5));
  const waiting = (await saleAnswers(sales.rows.map((s) => s.id))).filter((s) => !s.said_yes);
  return sales.rows.some(({ id }) => {
    const left = waiting.filter((s) => s.sale === id);
    return left.length > 0 && left.every((s) => s.signer === me.userId);
  });
}
