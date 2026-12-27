import "server-only";
import { db } from "@core/data/db";

const BUCKET = "records";
/** Takes removed photos out of the member's own folder. Somebody else's file stays with them. */
export async function dropFiles(paths: string[]): Promise<void> {
  const { sb, userId } = await db();
  const mine = paths.filter((p) => userId !== null && p.startsWith(`${userId}/`));
  if (mine.length) await sb.storage.from(BUCKET).remove(mine);
}
