import { readProblem } from "@core/data/said-error";
import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { FormatForm } from "./format-form";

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
    return <ErrorState title="Could not load report formats" body={readProblem(error) ?? ""} />;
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
      {me?.isAdmin ? <FormatForm /> : <p className="text-muted">An admin can edit these formats.</p>}
    </Card>
  );
}
