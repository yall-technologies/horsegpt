import { SIGN_IN_FIRST, textDenied } from "@core/supabase/api-guard";
import { getMe } from "@core/supabase/server";
import { sheetProblemsGet } from "@features/producer-office/server";

export async function GET(req: Request, at: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return textDenied(401, SIGN_IN_FIRST);
  return sheetProblemsGet(req, at);
}
