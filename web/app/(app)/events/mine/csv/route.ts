import { requireApiMember } from "@core/supabase/api-guard";
import { myEntriesCsvGet } from "@features/events-entries/server";

export async function GET() {
  const { denied } = await requireApiMember();
  return denied ?? myEntriesCsvGet();
}
