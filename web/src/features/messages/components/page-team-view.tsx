import Link from "next/link";
import { timeAgo } from "@/lib/social-core";
import { Badge, ButtonLink, EmptyState, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { listMessages } from "../services/list-messages";
import { openPageChat } from "../services/open-page-chat";
import { pageInbox } from "../services/page-inbox";
import { pageReach } from "../services/page-reach";
import type { PageCounts } from "../services/page-counts";
import { threadPageSize } from "../services/thread-page-size";
import { pageUpdateExtras } from "../services/page-update-extras";
import { UpdateList } from "./update-list";

// M08 for the page team: Channel (updates with reach) and Inbox (customer conversations shared by the team).
export async function PageTeamView({ page, name, counts, tab }: { page: string; name: string; counts: PageCounts; tab: "channel" | "inbox" }) {
  const base = `/messages/p/${page}`;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[24px]">{name}</h1>
          <p className="text-[14.5px] text-muted"><span className="num">{counts.followers}</span> followers · <span className="num">{counts.text_optins}</span> get texts</p>
        </div>
        <ButtonLink href={`${base}/tools`} variant="secondary" icon="settings">Inbox tools</ButtonLink>
        <ButtonLink href={`${base}/suggestions`} variant="secondary" icon="envelope">Suggestions</ButtonLink>
        <ButtonLink href={`${base}/qr`} variant="secondary" icon="qr">Follow QR</ButtonLink>
        <ButtonLink href={`${base}/new`} variant="primary" icon="send">Message followers</ButtonLink>
      </header>
      <Tabs label={`${name} messages`} current={tab}
        items={[{ key: "channel", label: "Channel", href: base }, { key: "inbox", label: "Inbox", href: `${base}?tab=inbox` }]} />
      {tab === "channel" ? <Channel page={page} followers={counts.followers} /> : <Inbox page={page} />}
    </div>
  );
}

async function Channel({ page, followers }: { page: string; followers: number }) {
  const t = await openPageChat("channel", page);
  if (!t.ok) return <LoadFailed what="the page's updates" href={`/messages/p/${page}`} />;
  const [msgs, reach] = await Promise.all([listMessages(t.data, null, await threadPageSize()), pageReach(page)]);
  if (msgs.state === "error") return <LoadFailed what="the page's updates" href={`/messages/p/${page}`} />;
  const extras = await pageUpdateExtras(t.data, msgs.rows, false);
  return <UpdateList rows={msgs.rows} reach={reach.rows} empty={`Send your first update to ${followers} followers.`}
    page={page} questions={extras.questions} links={extras.links} />;
}

async function Inbox({ page }: { page: string }) {
  const list = await pageInbox(page);
  if (list.state === "error") return <LoadFailed what="the page inbox" href={`/messages/p/${page}?tab=inbox`} />;
  if (list.rows.length === 0) return <EmptyState icon="envelope" title="No customer messages yet" body="When someone messages the page, everyone on the team sees it here." />;
  const now = new Date();
  return (
    <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Customer conversations">
      {list.rows.map((r) => (
        <li key={r.thread_id}>
          <Link href={`/messages/${r.thread_id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate font-semibold">{r.customer_name ?? "Member"}</span>
                {r.last_message_at && <time dateTime={r.last_message_at} className="text-[14px] text-muted">{timeAgo(r.last_message_at, now)}</time>}
              </span>
              <span className="truncate text-[15px] text-muted">{r.preview === "[attachment]" ? "Photo or file" : r.preview ?? ""}</span>
            </span>
            {r.unread > 0 && <Badge tone="teal"><span className="num">{r.unread}</span> new</Badge>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
