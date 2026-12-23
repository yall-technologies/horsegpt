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
      <PageHeader title="Download my followers" sub="Phones and emails stay hidden until that person says yes." />
      {rows.length === 0 ? <EmptyState title="No audience yet" body="Your followers show here by name." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-[16px] bg-card p-4">{r.display_name} · {r.follow_state}</li>
          ))}
        </ul>
      )}
      <p className="text-center text-[15px] text-muted">{open.length === 0 ? "Our team has to approve each download first." : `${open.length} approved ${open.length === 1 ? "download" : "downloads"} ready.`}</p>
    </div>
  );
}
