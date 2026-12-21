import { EmptyState, EntityShell, PageHeader } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";

export async function FamilyPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("safety_guardian_controls").select("id, minor_id, dm_locked, live_locked, follow_locked")
    .eq("guardian_id", me?.userId ?? "");
  const rows = (data ?? []) as { id: string; minor_id: string; dm_locked: boolean; live_locked: boolean }[];
  const { data: kids } = await sb.rpc("my_children");
  const children = (kids ?? []) as { child_id: string; first_name: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Parent and guardian controls" sub="Lock messages and Live for a linked minor. Blocks and reports stay in Safety." />
      {me ? <EntityShell entityType="household_family" entityUuid={me.userId} title={me.firstName} role="Owner" claimed /> : null}
      {rows.length === 0 && children.length === 0 ? <EmptyState title="No linked minors" body="Linked child accounts show here." /> : (
        <ul className="grid gap-2">
          {children.map((c) => (
            <li key={c.child_id}>
              <EntityShell entityType="person" entityUuid={c.child_id} title={c.first_name} role="Rider" claimed />
            </li>
          ))}
          {rows.map((r) => (
            <li key={r.id} className="rounded-[16px] border border-line bg-card p-4">
              Messages {r.dm_locked ? "locked" : "open"} · Live {r.live_locked ? "locked" : "open"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
