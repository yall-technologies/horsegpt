import { requireApiMember } from "@core/supabase/api-guard";
import { mapRoute } from "@features/social-feed/server";

export async function GET(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? mapRoute(req);
}
