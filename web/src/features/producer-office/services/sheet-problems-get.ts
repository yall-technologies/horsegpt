import "server-only";
import { problemsCsv } from "../domain/sheet-words";
import { divisionChecks, oneSheet, sheetRows } from "../data/sheet-read";
import { csvReply } from "./csv-reply";
import { plainReply } from "./plain-reply";

/** The rows of one sheet that need a fix, as a spreadsheet file. */
export async function sheetProblemsGet(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sheet, failed } = await oneSheet(id);
  if (failed) return plainReply("Try again in a minute.", 503);
  if (!sheet) return plainReply("That sheet wasn't found.", 404);
  const [rows, checks] = await Promise.all([sheetRows(id), divisionChecks(id)]);
  if (rows.failed || checks.failed) return plainReply("Try again in a minute.", 503);
  return csvReply(problemsCsv(rows.rows, checks.rows), "rows-to-fix.csv");
}
