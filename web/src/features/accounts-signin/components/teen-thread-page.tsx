import Link from "next/link";
import { notFound } from "next/navigation";
import { myTeens } from "../services/my-teens";
import { teenMessages } from "../services/teen-messages";
import { teenThreads } from "../services/teen-threads";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export async function TeenThreadPage({ params }: { params: Promise<{ teen: string; thread: string }> }) {
  const { teen, thread } = await params;
  if (!UUID.test(teen) || !UUID.test(thread)) notFound();
  const t = (await myTeens()).rows.find((x) => x.user_id === teen);
  if (!t) notFound();
  const other = (await teenThreads(teen)).rows.find((x) => x.thread_id === thread);
  if (!other) notFound();
  const msgs = await teenMessages(teen, thread);
  const rows = [...msgs.rows].reverse();
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href={`/parent/${teen}`} className="inline-flex min-h-11 items-center">Back to {t.display_name}</Link></p>
      <PageHeader title={`${t.display_name} and ${other.other_name || "a member"}`} sub="Read only. This look is recorded." />
      {msgs.state === "error" ? <ErrorState title="Messages didn't load" body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="chat" title="No messages in this chat" />
        : (
          <ol className="grid gap-2">
            {rows.map((m) => (
              <li key={m.id} className={`grid max-w-[85%] gap-1 rounded-[14px] border px-4 py-3 ${m.from_teen ? "justify-self-end border-ink bg-soft" : "justify-self-start border-line bg-card"}`}>
                <span className="text-[14px] text-muted">{m.from_teen ? t.display_name : other.other_name || "Member"} · {when(m.created_at)}{m.hidden ? " · hidden by a moderator" : ""}</span>
                <span data-no-translate={m.body ? true : undefined} className="whitespace-pre-wrap break-words">{m.body || "(photo or file)"}</span>
              </li>
            ))}
          </ol>
        )}
    </div>
  );
}
