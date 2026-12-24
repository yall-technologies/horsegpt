import { requireApiMember } from "@core/supabase/api-guard";
import { planChangeRoute } from "@features/plans-billing/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? planChangeRoute(req);
}
