import { eventStamp } from "@/lib/data/event-stamp";
import { eventAnswer } from "@/lib/event-api";
import { requireApiMember } from "@core/supabase/api-guard";

// GET: two short marks, "page.board", that change when the event's page or its live board does. Phones ask this before reading more.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { denied } = await requireApiMember();
  return denied ?? eventAnswer(params, eventStamp);
}
