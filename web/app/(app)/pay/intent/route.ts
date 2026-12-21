import { getMe } from "@core/supabase/server";
import { payIntentRoute } from "@features/plans-billing/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return Response.json({ error: "Sign in to pay." }, { status: 401 });
  return payIntentRoute(req);
}
