import "server-only";
import { UNSURE, WORKING, type LogRow, type Outcome } from "../domain/agent-engine-shared";
import { move } from "./move";

const MS_PER_MINUTE = 60_000;
/** Longer than any request here may run (vercel.json and the routes' maxDuration), so by then the first tap has ended one way or the other. */
const STILL_WORKING_MINUTES = 15;

/** What to say on a card that was tapped before and never finished. Once the first tap must have ended, the card is closed so the member can ask again. */
export async function tappedBefore(row: LogRow): Promise<Outcome | null> {
  if (!row.decided_at) return null;
  if (Date.now() - Date.parse(row.decided_at) < STILL_WORKING_MINUTES * MS_PER_MINUTE) return { ok: false, message: WORKING };
  await move(row.id, "failed", { error: UNSURE });
  return { ok: false, message: UNSURE };
}
