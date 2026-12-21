import { EmptyState, PageHeader } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";

export async function FamilyPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("safety_guardian_controls").select("id, minor_id, dm_locked, live_locked, follow_locked")
    .eq("guardian_id", me?.userId ?? "");
  const rows = (data ?? []) as { id: string; minor_id: string; dm_locked: boolean; live_locked: boolean }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Parent and guardian controls" sub="Lock messages and Live for a linked minor. Blocks and reports stay in Safety." />
      {rows.length === 0 ? <EmptyState title="No linked minors" body="Linked child accounts show here." /> : (
        <ul className="grid gap-2">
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
