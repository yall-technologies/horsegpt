import Link from "next/link";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { LoadFailed } from "@/components/social/states";
import { ShareOut } from "@/components/social/share-out";
import { CopyButton } from "@core/ui/copy-button";
import { myPages } from "../data/pages";
import { SHARE_NOTE } from "../domain/pages";
import { FoundPages } from "./found-pages";
import { MyPageCard } from "./my-page-card";

const SHORTEST = 2, LONGEST = 80;
/** Every page I run, ready to hand out, and a box that finds anybody else's. */
export async function PagesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, LONGEST);
  const [me, mine] = await Promise.all([getMe(), myPages()]);
  const own = me ? `/members/${me.handle}` : null;
  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="HorsePages" sub="Your farm, business and horse pages, each with a link to share and a code to scan." />
      <form role="search" aria-label="Find a page" className="grid gap-2">
        <label htmlFor="q" className="font-semibold">Find anybody&rsquo;s page</label>
        <div className="flex gap-2"><input id="q" name="q" type="search" defaultValue={q} className="input min-w-0 flex-1" minLength={SHORTEST} maxLength={LONGEST} placeholder="Name or town" /><button className="btn btn-secondary">Find</button></div>
      </form>
      {q.length >= SHORTEST && <section className="grid gap-3"><h2>Pages found</h2><FoundPages q={q} /><Link href={`/search?q=${encodeURIComponent(q)}`} className="inline-flex min-h-12 items-center font-semibold underline">Search people, results and shows too</Link></section>}
      <section className="grid gap-3">
        <h2>My pages</h2>
        <div className="flex flex-wrap gap-2"><ButtonLink href="/profiles/new" icon="plus">Make a page</ButtonLink><ButtonLink href="/horses" icon="plus">Add a horse</ButtonLink><ButtonLink href="/businesses">Claim my business</ButtonLink></div>
        {own && me && (
          <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <Link href={own} className="text-[18px] font-semibold long-text">{`${me.firstName} ${me.lastName}`.trim()}</Link>
            <p className="break-all text-[15.5px]"><span className="text-muted">Your own page </span><strong>{own}</strong></p>
            <div className="flex flex-wrap items-start gap-2"><CopyButton path={own} label="Copy link" /><ShareOut path={own} what="my page" note={SHARE_NOTE} /></div>
          </div>
        )}
        {mine.state === "error" ? <LoadFailed what="your pages" href="/pages" />
          : mine.rows.length === 0 ? <EmptyState icon="farm" title="No farm, business or horse pages yet" body="Make a page for your farm or business, or add a horse, and its link and code show here." />
          : <ul className="grid gap-3" aria-label="Pages I run">{mine.rows.map((p) => <MyPageCard key={p.id} p={p} />)}</ul>}
      </section>
      <p className="text-[15px] text-muted">A link opens the page only for people it&rsquo;s shared with. Change who sees a page on the page itself.</p>
      <p className="text-[15px] text-muted">Somebody who isn&rsquo;t signed in to HorseGPT is asked to sign in first.</p>
    </div>
  );
}
