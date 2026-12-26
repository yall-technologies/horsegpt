import { stockLogFile } from "@features/prodesk/server";
import { textDenied } from "@core/supabase/api-guard";
import { getMe } from "@core/supabase/server";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  return stockLogFile(request, context);
}
