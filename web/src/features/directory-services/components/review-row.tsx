import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Photo } from "@core/ui/photo";
import { flagReview } from "../actions/flag-review";
import { replyToReview } from "../actions/reply-to-review";
import type { Review } from "../domain/types";
import { dayText, FLAG_REASONS } from "../domain/words";
import { BizForm } from "./biz-form";
import { AreaField, PickField } from "./fields";
import { Fold, Row } from "./frame";
import { Stars } from "./stars";

const [REPLY_MAX, GOOD] = [1000, 4];
const postHref = (r: Review, name: string, slug: string) => `/feed/new?${new URLSearchParams({ text: `${r.body ?? `${r.stars} stars`}\n\n${name}: /profiles/${slug}` })}`;

export function ReviewRow({ r, links, runs, name, slug }: { r: Review; links: Record<string, string>; runs: boolean; name: string; slug: string | null }) {
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2">
        <Stars value={r.stars} /><span className="sr-only">{r.stars} of 5 stars</span>
        <strong>{r.handle ? <Link href={`/members/${r.handle}`}>{r.who}</Link> : r.who}</strong>
        {r.mine && <Badge tone="teal">Yours</Badge>}{r.known && <Badge tone="teal">You follow them</Badge>}{r.used && <Badge tone="ok">Really hired them</Badge>}
        {r.hidden && <Badge tone="danger">Hidden by staff. Only you see it.</Badge>}
      </div>
      <p className="text-[14.5px] text-muted">{[r.what, dayText(r.at), r.edited ? "changed since" : null, r.recommends ? "Recommends them" : "Doesn't recommend them"].filter(Boolean).join(" · ")}</p>
      {r.body && <p className="whitespace-pre-wrap long-text">{r.body}</p>}
      {r.photos.length > 0 && <ul className="flex gap-2 overflow-x-auto">{r.photos.map((p, i) => <li key={p}><Photo src={links[p]} alt={`Photo ${i + 1} from this review`} className="h-[110px] w-[140px] rounded-[12px] border border-line object-cover" /></li>)}</ul>}
      {r.reply && <div className="rounded-[12px] border-l-4 border-teal bg-side p-3"><p className="font-semibold">{name} answered</p><p className="whitespace-pre-wrap long-text">{r.reply}</p></div>}
      {r.mine && slug && r.recommends && <ButtonLink href={postHref(r, name, slug)} variant="ghost" size="sm" icon="newsfeed" className="justify-self-start">Post it on my feed</ButtonLink>}
      {runs && (
        <Fold title={r.reply ? "Change your answer" : "Answer this review"}>
          <BizForm action={replyToReview} submit="Save answer" hidden={{ id: r.id }}><AreaField label="Your answer" name="reply" maxLength={REPLY_MAX} defaultValue={r.reply ?? ""} hint="Everybody who sees the review sees this." /></BizForm>
        </Fold>
      )}
      {!r.mine && (
        <Fold title="Report this review">
          <BizForm action={flagReview} submit="Send report" hidden={{ id: r.id }} variant="secondary" after="done"><PickField label="What's wrong with it" name="reason" options={FLAG_REASONS} /><AreaField label="Anything else" optional name="note" /></BizForm>
        </Fold>
      )}
    </Row>
  );
}
