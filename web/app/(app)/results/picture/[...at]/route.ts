// The picture to share for a run, horse, rider or show: /results/picture/horse/barrel/<ref>
import { pictureGet } from "@features/results-standings/server";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ at: string[] }> }) {
  return (await getMe()) ? pictureGet((await params).at) : textDenied(401, "Sign in first.");
}
