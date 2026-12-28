import "server-only";
import { getMe } from "@core/supabase/server";
import { entriesCsv, fileName } from "../domain/made-csv";
import { isMadeId } from "../domain/made-id";
import { allMadeEntries } from "./made-entries";
import { myMadeData } from "./my-made-data";
import { openMadeApp } from "./open-made-app";

const NO_STORE = "private, no-store";
const plain = (words: string, status: number) => new Response(words, { status, headers: { "Cache-Control": NO_STORE } });

/** The member's own entries in one made app, as CSV or JSON. Works after the app was taken away. */
export async function madeAppExportGet(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return plain("Sign in first.", 401);
  const { id } = await params;
  if (!isMadeId(id)) return plain("Not found.", 404);
  const [app, entries] = await Promise.all([openMadeApp(id), allMadeEntries(id)]);
  if (entries.state !== "ok") return plain("We couldn't get your entries. Try again in a minute.", 500);
  if (!app && !entries.rows.length) return plain("Not found.", 404);
  const name = app?.name ?? (await myMadeData()).rows.find((d) => d.id === id)?.name ?? "";
  const json = new URL(request.url).searchParams.get("format") === "json";
  const body = json
    ? JSON.stringify({ app: name, entries: entries.rows.map((e) => ({ saved_at: e.created_at, changed_at: e.updated_at, answers: e.data })) }, null, 2)
    : `\ufeff${entriesCsv(app?.blocks ?? [], entries.rows)}`;
  return new Response(body, {
    headers: {
      "Content-Type": `${json ? "application/json" : "text/csv"}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${fileName(name, json ? "json" : "csv")}"`,
      "Cache-Control": NO_STORE,
    },
  });
}
