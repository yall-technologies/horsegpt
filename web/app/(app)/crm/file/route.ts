import { crmFile } from "@features/crm/server";
import { textDenied } from "@core/supabase/api-guard";
import { getMe } from "@core/supabase/server";

export async function GET(request: Request) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  return crmFile(request);
}
