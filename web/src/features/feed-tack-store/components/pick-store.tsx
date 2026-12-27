import { ActionForm } from "@/components/community/action-form";
import { pickStore } from "../actions/pick-store";

/** Makes a shop the member's own store. They choose if its page may list them; the store itself always sees them. */
export function PickStore({ shop, shown, submit }: { shop: string; shown: boolean; submit: string }) {
  return (
    <ActionForm action={pickStore} submit={submit} variant="secondary" hidden={{ shop }}>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="shown" value="1" defaultChecked={shown} className="h-5 w-5 accent-teal" />Show my name on the store&apos;s page</label>
      <p className="text-[15px] text-muted">The store always sees that you picked it.</p>
    </ActionForm>
  );
}
