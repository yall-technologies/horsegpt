import "server-only";
import { csvFile, csvText } from "@core/desk/csv";
import { deskPage } from "@core/desk/pages";
import { everyone } from "../data/everyone";
import { crmSwitches } from "../data/switches";
import { nameShown, whatTheyAre } from "../domain/person";
import { phoneShown } from "../domain/phone";
import { stageName } from "../domain/stages";

const NOT_FOUND = 404;
const NO_ANSWER = 502;
const HEADS = ["Name", "Phone", "Email", "What they are", "Stage", "Tags", "Do not contact", "Follow up on", "What to do"];

/** The list as a spreadsheet, for somebody who runs the page. Holds only what the list itself hands back. */
export async function crmFile(request: Request): Promise<Response> {
  const asked = new URL(request.url).searchParams.get("page") ?? undefined;
  const [{ page }, on] = await Promise.all([deskPage(asked), crmSwitches()]);
  if (!page || !on.download) return new Response("There is no such list.", { status: NOT_FOUND });
  const list = await everyone(page.id);
  if (list.state !== "ok") return new Response("The list didn't load. Try again.", { status: NO_ANSWER });
  const rows = list.rows.map((p) => [nameShown(p.name), p.phone ? phoneShown(p.phone) : "", p.email, whatTheyAre(p), stageName(p.stage), p.tags.join(", "), p.do_not_contact ? "Yes" : "", p.next_on, p.next_what]);
  return csvFile(`${page.slug}-contact-list`, csvText(HEADS, rows));
}
