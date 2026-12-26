import Link from "next/link";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { isUuid, timeAgo } from "@/lib/social-core";
import { liveNumbers } from "@core/policy/live";
import { removePageReply } from "../../actions/remove-page-reply";
import { removePageUpdate } from "../../actions/remove-page-update";
import { ICON } from "../../config/ui";
import { pageReplies } from "../../services/page-replies";
import { pageSetup } from "../../services/page-setup";
import { pageUpdates } from "../../services/page-updates";
import { ReplyForm } from "./reply-form";
import { SetupForm } from "./setup-form";
import { UpdateForm } from "./update-form";

const BOX = "grid gap-3 border-t border-line pt-5";
/** For the owner of a page: automatic replies, saved replies, and news to followers. */
export async function PageToolsPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const setup = isUuid(page) ? await pageSetup(page) : null;
  if (!setup) return <EmptyState icon="farm" title="This page isn't yours to run" body="Only the owner of a page sets its replies." action={{ label: "All messages", href: "/messages" }} />;
  const [replies, updates, n] = await Promise.all([pageReplies(page), pageUpdates(page), liveNumbers(["message_length_max", "page_updates_per_day", "page_auto_reply_hours"])]);
  const sent = updates.rows.filter((u) => u.mine);
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <div>
        <Link href="/messages?show=pages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={ICON.normal} />All pages</Link>
        <PageHeader title={setup.name} sub={`${setup.followers} ${setup.followers === 1 ? "follower" : "followers"}. You answer as the page.`} />
      </div>
      <section className={BOX}><h2>Automatic replies</h2><SetupForm page={page} setup={setup} max={n.message_length_max} hours={n.page_auto_reply_hours} /></section>
      <section className={BOX}>
        <h2>Saved replies</h2>
        <p className="text-muted">Answers you give often. Use them from the plus sign in a chat. Add a few words, and the page answers by itself when a message has one of them.</p>
        {replies.length ? <ul className="grid gap-2">{replies.map((r) => (
          <li key={r.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
            <p className="font-semibold">{r.label}</p><p className="whitespace-pre-wrap long-text" data-no-translate>{r.body}</p>
            {r.words.length ? <p className="text-[14.5px] text-muted">Answers by itself to: {r.words.join(", ")}</p> : null}
            <form action={removePageReply}><input type="hidden" name="id" value={r.id} /><ConfirmButton label="Remove" confirmLabel="Tap again to remove" className={buttonClass("ghost", "sm")} /></form>
          </li>))}</ul> : null}
        <ReplyForm key={replies.length} page={page} max={n.message_length_max} />
      </section>
      <section className={BOX}>
        <h2>Send news to your followers</h2>
        <UpdateForm key={sent[0]?.id} page={page} followers={setup.followers} max={n.message_length_max} perDay={n.page_updates_per_day} />
        {sent.length ? <ul className="grid gap-2">{sent.map((u) => (
          <li key={u.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3"><p className="whitespace-pre-wrap long-text" data-no-translate>{u.body}</p><p className="text-[14px] text-muted">{timeAgo(u.created_at, now)}</p>
            <form action={removePageUpdate}><input type="hidden" name="id" value={u.id} /><ConfirmButton label="Take it back" confirmLabel="Tap again to take it back" className={buttonClass("ghost", "sm")} /></form></li>))}</ul> : null}
      </section>
    </div>
  );
}
