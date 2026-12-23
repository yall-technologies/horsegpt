import Link from "next/link";
import { Button, EmptyState, PageHeader } from "@core/ui";
import { findRecipient, searchMembers } from "@/lib/data/messages";
import { isUuid, messageBlockedReason } from "@/lib/social-core";
import { StartMessage } from "@/components/social/composers";
import { openDm } from "../actions/open-dm";

const QUERY_MAX = 80;

export async function NewDmPage({ searchParams }: { searchParams: Promise<{ q?: string; to?: string; member?: string; profile?: string; note?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, QUERY_MAX);
  const by = { userId: isUuid(sp.to) ? sp.to : undefined, memberNo: sp.member, profileSlug: sp.profile?.slice(0, QUERY_MAX) };
  const picked = by.userId || by.memberNo || by.profileSlug ? await findRecipient(by) : null;
  const results = !picked && q.length >= 2 ? await searchMembers(q) : null;
  if (picked) {
    const stop = messageBlockedReason(picked.can_message, picked.display_name);
    return (
      <div className="mx-auto grid max-w-[680px] gap-4">
        <PageHeader title="New message" />
        <div className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-4">
          <p className="font-semibold">To: {picked.display_name}</p>
          <Link href="/messages/new" className="font-semibold">Change</Link>
        </div>
        {stop ? <p role="status">{stop}</p> : <StartMessage to={picked.user_id} name={picked.display_name} />}
        {sp.note === "not-opened" && !stop && <p role="alert">That chat didn&apos;t open. Try again.</p>}
        {!stop && (
          <form action={openDm}>
            <input type="hidden" name="other_id" value={picked.user_id} />
            <Button type="submit" variant="secondary">Open BarnLine chat</Button>
          </form>
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <PageHeader title="New message" sub="Find a rider, trainer, farm or business by name or @handle." />
      <form role="search" action="/messages/new" className="flex gap-2">
        <label htmlFor="q" className="sr-only">Name or @handle</label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Name or @handle" className="input min-h-12 flex-1" />
        <Button type="submit" variant="primary">Search</Button>
      </form>
      {!results ? <p className="text-muted">Type at least 2 letters.</p> : results.rows.length === 0 ? (
        <EmptyState title="No one found" body="Check the spelling, or try their @handle." />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
          {results.rows.map((p) => (
            <li key={p.user_id}>
              <Link href={`/messages/new?to=${p.user_id}`} className="flex min-h-12 items-center px-4 py-3 font-semibold text-ink no-underline">
                {p.display_name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
