import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { ChildChat, childChats } from "@features/messages/server";
import { myTeens } from "../services/my-teens";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function TeenThreadPage({ params, searchParams }: { params: Promise<{ teen: string; thread: string }>; searchParams: Promise<{ before?: string }> }) {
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
      <ChildChat teen={teen} name={t.display_name} chat={thread} before={before && !Number.isNaN(Date.parse(before)) ? before : null} />
    </div>
  );
}
