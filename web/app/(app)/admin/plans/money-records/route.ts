import { requireApiAdmin } from "@core/supabase/api-guard";
import { adminMoneyRecords } from "@features/admin-support/server";

// A year of money records as a file: /admin/plans/money-records?year=YYYY. Admins only.
export async function GET(req: Request) {
  const gate = await requireApiAdmin();
  return gate.denied ?? adminMoneyRecords(Number(new URL(req.url).searchParams.get("year")));
}
