import { getMe } from "@core/supabase/server";
import { walletReverseRoute } from "@features/plans-billing/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Sign in to reverse." }, { status: 401 });
  if (!me.isAdmin) return Response.json({ error: "Only an admin can reverse." }, { status: 403 });
  return walletReverseRoute(req);
}
