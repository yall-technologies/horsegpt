import "server-only";
import { isKind, isSrc } from "@/lib/data/results-read";
import { allResultsFor } from "@/lib/data/event-pages";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";
import { applyView, readView, viewChoices } from "../domain/line-view";
import { fileNameOf, linesCsv } from "../domain/lines-csv";

const NOT_FOUND = 404;
const NO_ANSWER = 502;

/** One horse's or rider's results as a spreadsheet, with the same filters and order as the page. */
export async function downloadGet(req: Request, { params }: { params: Promise<{ kind: string; src: string; ref: string }> }): Promise<Response> {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  const { kind, src, ref } = await params;
  if (!isKind(kind) || !isSrc(src)) return new Response("There is no such list.", { status: NOT_FOUND });
  const got = await allResultsFor(kind, src, ref);
  if (!got.ok) return new Response("The results didn't load. Try again.", { status: NO_ANSWER });
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const lines = applyView(got.data, readView(q, viewChoices(got.data)));
  const name = (kind === "horse" ? lines.find((l) => l.horse)?.horse : lines.find((l) => l.rider)?.rider) ?? ref;
  return new Response(linesCsv(lines), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${fileNameOf(name)}"`, "cache-control": "private, no-store" },
  });
}
