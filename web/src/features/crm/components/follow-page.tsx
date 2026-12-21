import { Button, PageHeader } from "@core/ui";
import { followEntity } from "../actions/follow-entity";

export function FollowPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Follow and subscribe" sub="Follow equals subscribe only after you confirm. Team sharing is disclosed. Texts need a second yes." />
      <form action={followEntity} className="grid gap-3">
        <label htmlFor="target_uuid">Page id</label>
        <input id="target_uuid" name="target_uuid" required className="input min-h-12" />
        <label htmlFor="target_kind">Kind</label>
        <select id="target_kind" name="target_kind" className="input min-h-12">
          <option value="person">Personal profile</option>
          <option value="group">Group</option>
          <option value="business">Business or farm</option>
          <option value="horse">Horse or animal</option>
        </select>
        <label htmlFor="owner_crm_id">Owner CRM id for horse follows</label>
        <input id="owner_crm_id" name="owner_crm_id" className="input min-h-12" />
        <label className="flex min-h-12 items-start gap-2">
          <input type="checkbox" name="subscribe" value="1" />
          <span>Follow and subscribe. Your contact stays hidden until consent is logged. Team members who share this CRM are listed on the page.</span>
        </label>
        <label className="flex min-h-12 items-start gap-2">
          <input type="checkbox" name="sms_tx" value="1" />
          <span>Yes, send me texts from this page. This is a separate TCPA opt-in.</span>
        </label>
        <label className="flex min-h-12 items-start gap-2">
          <input type="checkbox" name="email_ok" value="1" />
          <span>Yes, send me email from this page.</span>
        </label>
        <Button type="submit" variant="primary">Save follow</Button>
      </form>
    </div>
  );
}
