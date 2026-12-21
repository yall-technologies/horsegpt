import { EmptyState, EntityShell, PageHeader } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function MinorsPage() {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("guardian_my_teens");
  const rows = (data ?? []) as { user_id: string; display_name: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Minors safety" sub="Riders under 18 show by name only. Live and Meet stay 18 plus. A parent manages under-13 accounts." />
      {rows.length === 0 ? <EmptyState title="No linked teens" body="Teen accounts linked to you show here by name only." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.user_id}>
              <EntityShell entityType="person" entityUuid={r.user_id} title={r.display_name} role="Rider" claimed />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
