import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@core/ui/empty-state";
import { myPages } from "../data/contacts";
import { FeedFrame } from "./feed-frame";

/** Every page I run, to open its follower contacts. With one page it opens straight away. */
export async function ContactPagesPage() {
  const pages = await myPages();
  if (pages.length === 1) redirect(`/profiles/${pages[0]?.slug}/contacts`);
  return (
    <FeedFrame title="Follower contacts" sub="Pick a page to see followers who shared their contact with it.">
      {pages.length === 0 ? <EmptyState icon="farm" title="You don't run a page yet" body="Make a farm or business page, and followers can choose to share their contact with it." action={{ label: "Make a page", href: "/profiles/new" }} />
        : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{pages.map((p) => <li key={p.id}><Link href={`/profiles/${p.slug}/contacts`} className="flex min-h-14 items-center px-4 font-semibold">{p.name}</Link></li>)}</ul>}
    </FeedFrame>
  );
}
