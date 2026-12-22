import { EmptyState, PageHeader, ReportBlock } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function LivePage() {
  const sb = await supabaseServer();
  const { data } = await sb.from("corral_live_rooms").select("id, title, status").order("created_at", { ascending: false });
  const rows = (data ?? []) as { id: string; title: string; status: string }[];
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="Live and Meet" sub="Eighteen plus only. Report and block stay on every room." />
      {rows.length === 0 ? <EmptyState title="No live rooms" body="Live rooms open here for members 18 and older." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-[16px] border border-line bg-card p-4">
              <p className="font-semibold">{r.title}</p>
              <p className="text-muted">{r.status}</p>
              <ReportBlock targetHref={`/corral/live#${r.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
