import type { Metadata } from "next";
import Link from "next/link";
import { myHorsesForPrice, priceReport, registryHorseHits, registryParents, type PriceReport, type PriceSubject } from "@/lib/data/sales";
import { cleanQuery, cleanYear, money, platformLabel, sexLabel } from "@/lib/sales/format";
import { ageAt } from "@/lib/sales/score";
import { Badge } from "@core/ui/badge";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { SaleResults, SalesTabs } from "@/components/sales/parts";
import { PriceHistory } from "@/components/sales/price-history";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Price a horse" };

type SP = { mine?: string; reg?: string; find?: string; horse?: string; sire?: string; gs?: string; dam?: string; sex?: string; foal?: string };
const SEXES = [["", "Any"], ["F", "Filly"], ["C", "Colt"], ["G", "Gelding"], ["M", "Mare"], ["S", "Stallion"]] as const;

// Price and prospect scoring: pick a horse (mine, from the registry, or typed), then comparable sales,
// a likely price range per currency, the sire's sale history and a 0-100 prospect score with its reasons.
export default async function PricePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const mineId = /^[0-9a-f-]{36}$/i.test(sp.mine ?? "") ? sp.mine! : null;
  const regId = /^[A-Za-z0-9-]{1,40}$/.test(sp.reg ?? "") ? sp.reg! : null;
  const find = cleanQuery(sp.find);
  const typed = { horse: cleanQuery(sp.horse, 120), sire: cleanQuery(sp.sire, 120), gs: cleanQuery(sp.gs, 120), dam: cleanQuery(sp.dam, 120),
    sex: (sp.sex ?? "").slice(0, 10), foal: cleanYear(sp.foal) };

  const [mine, hits] = await Promise.all([myHorsesForPrice(), find ? registryHorseHits(find) : null]);

  let subject: PriceSubject | null = null;
  let needSire: string | null = null;
  if (mineId) {
    const h = mine.rows.find((x) => x.id === mineId);
    if (h) {
      const reg = h.registry_ref && /^\d+$/.test(h.registry_ref) ? await registryParents(h.registry_ref) : null;
      const sire = h.sire ?? reg?.sire ?? null;
      if (sire) subject = { name: h.name, sire, grandsire: reg?.grandsire ?? null, dam: h.dam ?? reg?.dam ?? null, sex: h.sex, foalYear: h.foal_year, from: "mine" };
      else needSire = h.name;
    }
  } else if (regId) {
    const p = await registryParents(regId);
    if (p.sire) subject = { name: typed.horse || null, sire: p.sire, grandsire: p.grandsire, dam: p.dam, sex: typed.sex || null, foalYear: typed.foal, from: "registry" };
    else needSire = typed.horse || "This horse";
  } else if (typed.sire) {
    subject = { name: typed.horse || null, sire: typed.sire.toUpperCase(), grandsire: typed.gs ? typed.gs.toUpperCase() : null, dam: typed.dam ? typed.dam.toUpperCase() : null,
      sex: typed.sex || null, foalYear: typed.foal, from: "typed" };
  }
  const report = subject ? await priceReport(subject) : null;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <PageHeader title="Sales" sub="What similar horses brought at auction, and a prospect score with its reasons. An estimate from public sale results, not an appraisal." />
      <SalesTabs current="price" />
      {report ? (
        <>
          <Report r={report} />
          <details className="rounded-[16px] border border-line bg-card">
            <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><Icon name="search" size={20} />Price another horse</summary>
            <div className="border-t border-line p-4"><Picker mine={mine} hits={hits} find={find} typed={typed} /></div>
          </details>
        </>
      ) : (
        <>
          {needSire && <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">We don&apos;t have the sire for {needSire}. Type the sire below to price it.</p>}
          <Picker mine={mine} hits={hits} find={find} typed={typed} />
        </>
      )}
    </div>
  );
}

