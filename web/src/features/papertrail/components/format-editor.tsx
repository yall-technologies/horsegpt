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
  if (!me?.isAdmin) return null;
  const sb = await supabaseServer();
  const { data, error } = await sb
    .from("papertrail_formats")
    .select("code_key, label, format_json, status")
    .order("code_key");
  if (error) {
    return <ErrorState title="Could not load report formats" body="Nothing is lost. Try again in a minute." />;
  }
  const rows = (data ?? []) as FormatRow[];
  return (
    <div className="grid gap-5">
    <Card>
      <h2 className="text-[18px]">Report formats</h2>
      {!rows.length ? (
        <p className="text-muted">No report formats configured yet.</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {rows.map((row) => {
            const keys = Array.isArray(row.format_json?.keys) ? row.format_json.keys.join(", ") : "";
            return (
              <li key={row.code_key}>
                {row.label} ({row.code_key}){keys ? `: ${keys}` : ""}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
    <FormatForm />
    </div>
  );
}
