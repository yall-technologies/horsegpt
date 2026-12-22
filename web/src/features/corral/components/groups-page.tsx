import { EmptyState, PageHeader, ReportBlock } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function GroupsPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from("corral_groups").select("id, title, visibility").order("created_at", { ascending: false });
  const rows = (data ?? []) as { id: string; title: string; visibility: string }[];
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="Corral groups" sub="Join a barn group and keep the thread in one place." />
      {rows.length === 0 ? <EmptyState title="No groups yet" body="Groups show here when a barn opens one." /> : (
        <ul className="grid gap-2">
          {rows.map((g) => (
            <li key={g.id} className="rounded-[16px] border border-line bg-card p-4">
              <p className="font-semibold">{g.title}</p>
              <ReportBlock targetHref={`/corral/groups#${g.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
