import { requireApiMember } from "@core/supabase/api-guard";
import { contactsFile } from "@features/social-feed/server";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { denied } = await requireApiMember();
  return denied ?? contactsFile(req, ctx);
}
