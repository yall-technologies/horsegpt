import "server-only";
import Link from "next/link";
import { Failed, MarketNav } from "@/components/market/bits";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge, buttonClass, EmptyState, PageHeader } from "@core/ui";
import { US_STATES } from "@core/config/states";
import { readLiveFlag } from "@core/policy/live-flag";
import { myListings } from "@/lib/data/market";
import { describeFilters, EMPTY_FILTERS, filtersFromAlert, isSection, isUuid, marketHref, SECTION_LABEL, SECTIONS, sinceWords } from "@/lib/market/core";
import { pickLists } from "../data/browse-options";
import { readRows } from "../data/call";
import { TEXT } from "../domain/form";
import { linkClass, Section } from "./section";
import { WantAnswer, WantClose, WantForm } from "./wanted-forms";

export type WantedParams = { kind?: string; state?: string; q?: string; listing?: string };
type Want = {
  id: string; title: string; body: string | null; filters: unknown; state: string | null; status: string; mine: boolean;
  by_label: string; created_at: string; closes_at: string; my_ads: number | null; ads: number | null;
};

const STATUS = (w: Want) => (w.status === "found" ? "Found" : w.status === "closed" ? "Closed" : Date.parse(w.closes_at) <= Date.now() ? "Run out" : "");
const wants = (w: Want) => describeFilters({ ...filtersFromAlert(w.filters), sort: "featured" });
const link = `${linkClass} inline-flex min-h-11 items-center justify-self-start`;

function Words({ w }: { w: Want }) {
  const looking = wants(w);
  return (
    <>
      <h3 className="text-[17px] long-text" data-no-translate>{w.title}</h3>
      {w.body && <p className="long-text whitespace-pre-line" data-no-translate>{w.body}</p>}
      {looking !== describeFilters(EMPTY_FILTERS) && <p className="text-[15px] text-muted long-text">{looking}</p>}
    </>
  );
}

function Mine({ w, lists }: { w: Want; lists: Awaited<ReturnType<typeof pickLists>> }) {
  const over = STATUS(w);
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <Words w={w} />
      <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">{over && <Badge>{over}</Badge>}<span className="flex gap-x-1"><span>Posted</span><span>{sinceWords(w.created_at)}</span></span></p>
      {!over && (w.ads ? (
        <Link href={marketHref(filtersFromAlert(w.filters))} className={`${link} gap-x-1`}><span>See the ads that match:</span><span className="num">{w.ads}</span></Link>
      ) : <p className="text-[15px]">No ads match yet. We&rsquo;ll tell you when one does.</p>)}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{over ? "Change it and post again" : "Change it"}</summary>
        <WantForm {...lists} draft={{ id: w.id, title: w.title, body: w.body ?? "", filters: filtersFromAlert(w.filters) }} />
      </details>
      {!over && <WantClose id={w.id} title={w.title} />}
    </li>
  );
}

// What members are looking for. Post your own, or send one of your ads to someone who wants it.
export async function WantedPage({ params }: { params: WantedParams }) {
  const head = (
    <>
      <PageHeader title="Wanted" sub="What members are looking to buy, lease or adopt." />
      <MarketNav current="wanted" />
    </>
  );
  if (!(await readLiveFlag("market_wants"))) {
    return (
      <div className="mx-auto grid max-w-[800px] gap-1">
        {head}
        <EmptyState icon="search" title="Wanted ads are switched off right now" action={{ label: "Browse the marketplace", href: "/market" }} />
      </div>
    );
  }
  const kind = isSection(params.kind) ? params.kind : "";
  const state = US_STATES.some(([c]) => c === params.state) ? params.state! : "";
  const q = String(params.q ?? "").trim().slice(0, TEXT.short);
  const listing = isUuid(params.listing ?? "") ? params.listing! : "";
  const [mine, found, ads, lists] = await Promise.all([
    readRows<Want>("wants_find", { p: { mine: "true" } }),
    readRows<Want>("wants_find", { p: { kind, state, q, listing } }),
    myListings(),
    pickLists(),
  ]);
  const others = found.rows.filter((w) => !w.mine);
  const live = ads.rows.filter((a) => a.status === "active").map((a) => ({ id: a.id, title: a.title }));
  const filtered = Boolean(kind || state || q || listing);

  return (
    <div className="mx-auto grid max-w-[800px] gap-4">
      <div className="grid gap-1">{head}</div>
      <details className="rounded-[16px] border border-line bg-card">
        <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Post a wanted ad</summary>
        <div className="border-t border-line p-4"><WantForm {...lists} /></div>
      </details>

      <Section id="mine" title="Your wanted ads">
        {mine.failed ? <Failed what="your wanted ads" href="/market/wanted" />
          : !mine.rows.length ? <p className="text-muted">You haven&rsquo;t posted one yet.</p>
          : <ul aria-label="Your wanted ads" className="grid gap-3">{mine.rows.map((w) => <Mine key={w.id} w={w} lists={lists} />)}</ul>}
      </Section>

      <Section id="others" title="What others want">
        <form key={[q, kind, state].join("|")} method="get" action="/market/wanted" role="search" aria-label="Find wanted ads" className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <Field label="Words" htmlFor="wf-q"><TextInput id="wf-q" name="q" defaultValue={q} autoComplete="off" /></Field>
          <Field label="Section" htmlFor="wf-kind">
            <Select id="wf-kind" name="kind" defaultValue={kind}><option value="">Any section</option>{SECTIONS.map((k) => <option key={k} value={k}>{SECTION_LABEL[k]}</option>)}</Select>
          </Field>
          <Field label="State" htmlFor="wf-state">
            <Select id="wf-state" name="state" defaultValue={state}><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
          </Field>
          <button type="submit" className={buttonClass("secondary", "md")}>Search wanted</button>
        </form>
        {listing && <p>Showing wanted ads that fit your ad.</p>}
        {filtered && <Link href="/market/wanted" className={link}>Show all wanted ads</Link>}
        <div aria-live="polite">
          {found.failed ? <Failed what="wanted ads" href="/market/wanted" />
            : !others.length ? <EmptyState icon="search" title={filtered ? "No wanted ads match" : "Nobody is looking right now"} />
            : (
              <ul aria-label="Wanted ads" className="grid gap-3">
                {others.map((w) => (
                  <li key={w.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                    <Words w={w} />
                    <p className="flex flex-wrap gap-x-2 text-[15px] text-muted"><span data-no-translate>{w.by_label}</span><span>{sinceWords(w.created_at)}</span></p>
                    {Boolean(w.my_ads) && <p className="flex gap-x-1 font-semibold"><span>Your ads that fit:</span><span className="num">{w.my_ads}</span></p>}
                    <WantAnswer want={w.id} ads={live} />
                  </li>
                ))}
              </ul>
            )}
        </div>
      </Section>
    </div>
  );
}
