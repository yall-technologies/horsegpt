import "server-only";
import { NextResponse } from "next/server";
import { problemsCsv } from "../domain/sheet-words";
import { divisionChecks, oneSheet, sheetRows } from "../data/sheet-read";

const NOT_FOUND = 404;
const BUSY = 503;

/** The rows of one sheet that need a fix, as a spreadsheet file. */
export async function sheetProblemsGet(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sheet, failed } = await oneSheet(id);
  if (failed) return new NextResponse("Try again in a minute.", { status: BUSY });
  if (!sheet) return new NextResponse("That sheet wasn't found.", { status: NOT_FOUND });
  const [rows, checks] = await Promise.all([sheetRows(id), divisionChecks(id)]);
  if (rows.failed || checks.failed) return new NextResponse("Try again in a minute.", { status: BUSY });
  return new NextResponse(problemsCsv(rows.rows, checks.rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="rows-to-fix.csv"`, "Cache-Control": "private, no-store" },
  });
}
