// My published runs with my entry fees as a spreadsheet: /results/season/download
import { seasonDownload } from "@features/results-standings/server";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  return (await getMe()) ? seasonDownload() : textDenied(401, "Sign in first.");
}
