import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { Badge } from "@core/ui/badge";
import { SHOWN_NEW } from "../config/limits";
import { unfollow } from "../actions/unfollow";
import { updateFollow } from "../actions/update-follow";
import type { Follow } from "../data/members";
import { FOLLOW_KIND, followHref } from "../domain/follow";
import type { News } from "../domain/news";
import { FollowChoices } from "./follow-choices";

export type FollowedRow = { f: Follow; news: News[]; fresh: News[]; failed: boolean };
const Item = ({ n }: { n: News }) => <Link href={n.href} className="inline-flex min-h-12 items-center underline long-text">{n.words}</Link>;

function Latest({ fresh, last }: { fresh: News[]; last: News | null }) {
  if (fresh.length) return <ul className="grid gap-1">{fresh.slice(0, SHOWN_NEW).map((l, i) => <li key={i}><Item n={l} /></li>)}</ul>;
  return last ? <p className="text-[15.5px]"><span className="text-muted">Latest:</span> <Item n={last} /></p> : <p className="text-muted">No results held yet.</p>;
}

/** One thing I follow: what is new, and what I want to hear about it. */
export function Followed({ row: { f, news, fresh, failed }, bell }: { row: FollowedRow; bell: boolean }) {
  const hidden = { kind: f.kind, src: f.src, ref: f.ref, id: f.id };
  const latest = <Latest fresh={fresh} last={news[0] ?? null} />;
  return (
    <li className="grid gap-2 px-4 py-3 md:px-5">
      <p className="flex flex-wrap items-center gap-2"><Link href={followHref(f)} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{f.name}</Link>
        <span className="text-[14.5px] text-muted">{FOLLOW_KIND[f.kind]}</span>
        {f.pinned && <Badge tone="neutral">On top</Badge>}
        {fresh.length > 0 && <Badge tone="gold">{fresh.length} new</Badge>}</p>
      {failed ? <p className="text-muted">These results didn&apos;t load. Try again in a minute.</p>
        : f.quiet && news.length ? <details><summary className="flex min-h-12 cursor-pointer items-center font-semibold underline">Show the results</summary>{latest}</details> : latest}
      <div className="flex flex-wrap gap-2">
        {fresh.length > 0 && <ActionForm action={updateFollow} hidden={hidden} submit="Mark as seen" variant="secondary" />}
        {bell && <ActionForm key={String(f.alerts)} action={updateFollow} hidden={{ ...hidden, alerts: f.alerts ? "off" : "on" }} submit={f.alerts ? "Stop alerts" : "Alert me"} variant="secondary" />}
        <ActionForm action={unfollow} hidden={hidden} submit="Stop following" variant="ghost" />
      </div>
      <FollowChoices f={f} />
    </li>
  );
}
