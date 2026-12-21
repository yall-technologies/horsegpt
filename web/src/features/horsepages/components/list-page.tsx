import { Button, EmptyState, EntityShell, PageHeader } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";
import { publishPage } from "../actions/publish-page";

export async function ListPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("horsepages_listings").select("id, entity_uuid, title, kind, claim_status")
    .eq("owner_id", me?.userId ?? "");
  const rows = (data ?? []) as { id: string; entity_uuid: string; title: string; kind: string; claim_status: string }[];
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      <PageHeader title="List a HorsePage" sub="Business and ranch pages are public by default. You can hide yours later." />
      <form action={publishPage} className="grid gap-3">
        <label htmlFor="title">Page name</label>
        <input id="title" name="title" required className="input min-h-12" />
        <label htmlFor="kind">Kind</label>
        <select id="kind" name="kind" className="input min-h-12">
          <option value="business">Business</option>
          <option value="ranch">Ranch</option>
          <option value="person">Person</option>
          <option value="horse">Horse</option>
        </select>
        <label htmlFor="town">Town</label>
        <input id="town" name="town" className="input min-h-12" />
        <Button type="submit" variant="primary">Publish HorsePage</Button>
      </form>
      {rows.length === 0 ? <EmptyState title="No HorsePages yet" body="Publish a page to show it in the directory." /> : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <EntityShell entityType={r.kind === "horse" ? "animal" : "organization"} entityUuid={r.entity_uuid} title={r.title} role={r.kind === "horse" ? "Horse" : "Producer"} claimed={r.claim_status === "claimed"} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
