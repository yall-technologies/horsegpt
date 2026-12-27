import "server-only";
import { ask } from "./call";

export type Price = { kind: "chore" | "request"; id: string; client_user_id: string | null; cents: number | null };

/** What the barn's chores or requests cost, by id. The database gives prices only to people with money access, and a boarder their own requests. */
export async function barnPrices(barn: string, kind: Price["kind"]): Promise<Map<string, Price>> {
  const { rows } = await ask<Price>("barn_prices", { p_barn: barn });
  return new Map(rows.filter((p) => p.kind === kind).map((p) => [p.id, p]));
}
