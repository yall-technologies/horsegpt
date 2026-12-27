import { requireApiMember } from "@core/supabase/api-guard";
import { fileRoute } from "@features/barn-manager/server";

export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? fileRoute(req);
}
