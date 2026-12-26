import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { myRecord } from "../data/my-entries";
import { runsCsv } from "../domain/season";

const CENTS = 100;
const file = (body: string, type: string, name: string) => new NextResponse(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });
const signIn = () => NextResponse.json({ error: "Sign in first." }, { status: 401 });

/** Every entry the member has, as a spreadsheet file. */
export async function myEntriesCsvGet() {
  if (!(await getMe())) return signIn();
  const r = await myRecord();
  return r.failed ? new NextResponse("Try again in a minute.", { status: 503 }) : file(runsCsv(r.runs, CENTS), "text/csv", "my-entries.csv");
}
