import { textDenied } from "@core/supabase/api-guard";
import { getMe } from "@core/supabase/server";
import { exportBooks } from "@features/money/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  return exportBooks(req);
}
