import Link from "next/link";
import type { Metadata } from "next";
import { findRecipient, searchMembers } from "@/lib/data/messages";
import { initials, isUuid } from "@/lib/social-core";
import { Avatar, Badge, Button, EmptyState, Icon, PageHeader } from "@/components/ui";
import { StartMessage } from "@/components/social/composers";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "New message" };

// Start a message: search for a member, or come from a member or profile page (?member=NO, ?profile=SLUG, ?to=USER_ID).
export default async function NewMessagePage({ searchParams }: { searchParams: Promise<{ q?: string; to?: string; member?: string; profile?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const by = { userId: isUuid(sp.to) ? sp.to : undefined, memberNo: sp.member, profileSlug: sp.profile?.slice(0, 80) };
  const picked = by.userId || by.memberNo || by.profileSlug ? await findRecipient(by) : null;
  const results = !picked && q.length >= 2 ? await searchMembers(q) : null;
  const back = <Link href="/messages" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>;

  if (picked) {
    return (
      <div className="mx-auto grid max-w-[680px] gap-4">
        <div>{back}</div>
        <PageHeader title="New message" />
        <div className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-4">
          <Avatar initials={initials(picked.display_name)} size={48} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">To: {picked.display_name}</p>
            <p className="text-[14.5px] text-muted">{picked.context ?? (picked.member_no ? `Member #${picked.member_no}` : "Member")}</p>
          </div>
          <Link href="/messages/new" className="inline-flex min-h-12 items-center px-2 font-semibold">Change</Link>
        </div>
        {!picked.follows_me && (
          <p className="flex gap-3 rounded-[14px] border border-line bg-side px-4 py-3 text-[15.5px]">
            <Icon name="shield" className="mt-0.5 text-teal-dark" />
            <span>{picked.display_name} doesn&rsquo;t follow you, so this goes to their message requests. They choose whether to accept. Until then you can send one message.</span>
          </p>
        )}
        <StartMessage to={picked.user_id} name={picked.display_name} />
        <p className="text-[14.5px] text-muted">Keep it about horses and riding. Never share passwords or sign-in codes. HorseGPT will never ask for them.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>{back}</div>
      <PageHeader title="New message" sub="Find a rider, trainer, farm or business on HorseGPT." />
      {(by.userId || by.memberNo || by.profileSlug) && (
        <p role="alert" className="error-box">We couldn&rsquo;t find that member. Search for them below.</p>
      )}
      <form role="search" action="/messages/new" className="flex gap-2">
        <label htmlFor="q" className="sr-only">Name or member number</label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Name or member number" autoComplete="off" className="input min-h-14 flex-1 text-[16.5px]" />
        <Button type="submit" variant="primary" icon="search">Search</Button>
      </form>
      {!results ? (
        <p className="text-muted">{q ? "Type at least 2 letters." : "Tip: you can also tap Message on anyone's profile page."}</p>
      ) : results.state === "missing" ? (
        <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Soon you can message members from here." />
      ) : results.state === "error" ? (
        <LoadFailed what="the search" href={`/messages/new?q=${encodeURIComponent(q)}`} />
      ) : results.rows.length === 0 ? (
        <EmptyState icon="search" title={`No one found for “${q}”`} body="Check the spelling, or try their member number. HorseGPT is invite-only, so they may not have joined yet." action={{ label: "Invite them", href: "/invite" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="People found">
          {results.rows.map((p) => (
            <li key={p.user_id}>
              <Link href={`/messages/new?to=${p.user_id}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
                <Avatar initials={initials(p.display_name)} size={44} />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
                  <span className="truncate font-semibold">{p.display_name}</span>
                  <span className="truncate text-[14.5px] text-muted">{p.context ?? (p.member_no ? `Member #${p.member_no}` : "Member")}</span>
                </span>
                {p.follows_me ? <Badge tone="ok">Follows you</Badge> : <Badge>Goes to requests</Badge>}
                <span className="sr-only">Message {p.display_name}</span>
                <Icon name="chevronRight" size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
