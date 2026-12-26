// The share picture for somebody without an account, once an admin opens the results pages. A run's picture stays for members.
import { openResultsPath } from "@features/results-standings";
import { pictureGet } from "@features/results-standings/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ at: string[] }> }) {
  const { at } = await params;
  const open = openResultsPath(`/results/picture/${at.map(encodeURIComponent).join("/")}`) && (await readLiveFlag("results_public_pages"));
  return open ? pictureGet(at) : textDenied(401, "Sign in first.");
}
