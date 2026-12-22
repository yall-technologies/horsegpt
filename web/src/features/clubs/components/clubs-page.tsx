import { EmptyState, EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function ClubsPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from("club_barns").select("id, title, visibility");
  const rows = (data ?? []) as { id: string; title: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="ClubBarn" sub="Club pages for barns, youth groups and breed clubs." />
      {rows.length === 0 ? <EmptyState title="No clubs yet" body="Club pages show here when a barn opens one." /> : (
        <ul className="grid gap-2">
          {rows.map((c) => (
            <li key={c.id} className="grid gap-2">
              <EntityShell entityType="organization" entityUuid={c.id} title={c.title} role="Producer" claimed />
              <ReportBlock targetHref={`/clubs#${c.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
