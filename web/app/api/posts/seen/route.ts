import { requireApiMember } from "@core/supabase/api-guard";
import { seenRoute } from "@features/social-feed/server";

export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? seenRoute(req);
}
