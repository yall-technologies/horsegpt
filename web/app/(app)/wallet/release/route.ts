import { getMe } from "@core/supabase/server";
import { walletReleaseRoute } from "@features/plans-billing/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Sign in to release." }, { status: 401 });
  return walletReleaseRoute(req);
}
