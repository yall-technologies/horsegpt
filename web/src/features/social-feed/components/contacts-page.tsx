import { notFound } from "next/navigation";
import { ShareWithCode } from "@/components/social/share-with-code";
import { LoadFailed } from "@/components/social/states";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { day } from "@/components/results/format";
import { pageBySlug, pageContacts, speaksFor } from "../data/contacts";
import { feedSwitches } from "../data/switches";
import type { Contact } from "../domain/csv";
import { FeedFrame } from "./feed-frame";

const ASKED = (c: Contact) => (c.texts && c.emails ? "Texts and emails are fine" : c.texts ? "Texts are fine, no emails" : c.emails ? "Emails are fine, no texts" : "Hasn't said yes to texts or emails");

/** For a page's owner and team admins: followers who chose to share their contact. */
export async function ContactsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, page = await pageBySlug(slug);
  if (!page || !(await speaksFor(page.id))) notFound();
  const back = { href: `/profiles/${page.slug}`, label: page.name }, on = await feedSwitches();
  if (!on.contacts) return <FeedFrame title="Follower contacts" back={back}><EmptyState icon="user" title="Contact sharing is switched off right now" /></FeedFrame>;
  const list = await pageContacts(page.id);
  return (
    <FeedFrame title="Follower contacts" back={back} sub={`Followers of ${page.name} who said yes to sharing. Someone who takes it back is gone from here at once.`}>
      {list.state !== "ok" ? <LoadFailed what="the contacts" href={`/profiles/${page.slug}/contacts`} /> : list.rows.length === 0 ? <EmptyState icon="user" title="Nobody has shared yet" body="Members can share their contact right after they follow your page. Show them the code below." /> : (
        <>
          <div className="flex flex-wrap items-center gap-3"><p><strong className="num">{list.rows.length}</strong> {list.rows.length === 1 ? "person" : "people"}</p>
            {on.download && <a href={`/profiles/${page.slug}/contacts/file`} download className={buttonClass("secondary", "sm")}>Download as a spreadsheet</a>}</div>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {list.rows.map((c) => (
              <li key={`${c.since}${c.name}`} className="grid gap-0.5 px-4 py-3"><strong className="long-text">{c.name}</strong>
                <span className="flex flex-wrap gap-x-4">{c.phone && <a href={`tel:+${c.phone.replace(/^\+/, "")}`} className="inline-flex min-h-11 items-center">+{c.phone.replace(/^\+/, "")}</a>}{c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center long-text">{c.email}</a>}</span>
                <span className="text-[14.5px] text-muted">Shared {day(c.since.slice(0, "2026-01-01".length))} · {ASKED(c)}</span></li>
            ))}
          </ul>
          <p className="text-[14.5px] text-muted">Text or email people only about what they said yes to, and stop when they ask.</p>
        </>
      )}
      <section aria-labelledby="qr-h" className="grid justify-items-start gap-2"><h2 id="qr-h" className="text-[18px]">Get more followers</h2><ShareWithCode path={`/profiles/${page.slug}`} what={page.name} note="Only the link is shared. People sign in to follow the page." /></section>
    </FeedFrame>
  );
}
