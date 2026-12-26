"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

/** The member says their problem is solved. Writing back opens the same message again. */
export async function closeMyTicket(id: string): Promise<{ ok: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("support_ticket_close", { p_ticket: id });
  if (error) return { ok: false };
  revalidatePath("/support");
  revalidatePath(`/support/${id}`);
  return { ok: true };
}
