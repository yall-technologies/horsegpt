import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { pageTools } from "../services/page-tools";
import { switchOn } from "../services/switch-on";
import { pageToolAction } from "../actions/page-tool-action";

export const pageToolsMetadata: Metadata = { title: "Inbox tools" };

// /messages/p/[page]/tools (BarnLine M29): the page team's saved replies (with shortcuts), keyword replies, away
// message and AI assistant. Auto replies are marked automatic in the chat; the assistant's answers are marked AI.
export async function PageToolsPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const back = <Link href={`/messages/p/${isUuid(page) ? page : ""}?tab=inbox`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page inbox</Link>;
  const t = isUuid(page) ? await pageTools(page) : null;
  if (!t) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="envelope" title="Inbox tools aren't here" body="Only the page team sees these." /></div>;
  const assistantOn = await switchOn("messages_page_assistant_on");
  const hid = (tool: string) => <><input type="hidden" name="page" value={page} /><input type="hidden" name="tool" value={tool} /></>;
  const card = "grid gap-2 rounded-[14px] border border-line bg-card p-3";
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div>{back}</div>
      <h1 className="text-[24px]">Inbox tools</h1>
      <section className="grid gap-2" aria-label="Saved replies">
        <h2 className="text-[18px]">Saved replies</h2>
        {t.replies.length === 0 ? <p className="text-muted">Add your first saved reply.</p> : (
          <ul className="grid gap-2">{t.replies.map((r) => (
            <li key={r.id} className={card}><span className="font-semibold">{r.title}{r.shortcut && <span className="ml-2 text-muted">/{r.shortcut}</span>}</span>
              <p className="whitespace-pre-line text-[15px]">{r.body}</p>
              <form action={pageToolAction}>{hid("reply_remove")}<input type="hidden" name="id" value={r.id} /><button type="submit" className="btn btn-ghost min-h-11">Remove</button></form></li>
          ))}</ul>
        )}
        <form action={pageToolAction} className={card}>{hid("reply_save")}
          <label className="grid gap-1 font-semibold">Title<input name="title" required maxLength={60} className="input font-normal" placeholder="Directions to the barn" /></label>
          <label className="grid gap-1 font-semibold">Reply<textarea name="body" required rows={3} maxLength={2000} className="input font-normal" /></label>
          <label className="grid gap-1 font-semibold">Shortcut (optional)<input name="shortcut" maxLength={20} pattern="[a-z0-9_-]+" className="input font-normal" placeholder="directions" /></label>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Save reply</button>
        </form>
      </section>
      {t.replies.length > 0 && (
        <section className="grid gap-2" aria-label="Keyword replies">
          <h2 className="text-[18px]">Keyword replies</h2>
          <ul className="grid gap-2">{t.keywords.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card p-3">
              <span>&ldquo;{k.keyword}&rdquo; answers with <span className="font-semibold">{t.replies.find((r) => r.id === k.reply_id)?.title ?? "a saved reply"}</span></span>
              <form action={pageToolAction}>{hid("keyword_remove")}<input type="hidden" name="id" value={k.id} /><button type="submit" className="btn btn-ghost min-h-11">Remove</button></form></li>
          ))}</ul>
          <form action={pageToolAction} className={card}>{hid("keyword_save")}
            <label className="grid gap-1 font-semibold">When a message says<input name="keyword" required minLength={2} maxLength={40} className="input font-normal" placeholder="price" /></label>
            <label className="grid gap-1 font-semibold">Answer with<select name="reply_id" className="input font-normal">{t.replies.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
            <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Add keyword reply</button>
          </form>
        </section>
      )}
      <form action={pageToolAction} className={card} aria-label="Away message">{hid("away")}
        <h2 className="text-[18px]">Away message</h2>
        <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="on" value="1" defaultChecked={t.away?.on ?? false} className="h-6 w-6" />Send it now (once a day per customer)</label>
        <label className="grid gap-1 font-semibold">Message<textarea name="body" rows={2} maxLength={1000} defaultValue={t.away?.body ?? ""} className="input font-normal" placeholder="Out riding. We'll answer by five." /></label>
        <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Save away message</button>
      </form>
      {assistantOn && (
        <form action={pageToolAction} className={card} aria-label="AI assistant">{hid("assistant")}
          <h2 className="text-[18px]">AI assistant</h2>
          <p className="text-[14.5px] text-muted">When no one on the team has answered for a while, HorseGPT&rsquo;s AI answers from this page&rsquo;s own public info and saved replies, marked as AI. It stops once a person replies.</p>
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="on" value="1" defaultChecked={t.assistant} className="h-6 w-6" />Let the assistant answer</label>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Save</button>
        </form>
      )}
    </div>
  );
}
