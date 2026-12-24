import { liveNow } from "@/lib/data/event-board";
import { eventAnswer } from "@/lib/event-api";
import { requireApiMember } from "@core/supabase/api-guard";

// GET: only what changes while a show runs: the arena, the office's updates and the boards.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { denied } = await requireApiMember();
  return denied ?? eventAnswer(params, liveNow);
}
