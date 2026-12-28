import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "@core/desk/call";
import type { Move, Stock } from "../domain/types";

export const proStock = (page: string) => ask<Stock>("pro_stock_list", { p_page: page });

/** Which page an item belongs to, when the signed-in member runs it. */
export async function stockPage(id: string): Promise<string | null> {
  const { sb } = await db();
  return (await loadRows<{ page_id: string }>(sb.from("pro_stock").select("page_id").eq("id", id).limit(1))).rows[0]?.page_id ?? null;
}

/** An item's log, newest first, with who wrote each line. */
export async function stockLog(stock: string) {
  const { sb } = await db();
  const log = await loadRows<Move>(sb.from("pro_stock_moves").select("id,item,qty,why,horse_name,witness,note,left_after,by_user,at").eq("stock_id", stock).order("at", { ascending: false }));
  const who = [...new Set(log.rows.flatMap((m) => m.by_user ?? []))];
  const names = new Map(await Promise.all(who.map(async (u): Promise<[string, string]> => {
    const { data } = await sb.rpc("display_name_safe", { p_user: u });
    return [u, typeof data === "string" ? data : ""];
  })));
  return { ...log, rows: log.rows.map((m) => ({ ...m, who: (m.by_user && names.get(m.by_user)) || "Someone who has left" })) };
}
