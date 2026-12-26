// A horse's or rider's results as a spreadsheet: /results/download/horse/barrel/<ref>
import { downloadGet } from "@features/results-standings/server";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ kind: string; src: string; ref: string }> }) {
  return (await getMe()) ? downloadGet(req, ctx) : textDenied(401, "Sign in first.");
}
