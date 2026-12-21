import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { saveFormatAction } from "../actions/save-format";

type FormatRow = {
  code_key: string;
  label: string;
  format_json?: { keys?: string[] } | null;
  status: string;
};

export async function FormatEditor() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data, error } = await sb
    .from("papertrail_formats")
    .select("code_key, label, format_json, status")
    .order("code_key");
  if (error) {
    return <ErrorState title="Could not load report formats" body={error.message} />;
  }
  const rows = (data ?? []) as FormatRow[];
  return (
    <Card>
      <p>Report formats</p>
      {!rows.length ? (
        <p className="text-muted">No report formats configured yet.</p>
      ) : (
        <ul>
          {rows.map((row) => {
            const keys = Array.isArray(row.format_json?.keys) ? row.format_json.keys.join(", ") : "";
            return (
              <li key={row.code_key}>
                {row.label} ({row.code_key}){keys ? ` — ${keys}` : ""}
              </li>
            );
          })}
        </ul>
      )}
      {me?.isAdmin ? (
        <form action={saveFormatAction} className="mt-3 grid gap-2">
          <label className="grid gap-1">Code key<input className="input min-h-12" name="code" required /></label>
          <label className="grid gap-1">Label<input className="input min-h-12" name="label" required /></label>
          <label className="grid gap-1">
            Field keys (comma-separated)
            <input className="input min-h-12" name="keys" placeholder="registered_name, reg_no, sire, dam" />
          </label>
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save format</button>
        </form>
      ) : <p className="text-muted">An admin can edit these formats.</p>}
    </Card>
  );
}
