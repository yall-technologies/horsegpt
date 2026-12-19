import "server-only";
import { canMove } from "../domain/agent-policy";
import { Outcome } from "../domain/agent-engine-shared";
import { getLogRow } from "./get-log-row";
import { move } from "./move";

export async function cancelAction(id: string): Promise<Outcome> {
  const row = await getLogRow(id);
  if (!row || !canMove(row.status, "cancelled")) return { ok: false, message: "This card is already closed." };
  await move(id, "cancelled");
  return { ok: true, message: "Cancelled. Nothing was done." };
}
