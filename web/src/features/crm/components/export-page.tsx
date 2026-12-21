import { EmptyState, PageHeader } from "@core/ui";
import { loadExportRows } from "../services/load-export-rows";
import { supabaseServer, getMe } from "@core/supabase/server";

export async function ExportPage() {
  const me = await getMe();
  const rows = await loadExportRows();
  const sb = await supabaseServer();
  const { data: tokens } = await sb.from("crm_export_tokens").select("id, expires_at, used_at").eq("issued_to", me?.userId ?? "");
  const open = ((tokens ?? []) as { id: string; expires_at: string; used_at: string | null }[]).filter((t) => !t.used_at);
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="Audience export" sub="CSV export needs a signed DPA, a single-use token, and canary watermark rows. Phone and email stay locked until consent is logged." />
      {rows.length === 0 ? <EmptyState title="No audience yet" body="Followers who subscribe show here by name only." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-[16px] border border-line bg-card p-4">{r.display_name} · {r.follow_state}</li>
          ))}
        </ul>
      )}
      <p>{open.length === 0 ? "No unused export token is on file." : `${open.length} unused export token ready.`}</p>
    </div>
  );
}
