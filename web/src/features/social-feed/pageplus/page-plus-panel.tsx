import Link from "next/link";
import { BUTTON_LABEL, buttonHref, type ButtonKind } from "./page-buttons";
import { pagePlus } from "./page-plus-data";
import { PageForm, RecommendForm } from "./page-plus-forms";

// Page additions (W38): action buttons, verified mark, notice board, recommendations.
export async function PagePlusPanel({ page, slug, verified, me }: { page: string; slug: string; verified: boolean; me: string | null }) {
  const p = await pagePlus(page, me);
  const mine = p.recs.find((r) => r.mine);
  const btn = "inline-flex min-h-12 items-center rounded-[12px] border border-line bg-card px-4 font-semibold";
  return (
    <div className="grid gap-4">
      {(verified || p.buttons.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {verified && <span className="inline-flex min-h-12 items-center rounded-full bg-teal px-4 font-semibold text-white">Verified page</span>}
          {p.buttons.map((b) => { const href = buttonHref(b.kind, b.target); return href ? <a key={b.id} href={href} className={btn}>{b.label || BUTTON_LABEL[b.kind as ButtonKind]}</a> : null; })}
        </div>
      )}
      {p.manager && <div className="flex flex-wrap gap-4"><Link href={`/profiles/${slug}/extras`} className="font-semibold underline">Edit buttons and notice board</Link><Link href={`/profiles/${slug}/insights`} className="font-semibold underline">Page insights</Link></div>}
      {p.bulletins.length > 0 && (
        <section className="grid gap-2"><h2>Notice board</h2>
          <ul className="grid gap-2">{p.bulletins.map((b) => (
            <li key={b.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3.5">
              <strong>{b.pinned ? "Pinned: " : ""}{b.title}</strong>{b.body && <p className="long-text">{b.body}</p>}
            </li>
          ))}</ul>
        </section>
      )}
      <section className="grid gap-2">
        <h2>Recommendations</h2>
        <p className="text-muted">{p.total === 0 ? "No recommendations yet." : `${p.yes} of ${p.total} recommend them.`}</p>
        <ul className="grid gap-2">{p.recs.filter((r) => !r.hidden || p.manager || r.mine).map((r) => (
          <li key={r.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-3.5">
            <p>{r.handle ? <Link href={`/members/${r.handle}`} className="font-semibold">{r.name}</Link> : <strong>{r.name}</strong>} {r.recommends ? "recommends" : "doesn't recommend"} them{r.hidden ? " (hidden by the page)" : ""}</p>
            {r.body && <p className="long-text">{r.body}</p>}
            {p.manager && <PageForm page={page} slug={slug} what="hide" label={r.hidden ? "Show again" : "Hide"} quiet><input type="hidden" name="item" value={r.id} /><input type="hidden" name="hide" value={r.hidden ? "0" : "1"} /></PageForm>}
          </li>
        ))}</ul>
        {me && !p.manager && <RecommendForm page={page} slug={slug} {...(mine ? { mine: { recommends: mine.recommends, body: mine.body } } : {})} />}
      </section>
    </div>
  );
}
