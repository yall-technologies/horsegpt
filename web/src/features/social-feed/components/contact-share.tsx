import { ActionForm } from "@/components/community/action-form";
import { buttonClass } from "@core/ui/button";
import { shareContact } from "../actions/share-contact";
import { myContactShare } from "../data/contacts";
import { feedSwitches } from "../data/switches";
import { QuickForm } from "./quick-form";

const Yes = ({ name, children }: { name: string; children: string }) => (
  <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} className="h-5 w-5 accent-[var(--color-teal)]" />{children}</label>
);

/** After following a page: share my contact with it, or take it back. Off until the member says yes. */
export async function ContactShare({ page, name }: { page: string; name: string }) {
  const [on, mine] = await Promise.all([feedSwitches(), myContactShare(page)]);
  if (mine.shared) {
    return (
      <section aria-label="Contact sharing" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
        <p><strong>{name} can see your name, cell and email.</strong> You said yes to that.</p>
        <QuickForm action={shareContact} hidden={{ page, on: "0" }}><button type="submit" className={buttonClass("secondary", "sm", "justify-self-start")}>Take it back</button></QuickForm>
      </section>
    );
  }
  if (!on.contacts || !mine.allowed) return null;
  return (
    <details className="rounded-[16px] border border-line bg-side">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">Share your contact with {name}</summary>
      <ActionForm action={shareContact} hidden={{ page, on: "1" }} submit="Yes, share it" className="px-4 pb-4">
        <p className="text-[15px]">The owner of this page and its team admins will see your name, cell and email. You can take it back any time, here or under Who has me. They may not sell it.</p>
        <Yes name="texts">They may text me</Yes><Yes name="emails">They may email me</Yes>
      </ActionForm>
    </details>
  );
}
