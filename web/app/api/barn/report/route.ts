import { requireApiMember } from "@core/supabase/api-guard";
import { reportRoute } from "@features/barn-manager/server";

export async function GET(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? reportRoute(req);
}
