// The picture to share for a run, horse, rider or show: /results/picture/horse/barrel/<ref>
// Somebody without an account gets one once an admin opens the results pages, and never a run's.
import { openResultsPath } from "@features/results-standings";
import { pictureGet } from "@features/results-standings/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ at: string[] }> }) {
  const open = openResultsPath(new URL(req.url).pathname) !== null && (await readLiveFlag("results_public_pages"));
  return open || (await getMe()) ? pictureGet((await params).at) : textDenied(401, "Sign in first.");
}
