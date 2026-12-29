import Link from "next/link";
import { Card } from "@core/ui/card";
import { reviewPoints, reviewsOf } from "../data/people";
import type { BizTerms } from "../data/terms";
import type { BizPage } from "../domain/types";
import { Part, Quiet } from "./frame";
import { ReviewForm } from "./review-form";
import { ReviewRow } from "./review-row";
import { ALL_STARS, Stars } from "./stars";
import { need } from "@core/data/need";

const PAGE = 20;
const TOP = [...ALL_STARS].reverse();

/** What members say, people you follow first. Anybody who works there can't review it. */
export async function ReviewsPart({ p, listing, terms, name, slug, skip = 0 }: { p: BizPage | null; listing?: string; terms: BizTerms; name: string; slug: string | null; skip?: number }) {
  const [list, sums] = p ? await Promise.all([reviewsOf(p.id, skip), reviewPoints(p.id)]) : [{ rows: [], links: {}, state: "ok" as const }, null];
  const mine = list.rows.find((r) => r.mine);
  const count = p?.rating.reviews ?? 0;
  const here = slug ? `/profiles/${slug}` : `/businesses/${listing}`;
  return (
    <Part id="reviews" title="Reviews by members" sub={sums?.friends ? `${sums.friends} ${sums.friends === 1 ? "member" : "members"} you follow used or recommend them.` : undefined}>
      {p && count > 0 && sums && (
        <Card className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-1">
            <p className="flex items-center gap-2"><span className="num text-[34px] font-bold leading-none">{Number(need(p.rating.stars, "rating")).toFixed(1)}</span><Stars value={p.rating.stars ?? 0} /></p>
            <p className="text-muted">{count} {count === 1 ? "review" : "reviews"}, {p.rating.recommends} {p.rating.recommends === 1 ? "recommends" : "recommend"} them</p>
            <dl className="mt-2 grid gap-1">{Object.entries(sums.points).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt>{terms.label("review_point", k)}</dt><dd className="num font-semibold">{Number(v).toFixed(1)}</dd></div>)}</dl>
          </div>
          <ul className="grid content-start gap-1.5" aria-label="How many of each">
            {TOP.map((n) => { const x = sums.spread[n] ?? 0; return <li key={n} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-2 text-[15px]"><span>{n} {n === 1 ? "star" : "stars"}</span><span aria-hidden="true" className="h-2.5 rounded-full bg-soft"><span className="block h-full rounded-full bg-gold" style={{ width: `${(x / count) * 100}%` }} /></span><span className="num text-right">{x}</span></li>; })}
          </ul>
        </Card>
      )}
      {list.state === "error" ? <Quiet>Reviews didn&rsquo;t load. Reload the page to try again.</Quiet>
        : list.rows.length === 0 ? <Quiet>{skip ? "That's all of them." : "No reviews from members yet."}</Quiet>
        : <ul className="grid gap-2">{list.rows.map((r) => <ReviewRow key={r.id} r={r} links={list.links} runs={Boolean(p?.runs)} name={name} slug={slug} />)}</ul>}
      <div className="flex justify-between gap-3">
        {skip > 0 ? <Link href={`${here}?reviews=${Math.max(0, skip - PAGE)}#reviews`} className="inline-flex min-h-12 items-center font-semibold">Newer reviews</Link> : <span />}
        {count > skip + PAGE && <Link href={`${here}?reviews=${skip + PAGE}#reviews`} className="inline-flex min-h-12 items-center font-semibold">More reviews</Link>}
      </div>
      {!p?.runs && <ReviewForm page={p?.id} listing={listing} terms={terms} mine={mine} points={mine?.points} />}
    </Part>
  );
}
