import "server-only";
import { requireApiAdmin, textDenied } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";
import { taxFile, type TaxLine } from "../domain/tax-file";
import { taxYears } from "../domain/tax-years";

const SIGNED_OUT = 401;
const NOT_ADMIN = 403;

/** Downloads one year's 1099-NEC lines. Admins only; the database logs every download. */
export async function adminTaxFile(req: Request) {
  const gate = await requireApiAdmin();
  if (gate.denied) return gate.denied.status === SIGNED_OUT ? textDenied(SIGNED_OUT, "Sign in first.") : textDenied(NOT_ADMIN, "Not allowed");
  const year = Number(new URL(req.url).searchParams.get("year"));
  if (!taxYears(new Date()).includes(year)) return new Response("Pick a tax year from the Plans page.", { status: 400 });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_1099_file", { p_year: year });
  if (error) return new Response("The tax file couldn't be made. Try again.", { status: 500 });
  return new Response(taxFile((data ?? []) as TaxLine[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="horsegpt-1099-nec-${year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
