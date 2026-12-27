import { EmptyState, PageHeader, ButtonLink } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";
import { PushToggle } from "@features/app-shell";
import { phoneAlertsOn } from "@features/app-shell/server";

export async function CrmHomePage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [{ data }, phones] = await Promise.all([
    sb.from("crm_follows").select("id, target_uuid, target_kind, follow_state").eq("follower_id", me?.userId ?? ""),
    phoneAlertsOn(),
  ]);
  const rows = (data ?? []) as { id: string; target_uuid: string; target_kind: string; follow_state: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Follow to CRM" sub="Follow a person, group, barn or horse. Horse follows roll up to the owner CRM."
        action={<ButtonLink href="/people" variant="primary">Follow</ButtonLink>} />
      {phones && <PushToggle />}
      {rows.length === 0 ? <EmptyState title="No follows yet" body="Follow a page to open the subscribe sheet." /> : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-[16px] border border-line bg-card p-4">
              {r.target_kind} · {r.follow_state}
            </li>
          ))}
        </ul>
      )}
      <ButtonLink href="/feed/contacts">Follower contacts</ButtonLink>
    </div>
  );
}
