import "server-only";
import { canMove } from "../domain/agent-policy";
import type { Outcome } from "../domain/agent-engine-shared";
import { claim } from "./claim";
import { getLogRow } from "./get-log-row";
import { tappedBefore } from "./tapped-before";

export async function cancelAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row || !canMove(row.status, "cancelled")) return { ok: false, message: "This card is already closed." };
  const taken = (await tappedBefore(row)) ?? (await claim(id, { status: "cancelled" }));
  return taken ?? { ok: true, message: "Cancelled. Nothing was done." };
}
