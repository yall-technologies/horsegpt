import Link from "next/link";
import { Badge, EmptyState } from "@core/ui";
import { ReportSheet } from "@/components/social/report-sheet";
import { LoadFailed } from "@/components/social/states";
import { timeAgo } from "@/lib/social-core";
import { pageUpdates } from "../../services/page-updates";
import { rows } from "../../services/rows";

/** News that pages send to the people who follow them. Nobody can answer here, and it rings no alert. */
export async function UpdatesList() {
  const r = await pageUpdates();
  const now = new Date();
  if (r.state === "error") return <LoadFailed what="the updates" href="/messages?show=updates" />;
  if (!r.rows.length) return <EmptyState icon="newsfeed" title="No updates yet" body="Follow a farm, trainer or business, and what they send their followers shows here." action={{ label: "Find a page", href: "/profiles" }} />;
  await rows("page_updates_seen");
  return (
    <ul className="grid gap-3">
      {r.rows.map((u) => (
        <li key={u.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          <p className="flex flex-wrap items-center gap-2"><Link href={`/profiles/${u.slug}`} className="font-semibold">{u.page_name}</Link>{u.fresh ? <Badge tone="teal">New</Badge> : null}<time dateTime={u.created_at} className="text-[14px] text-muted">{timeAgo(u.created_at, now)}</time></p>
          <p className="whitespace-pre-wrap long-text" data-no-translate>{u.body}</p>
          {u.mine ? null : <div className="justify-self-start"><ReportSheet kind="page_update" id={u.id} what="this update" compact /></div>}
        </li>
      ))}
    </ul>
  );
}
