import "server-only";
import { pageBySlug, pageContacts, speaksFor } from "../data/contacts";
import { feedSwitches } from "../data/switches";
import { contactsCsv } from "../domain/csv";

const NOT_FOUND = 404;
const NO_ANSWER = 502;

/** The page's shared contacts as a spreadsheet, for its owner and team admins only. */
export async function contactsFile(_: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const page = await pageBySlug((await params).slug), on = await feedSwitches();
  if (!page || !on.contacts || !on.download || !(await speaksFor(page.id))) return new Response("There is no such list.", { status: NOT_FOUND });
  const list = await pageContacts(page.id);
  if (list.state !== "ok") return new Response("The contacts didn't load. Try again.", { status: NO_ANSWER });
  return new Response(contactsCsv(list.rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${page.slug.replace(/[^a-z0-9-]/gi, "")}-contacts.csv"`, "cache-control": "private, no-store" },
  });
}
