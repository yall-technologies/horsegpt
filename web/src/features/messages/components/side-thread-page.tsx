import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "../domain/is-uuid";
import { listMessages } from "../services/list-messages";
import { threadLinks } from "../services/thread-links";
import { actionSwitches } from "../services/action-switches";
import { MessageList } from "./message-list";
import { MessageComposer } from "./message-composer";

export const sideThreadMetadata: Metadata = { title: "Thread" };
const SIDE_THREAD_PAGE = 200;

// /messages/[id]/t/[root]: one message and the answers kept under it (BarnLine M17), with its own send box.
export async function SideThreadPage({ params }: { params: Promise<{ id: string; root: string }> }) {
  const { id, root } = await params;
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  if (!isUuid(id) || !isUuid(root)) return <div className="mx-auto max-w-[760px]">{back}</div>;
  const [msgs, on] = await Promise.all([listMessages(id, null, SIDE_THREAD_PAGE, root), actionSwitches()]);
  const links = await threadLinks(msgs.rows);
  const first = msgs.rows.find((m) => m.id === root);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Thread</h1>
      {msgs.state === "error" ? <LoadFailed what="this thread" href={`/messages/${id}/t/${root}`} />
        : !first ? <EmptyState icon="chat" title="This thread isn't here" body="The first message may have been removed." action={{ label: "Back to the conversation", href: `/messages/${id}` }} />
        : <MessageList threadId={id} rows={msgs.rows} page={SIDE_THREAD_PAGE + 1} before={null} otherName={null} otherReadAt={null} links={links} on={{ ...on, threads: false }} empty="" />}
      {first && <MessageComposer threadId={id} root={root} mentionAll={on.mentionAll} />}
    </div>
  );
}
