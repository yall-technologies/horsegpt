import { requireApiMember } from "@core/supabase/api-guard";
import { addRunVideo, runToFilm } from "@features/results-standings/server";
import { postRoute } from "@features/social-feed/server";

export const maxDuration = 60;
export async function POST(req: Request) {
  const { me, denied } = await requireApiMember();
  return denied ?? postRoute(req, me.userId, { find: runToFilm, add: addRunVideo });
}
