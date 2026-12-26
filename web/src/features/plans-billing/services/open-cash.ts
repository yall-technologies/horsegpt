import "server-only";
import { cache } from "react";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { CashOpen } from "../domain/cash-types";
import { refreshBalance } from "./refresh-balance";

/** The member's wallet with the rules that apply right now. `off` means the whole wallet is switched off in Admin. */
export const openCash = cache(async (): Promise<{ cash: CashOpen | null; off: boolean }> => {
  const me = await getMe();
  if (me) await refreshBalance(me.userId);
  const { data, error } = await (await supabaseServer()).rpc("cash_open");
  return { cash: (data as CashOpen | null) ?? null, off: error?.message.includes("HG_CASH_OFF") === true };
});
