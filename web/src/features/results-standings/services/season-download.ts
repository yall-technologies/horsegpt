import "server-only";
import { myMarks } from "../data/members";
import { myLists } from "../data/my-lists";
import { linesCsv } from "../domain/lines-csv";
import { runKey, runName } from "../domain/run-key";

const NO_ANSWER = 502;
const CENTS = 100;

/** Every published run on the pages I claimed as a spreadsheet, with the entry fees I wrote down beside them. The route checks who is asking. */
export async function seasonDownload(): Promise<Response> {
  const [mine, marks] = await Promise.all([myLists(), myMarks()]);
  if (mine.state === "error" || !marks) return new Response("Your runs didn't load. Try again.", { status: NO_ANSWER });
  const fees = new Map(marks.filter((m) => m.entry_fee_cents != null).map((m) => [m.run_key, m.entry_fee_cents! / CENTS]));
  const csv = linesCsv(mine.lines, (l) => { const n = runName(l as Parameters<typeof runName>[0]); return n ? fees.get(runKey(n)) ?? null : null; });
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="my-runs-and-fees.csv"', "cache-control": "private, no-store" } });
}
