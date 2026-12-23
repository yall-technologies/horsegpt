import { Button, EmptyState, PageHeader } from "@core/ui";
import { followEntity } from "../actions/follow-entity";
import { loadFollowChoices } from "../services/load-follow-choices";

export async function FollowPage() {
  const choices = await loadFollowChoices();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Follow a page" />
      {choices.length === 0 ? <EmptyState title="No pages to follow yet" body="Public pages for people, barns and horses show here." /> : (
        <form action={followEntity} className="grid gap-3">
          <label htmlFor="target_uuid">Page</label>
          <select id="target_uuid" name="target_uuid" required className="input min-h-12">
            {choices.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <label htmlFor="target_kind">Kind</label>
          <select id="target_kind" name="target_kind" className="input min-h-12">
            <option value="person">Personal profile</option>
            <option value="group">Group</option>
            <option value="business">Business or farm</option>
            <option value="horse">Horse or animal</option>
          </select>
          <label htmlFor="owner_crm_id">Whose horse is it?</label>
          <select id="owner_crm_id" name="owner_crm_id" className="input min-h-12">
            <option value="">Same as the page</option>
            {choices.filter((c) => c.owner_id).map((c) => <option key={`o-${c.id}`} value={c.owner_id ?? ""}>{c.title}</option>)}
          </select>
          <label className="flex min-h-12 items-start gap-2">
            <input type="checkbox" name="subscribe" value="1" />
            <span>Also share my contact details with this page and its team. Leave this off and they stay hidden.</span>
          </label>
          <label className="flex min-h-12 items-start gap-2">
            <input type="checkbox" name="sms_tx" value="1" />
            <span>Yes, send me texts from this page.</span>
          </label>
          <label className="flex min-h-12 items-start gap-2">
            <input type="checkbox" name="email_ok" value="1" />
            <span>Yes, send me email from this page.</span>
          </label>
          <Button type="submit" variant="primary">Follow</Button>
        </form>
      )}
    </div>
  );
}
