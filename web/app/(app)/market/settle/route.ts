import { getMe } from "@core/supabase/server";
import { settleOrderRoute } from "@features/marketplace/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Sign in to settle." }, { status: 401 });
  return settleOrderRoute(req);
}
