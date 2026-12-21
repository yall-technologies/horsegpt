import Link from "next/link";
import { EmptyState, PageHeader, ButtonLink } from "@core/ui";
import { loadThreads } from "../services/load-threads";
import { getMe } from "@core/supabase/server";

const ID_PREVIEW = 8;

export async function InboxPage() {
  const me = await getMe();
  const threads = await loadThreads();
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="Messages" sub="BarnLine private chats. Phone numbers and emails are scrubbed; dates stay."
        action={<ButtonLink href="/messages/new" variant="primary">New message</ButtonLink>} />
      {threads.length === 0 ? (
        <EmptyState icon="envelope" title="No messages yet" body="Message a rider, trainer or farm." action={{ label: "New message", href: "/messages/new" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
          {threads.map((t) => {
            const other = t.member_a === me?.userId ? t.member_b : t.member_a;
            return (
              <li key={t.id}>
                <Link href={`/messages/${t.id}`} className="flex min-h-12 items-center px-4 py-3 font-semibold text-ink no-underline">
                  Chat with {other.slice(0, ID_PREVIEW)}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
