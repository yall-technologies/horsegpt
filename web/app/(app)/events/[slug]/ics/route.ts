import { requireApiMember } from "@core/supabase/api-guard";
import { eventIcsGet } from "@features/events-entries/server";

export async function GET(_: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { denied } = await requireApiMember();
  return denied ?? eventIcsGet(ctx.params);
}
