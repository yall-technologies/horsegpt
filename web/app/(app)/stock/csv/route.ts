import { stockCsvGet } from "@features/cattle-stock/server";
import { requireApiMember } from "@core/supabase/api-guard";

export async function GET() {
  const { denied } = await requireApiMember();
  return denied ?? stockCsvGet();
}
