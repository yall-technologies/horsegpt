import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { sendPageUpdateAction } from "../actions/send-page-update-action";
import { isUuid } from "../domain/is-uuid";
import { pageCounts } from "../services/page-counts";
import { pageName } from "../services/page-name";
import { openPageChat } from "../services/open-page-chat";
import { sendLimits } from "../services/send-limits";
import { mediaSwitches } from "../services/media-switches";
import { switchOn } from "../services/switch-on";
import { AttachBar } from "./attach-bar";
import { AskForm } from "./page-plus-forms";
import { SendBox } from "./send-box";

export const pageUpdateNewMetadata: Metadata = { title: "Message followers" };

// M09: one update to every follower in the app; optionally also by text to the followers who said yes to texts.
export async function PageUpdateNewPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const [p, c] = isUuid(page) ? await Promise.all([pageName(page), pageCounts(page)]) : [null, null];
  const counts = c?.rows[0];
  const back = <Link href={`/messages/p/${page}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page messages</Link>;
  if (!p || !counts) return <div className="mx-auto max-w-[760px]">{back}<EmptyState icon="envelope" title="Only the page team can message followers" body="Ask the page owner to add you to the team." /></div>;
  const textBox = counts.text_optins > 0 ? (
    <label className="flex min-h-12 items-center gap-3 text-[15.5px]">
      <input type="checkbox" name="text" className="size-5" />
      Also text the <span className="num">{counts.text_optins}</span> who asked for texts
    </label>
  ) : <p className="text-[14.5px] text-muted">No followers have asked for texts yet.</p>;
  const [t, limits, media, ask] = await Promise.all([openPageChat("channel", page), sendLimits(), mediaSwitches(), switchOn("messages_page_questions_on")]);
  const attach = t.ok ? <AttachBar threadId={t.data} limits={limits} media={media} hdDefault={false} stickers={[]} page={page} /> : null;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">Message {p.name}&rsquo;s followers</h1>
      <p className="text-[15px] text-muted">Goes to all <span className="num">{counts.followers}</span> followers in the app.</p>
      <SendBox action={sendPageUpdateAction} hidden={{ page }} label="Your update" placeholder="Write your update" rows={4} extra={<>{textBox}{attach}</>} />
      {ask && <AskForm page={page} />}
      {counts.text_optins > 0 && (
        <p className="text-[14.5px] text-muted">Texts go from your own phone: after sending, tap <Link href={`/messages/p/${page}/text`} className="underline">Text from my phone</Link>.</p>
      )}
    </div>
  );
}
