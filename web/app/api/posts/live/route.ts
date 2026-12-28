import { requireApiMember } from "@core/supabase/api-guard";
import { liveRoute } from "@features/social-feed/server";

export const maxDuration = 30;
export async function POST(req: Request) {
  const { denied } = await requireApiMember();
  return denied ?? liveRoute(req);
}
