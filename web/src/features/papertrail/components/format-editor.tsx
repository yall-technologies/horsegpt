import { Card } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { getMe } from "@core/supabase/server";
import { saveFormatAction } from "../actions/save-format";

export async function FormatEditor() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("papertrail_formats").select("code_key, label, status").order("code_key");
  const rows = (data ?? []) as { code_key: string; label: string; status: string }[];
  return (
    <Card>
      <p>Report formats</p>
      <ul>{rows.map((row) => <li key={row.code_key}>{row.label} ({row.code_key})</li>)}</ul>
      {me?.isAdmin ? (
        <form action={saveFormatAction} className="mt-3 grid gap-2">
          <label className="grid gap-1">Code key<input className="input min-h-12" name="code" required /></label>
          <label className="grid gap-1">Label<input className="input min-h-12" name="label" required /></label>
          <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save format</button>
        </form>
      ) : <p className="text-muted">An admin can edit these formats.</p>}
    </Card>
  );
}
