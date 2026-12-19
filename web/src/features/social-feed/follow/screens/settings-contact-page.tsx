import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { myFollowedPages } from "../contact-data";
import { ContactSwitches } from "../contact-switches";
import { LoadFailed } from "../../posts/states";

export const settingsContactMetadata: Metadata = { title: "Who has my contact" };

// SO-08, SO-09: every page I follow, whether it has my contact, and a switch per page.
// The one switch to opt out of everything lives on Safety > Who has me (Trust and Safety).
export async function SettingsContactScreen() {
  const list = await myFollowedPages();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="Who has my contact" sub="Who has your name, phone and email because you follow them. Change any page here." />
      {list.state === "missing" ? (
        <EmptyState icon="user" title="This isn't switched on yet" body="Soon you'll see every page you follow and what they get." />
      ) : list.state === "error" ? (
        <LoadFailed what="this list" href="/settings/contact" />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="user" title="You don't follow any pages yet" body="Follow a farm, business or event page and it shows here." />
      ) : (
        <ul className="grid gap-3" aria-label="Pages you follow">
          {list.rows.map((r) => (
            <li key={r.page_id} className="grid gap-2">
              {r.page_slug ? <Link href={`/profiles/${r.page_slug}`} className="font-semibold">{r.page_name}</Link> : <span className="font-semibold">{r.page_name}</span>}
              <ContactSwitches profileId={r.page_id} pageName={r.page_name} share={r.share_contact} text={r.text_opt_in} />
            </li>
          ))}
        </ul>
      )}
      <Link href="/safety/who-has-me" className="inline-flex min-h-12 items-center gap-1 font-semibold">Opt out of everything<Icon name="chevronRight" size={18} /></Link>
      <p className="text-[14.5px] text-muted">Unfollowing a page takes you off its live list right away. Copies a page already exported are theirs to look after.</p>
    </div>
  );
}
