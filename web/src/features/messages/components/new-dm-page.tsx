import { Button, PageHeader } from "@core/ui";
import { openDm } from "../actions/open-dm";

export function NewDmPage() {
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New BarnLine message" sub="Enter the member id of the person you want to message." />
      <form action={openDm} className="grid gap-3">
        <label htmlFor="other_id">Member id</label>
        <input id="other_id" name="other_id" required className="input min-h-12" />
        <Button type="submit" variant="primary">Open chat</Button>
      </form>
    </div>
  );
}
