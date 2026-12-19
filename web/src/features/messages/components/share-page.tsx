import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { EmptyState, buttonClass } from "@core/ui";
import { shareAction } from "../actions/share-action";
import { sharedText } from "../domain/shared-text";
import { listInbox } from "../services/list-inbox";
import { switchOn } from "../services/switch-on";

export const shareMetadata: Metadata = { title: "Share to a chat" };

const SHARE_MAX = 4000;

// /messages/share: BarnLine in the phone's share menu (B-093). Another app's words and link arrive here; pick a chat
// and send. Photos shared from other apps come through the app's service worker (join-up).
export async function SharePage({ searchParams }: { searchParams: Promise<{ title?: string; text?: string; url?: string; error?: string }> }) {
  const sp = await searchParams;
  if (!(await switchOn("messages_share_target_on"))) return <div className="mx-auto max-w-[760px]"><EmptyState icon="share" title="Sharing to chats is off" body="Copy the words and paste them in a chat instead." action={{ label: "Messages", href: "/messages" }} /></div>;
  const body = sharedText(sp, SHARE_MAX);
  const list = await listInbox("chats", null, null);
  const chats = list.state === "ok" ? list.rows : [];
  return (
    <form action={shareAction} className="mx-auto grid max-w-[760px] gap-3">
      <h1 className="text-[24px]">Share to a chat</h1>
      {sp.error && <p role="alert" className="error-box">Pick a chat and write something, then send again.</p>}
      <input type="hidden" name="client_id" value={randomUUID()} />
      <div className="grid gap-1"><label htmlFor="share-body" className="font-semibold">Message</label><textarea id="share-body" name="body" rows={4} required defaultValue={body} className="input" /></div>
      {chats.length === 0 ? <EmptyState icon="envelope" title="No chats yet" body="Start a chat first, then share to it." action={{ label: "New message", href: "/messages/new" }} /> : (
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-semibold">Send to</legend>
          {chats.map((t, i) => (
            <label key={t.thread_id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line bg-card px-4 has-[:checked]:border-teal">
              <input type="radio" name="thread" value={t.thread_id} required defaultChecked={i === 0} className="h-6 w-6" />
              <span className="min-w-0 flex-1 truncate font-semibold">{t.title}</span>
            </label>
          ))}
        </fieldset>
      )}
      {chats.length > 0 && <button type="submit" className={buttonClass("primary", "md", "min-h-12 justify-self-start")}>Send</button>}
    </form>
  );
}