function Picker({ mine, hits, find, typed }: { mine: Awaited<ReturnType<typeof myHorsesForPrice>>; hits: Awaited<ReturnType<typeof registryHorseHits>> | null; find: string;
  typed: { horse: string; sire: string; gs: string; dam: string; sex: string; foal: number | null } }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="grid content-start gap-3">
        <h2 className="text-[19px]">Pick a horse</h2>
        {mine.state === "ok" && mine.rows.length > 0 ? (
          <form method="get" className="flex flex-wrap items-end gap-2">
            <Field label="One of my horses" htmlFor="p-mine" className="min-w-0 flex-1">
              <Select id="p-mine" name="mine" defaultValue="">
                <option value="" disabled>Choose a horse</option>
                {mine.rows.map((h) => <option key={h.id} value={h.id}>{h.name}{h.foal_year ? ` (${h.foal_year})` : ""}</option>)}
              </Select>
            </Field>
            <button type="submit" className={buttonClass("secondary", "md", "w-full md:w-auto")}>Use this horse</button>
          </form>
        ) : <p className="text-[15px] text-muted">{mine.state === "error" ? "Your horses didn't load." : "No horses of yours yet."} Search the registry or type the facts instead.</p>}
        <form method="get" role="search" aria-label="Search the registry" className="flex flex-wrap items-end gap-2">
          <Field label="Or search the registry" htmlFor="p-find" className="min-w-0 flex-1"><TextInput id="p-find" name="find" defaultValue={find} autoComplete="off" placeholder="Registered name" /></Field>
          <button type="submit" className={buttonClass("secondary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Search</button>
        </form>
        {hits && (hits.problem ? <p className="text-[15px]">{hits.problem}</p>
          : !hits.rows.length ? <p className="text-[15px] text-muted">No registered horse matches &quot;{find}&quot;. Type the facts instead.</p>
          : (
            <ul className="grid gap-1.5" aria-label="Registry matches">
              {hits.rows.map((h) => {
                const p = new URLSearchParams({ reg: h.horse_id, horse: h.name });
                if (h.foaled) p.set("foal", h.foaled.slice(0, 4));
                if (h.sex) p.set("sex", h.sex.charAt(0));
                return (
                  <li key={h.horse_id}>
                    <Link href={`/sales/price?${p}`} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-3 py-2 text-ink no-underline hover:bg-side">
                      <span className="min-w-0 flex-1"><span className="block font-semibold long-text">{h.name}</span>
                        <span className="block text-[14px] text-muted">{[h.breed, sexLabel(h.sex), h.foaled ? `foaled ${h.foaled.slice(0, 4)}` : null].filter(Boolean).join(" · ")}</span></span>
                      <span className="text-[15px] font-semibold text-teal-dark">Price it</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))}
      </Card>
      <Card className="grid content-start gap-3">
        <h2 className="text-[19px]">Or type the facts</h2>
        <form method="get" className="grid gap-3 sm:grid-cols-2">
          <Field label="Sire (needed)" htmlFor="p-sire" className="sm:col-span-2"><TextInput id="p-sire" name="sire" required defaultValue={typed.sire} autoComplete="off" placeholder="e.g. SAMPLE DUSTY DRIFTER" /></Field>
          <Field label="Sex" htmlFor="p-sex">
            <Select id="p-sex" name="sex" defaultValue={typed.sex}>{SEXES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          </Field>
          <Field label="Foal year" htmlFor="p-foal"><TextInput id="p-foal" name="foal" defaultValue={typed.foal ?? ""} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="2025" /></Field>
          <Field label="Dam (optional)" htmlFor="p-dam"><TextInput id="p-dam" name="dam" defaultValue={typed.dam} autoComplete="off" /></Field>
          <Field label="Sire's sire (optional)" htmlFor="p-gs"><TextInput id="p-gs" name="gs" defaultValue={typed.gs} autoComplete="off" /></Field>
          <input type="hidden" name="horse" value={typed.horse} />
          <button type="submit" className={buttonClass("primary", "md", "w-full sm:col-span-2 md:w-auto md:justify-self-start")}>Price it</button>
        </form>
      </Card>
    </div>
  );
}

const CONF: Record<string, { tone: "ok" | "warn" | "neutral"; text: string }> = {
  high: { tone: "ok", text: "High confidence" }, medium: { tone: "warn", text: "Medium confidence" }, low: { tone: "neutral", text: "Low confidence" },
};

function Report({ r }: { r: PriceReport }) {
  const s = r.subject;
  const age = ageAt(s.foalYear, new Date().getUTCFullYear());
  const facts = [sexLabel(s.sex), s.foalYear ? `foaled ${s.foalYear}${age != null ? ` (${age === 0 ? "weanling" : `${age} yr`})` : ""}` : null].filter(Boolean).join(" · ");
  const sire = r.comparables.filter((c) => c.tier === "sire");
  const gs = r.comparables.filter((c) => c.tier === "grandsire");
  const conf = need(CONF[r.score.confidence], "CONF[r.score.confidence]");
  if (r.state === "error") return <ErrorState title="Sale results can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (r.state === "missing") return <EmptyState icon="database" title="Sale results aren't switched on yet" body="Prices and scores need the sale records. They appear here once those are connected." action={{ label: "Check a name meanwhile", href: "/sales/name-check" }} />;
  return (
    <>
      <Card className="grid gap-1">
        <p className="text-[14.5px] font-semibold text-muted">Pricing</p>
        <h2 className="text-[22px] long-text">{s.name ?? `A ${sexLabel(s.sex).toLowerCase() || "horse"} by ${s.sire}`}</h2>
        <p className="long-text">By {s.sire}{s.dam ? ` out of ${s.dam}` : ""}{s.grandsire ? `; sire's sire ${s.grandsire}` : ""}</p>
        {facts && <p className="text-[15px] text-muted">{facts}</p>}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="grid content-start gap-2" aria-labelledby="range-h">
          <h2 id="range-h" className="text-[19px]">Likely price range</h2>
          {!r.ranges.length ? <p className="text-muted">No comparable horse sold at auction on record, so there&apos;s no range yet.</p> : r.ranges.map((g) => (
            <div key={g.currency} className="grid gap-0.5">
              <p className="text-[28px] font-bold leading-tight tracking-[-0.02em] num">{money(g.low, g.currency)} – {money(g.high, g.currency)}</p>
              <p className="text-[15px] num">Median {money(g.median, g.currency)} · from {g.count} comparable {g.count === 1 ? "sale" : "sales"} in {g.currency}</p>
              <p className="text-[14.5px] text-muted">Sources: {g.sources.map(platformLabel).join(", ")}</p>
            </div>
          ))}
          <p><Badge tone={conf.tone}>{conf.text}</Badge></p>
          <p className="text-[14.5px] text-muted">The middle half of comparable sold prices (25th to 75th percentile). Currencies are kept apart, never converted.</p>
        </Card>

        <Card className="grid content-start gap-2" aria-labelledby="score-h">
          <h2 id="score-h" className="text-[19px]">Prospect score</h2>
          {r.score.score == null ? <p className="text-muted">Too little is known to score this horse. Add the foal year or dam, or try the sire&apos;s name as the sale companies spell it.</p> : (
            <p className="text-[40px] font-bold leading-none tracking-[-0.02em] num">{r.score.score}<span className="text-[19px] font-semibold text-muted"> / 100</span></p>
          )}
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">How the score is made</caption>
            <thead className="border-b border-line text-[14px] text-muted"><tr><th scope="col" className="py-1.5 pr-2 font-semibold">Factor</th><th scope="col" className="py-1.5 pr-2 text-right font-semibold">Weight</th><th scope="col" className="py-1.5 text-right font-semibold">Points</th></tr></thead>
            <tbody className="divide-y divide-line">
              {r.score.factors.map((f) => (
                <tr key={f.key} className="align-top">
                  <th scope="row" className="py-2 pr-2 font-normal"><span className="block font-semibold">{f.label}</span><span className="block text-[14px] text-muted">{f.why}</span></th>
                  <td className="py-2 pr-2 text-right num">{f.points == null ? <span className="text-muted">not used</span> : `${f.weight}%`}</td>
                  <td className="py-2 text-right font-semibold num">{f.points == null ? "–" : f.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[14.5px] text-muted">Weighted average of the factors we know (unknown ones are left out and the rest rescaled). It&apos;s an estimate from public sale and incentive records, not an appraisal. Have the horse seen in person and vetted.</p>
        </Card>
      </div>

      <section aria-labelledby="comp-h" className="grid gap-3">
        <h2 id="comp-h" className="text-[19px]">Comparable sales: by {s.sire}</h2>
        {sire.length ? <SaleResults rows={sire} caption={`Comparable sales by ${s.sire}`} /> : <p className="text-muted">No sales of {s.sire}&apos;s offspring on record. <Link href={`/sales?sire=${encodeURIComponent(s.sire)}`}>Search sale results by sire</Link></p>}
        {gs.length > 0 && (
          <>
            <h2 className="text-[19px]">Fewer than 5 sold, so also by the sire&apos;s sire, {s.grandsire}</h2>
            <SaleResults rows={gs} caption={`Comparable sales by ${s.grandsire}`} />
          </>
        )}
      </section>

      <PriceHistory sire={s.sire} stats={{ rows: r.sireStats, state: "ok" }} priceLink={false} note="From published sale results. Each year's figures stay in that sale's currency." />

      <Card className="grid gap-2" aria-labelledby="inc-h">
        <h2 id="inc-h" className="text-[19px]">{s.sire} in incentive programs</h2>
        {!r.programs.length ? <p className="text-muted">No incentive enrollments on record for {s.sire}.</p> : (
          <ul className="flex flex-wrap gap-1.5">
            {[...new Map(r.programs.map((p) => [p.program, p])).values()].map((p) => (
              <li key={p.program}><Badge tone="teal">{p.program} {r.programs.filter((x) => x.program === p.program).map((x) => x.year).sort().join(", ")}</Badge></li>
            ))}
          </ul>
        )}
        <p className="text-[14.5px] text-muted">From incentive program enrollment lists. <Link href={`/stallions/${encodeURIComponent(s.sire)}`}>See {s.sire}&apos;s stallion page</Link></p>
      </Card>
    </>
  );
}
