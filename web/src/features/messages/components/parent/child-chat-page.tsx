import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { myTeens } from "@features/accounts-signin/server";
import { childChats } from "../../services/child-chats";
import { ChildChat } from "./child-chat";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function ChildChatPage({ params, searchParams }: { params: Promise<{ teen: string; thread: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ teen, thread }, { before }] = await Promise.all([params, searchParams]);
  if (!UUID.test(teen) || !UUID.test(thread)) notFound();
  const t = (await myTeens()).rows.find((x) => x.user_id === teen);
  if (!t) notFound();
  const chat = (await childChats(teen)).rows.find((x) => x.chat === thread);
  if (!chat) notFound();
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href={`/parent/${teen}`} className="inline-flex min-h-11 items-center">Back to {t.display_name}</Link></p>
      <PageHeader title={`${t.display_name} and ${chat.title}`} sub="Read only. This look is recorded." />
      {chat.left_at ? <p className="mb-3 text-muted">{t.display_name} is no longer in this chat. You see what was said until then.</p> : null}
      <ChildChat teen={teen} name={t.display_name} chat={thread} before={before && !Number.isNaN(Date.parse(before)) ? before : null} />
    </div>
  );
}
