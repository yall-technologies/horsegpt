import type { Metadata } from "next";
import Link from "next/link";
import { listPrograms, stallionDirectory, PAGE_SIZE } from "@/lib/data/stallions";
import { METHODS, recentYears } from "@/lib/incentives";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { myHorses, isMareLike } from "@/lib/data/breeding";
import { Pager, StallionCardLink } from "@/components/stallions/bits";

export const metadata: Metadata = { title: "Stallions" };

const STATES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

type SP = { mare?: string; q?: string; program?: string; year?: string; method?: string; state?: string; page?: string };

// Find a stallion: members' stallions standing at stud plus every stallion enrolled in an incentive program.
export default async function StallionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const years = recentYears(10);
  const f = {
    q: (sp.q ?? "").trim().slice(0, 80),
    program: (sp.program ?? "").trim().slice(0, 120),
    year: years.includes(Number(sp.year)) ? Number(sp.year) : null,
    method: sp.method && sp.method in METHODS ? sp.method : "",
    state: sp.state && STATES.includes(sp.state.toUpperCase()) ? sp.state.toUpperCase() : "",
    page: Math.max(1, Math.min(200, Number(sp.page) || 1)),
  };
  const [r, progs] = await Promise.all([stallionDirectory(f), listPrograms()]);
  // ?mare=Dobe: the list is for her. Each stallion gets a "Plan this cross" link that opens both pedigrees side by side.
  const mareName = (sp.mare ?? "").trim().slice(0, 120);
  const mares = mareName ? await myHorses() : null;
  const ownMare = mareName ? mares?.rows.find((h) => isMareLike(h) && h.name.trim().toLowerCase() === mareName.toLowerCase()) ?? null : null;
  const planHref = (stallion: string) => `/breeding/plan?${new URLSearchParams({ ...(ownMare ? { m: `a:${ownMare.id}` } : {}), mn: mareName, sn: stallion })}`;
  const filtered = Boolean(f.q || f.program || f.year || f.method || f.state);
  const qs = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ mare: (sp.mare ?? "").trim().slice(0, 120), q: f.q, program: f.program, year: f.year ? String(f.year) : "", method: f.method, state: f.state })) if (v) p.set(k, v);
    if (page > 1) p.set("page", String(page));
    const s = p.toString();
    return s ? `/stallions?${s}` : "/stallions";
  };
  const from = (f.page - 1) * PAGE_SIZE + 1;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <PageHeader title="Stallions" sub="Stallions standing with members, and every stallion enrolled in an incentive program. Open one for programs, fees and offspring sale prices." />

      {mareName && (
        <p role="status" className="rounded-[12px] border border-line bg-side px-3.5 py-3">
          Finding a stallion for <span className="font-semibold">{mareName}</span>{ownMare ? "" : " (she isn't in My horses yet, so her pedigree is looked up by name)"}.
          The list isn&apos;t ranked: tap <span className="font-semibold">Plan this cross</span> on any stallion to see shared ancestors and the foal&apos;s inbreeding.
        </p>
      )}
      <form method="get" role="search" aria-label="Find a stallion" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-side p-3.5 md:grid-cols-[2fr_2fr_1fr] lg:grid-cols-[1.5fr_1.6fr_128px_1.3fr_128px_auto] lg:items-end">
        {mareName && <input type="hidden" name="mare" value={mareName} />}
        <Field label="Stallion name" htmlFor="st-q" className="col-span-2 md:col-span-1"><TextInput id="st-q" name="q" defaultValue={f.q} autoComplete="off" placeholder="Registered name" /></Field>
        <Field label="Incentive program" htmlFor="st-p" className="col-span-2 md:col-span-1">
          <Select id="st-p" name="program" defaultValue={f.program}>
            <option value="">Any program</option>
            {progs.rows.map((p) => <option key={p.program_slug} value={p.program}>{p.program}</option>)}
          </Select>
        </Field>
        <Field label="Year" htmlFor="st-y">
          <Select id="st-y" name="year" defaultValue={f.year ? String(f.year) : ""}>
            <option value="">Any year</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        <Field label="Breeding method" htmlFor="st-m">
          <Select id="st-m" name="method" defaultValue={f.method}>
            <option value="">Any method</option>
            {Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="State" htmlFor="st-s">
          <Select id="st-s" name="state" defaultValue={f.state}>
            <option value="">Any state</option>
            {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
        <button type="submit" className={buttonClass("primary", "md", "w-full lg:w-auto")}><Icon name="search" size={20} />Find</button>
      </form>
      {filtered && <p className="-mt-1 text-[15px]"><Link href={mareName ? `/stallions?mare=${encodeURIComponent(mareName)}` : "/stallions"}>Clear filters</Link></p>}
      {(f.method || f.state) && <p className="-mt-2 text-[15px] text-muted">Breeding method and state only cover stallions standing with members, so registry-only stallions are hidden.</p>}

      {r.state === "error" && !r.cards.length ? (
        <ErrorState title="Stallions can't be read right now" body={<>Nothing is lost. Try again in a minute. <Link href="/incentives" className="underline">Incentive programs</Link> may still open.</>} />
      ) : r.state === "missing" ? (
        <EmptyState icon="horse" title="The stallion directory isn't switched on yet" body="It fills in from members' stallions standing at stud and the incentive programs' stallion lists." action={{ label: "See incentive programs", href: "/incentives" }} />
      ) : !r.cards.length ? (
        <EmptyState icon="search" title={filtered ? "No stallions match these filters" : "No stallions yet"}
          body={filtered ? "Check the spelling of the registered name, or try any year and any program." : "Members' stallions show here once they stand a stallion at stud."}
          action={filtered ? { label: "Clear filters", href: "/stallions" } : { label: "See incentive programs", href: "/incentives" }} />
      ) : (
        <section aria-labelledby="st-list" className="grid gap-3">
          <h2 id="st-list" className="text-[17px]">
            {r.pages > 1 ? `Showing ${from}–${from + r.cards.length - 1} of about ${r.total} stallions` : `${r.cards.length} ${r.cards.length === 1 ? "stallion" : "stallions"}`}
          </h2>
          {r.state === "error" || r.registryState === "error" || r.memberState === "error" ? (
            <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-2.5 text-[15px]">
              Some stallions couldn&apos;t be read just now, so this list may be short. Try again in a minute.
            </p>
          ) : null}
          <ul className="grid gap-2 md:grid-cols-2">
            {r.cards.map((c) => <li key={c.key} className="grid gap-1.5"><StallionCardLink c={c} />
              {mareName && <Link href={planHref(c.name)} className={buttonClass("secondary", "md", "min-h-12 w-full")}><Icon name="heart" size={20} />Plan this cross with {mareName}</Link>}</li>)}
          </ul>
          <Pager page={f.page} pages={r.pages} href={qs} />
          <p className="text-[15px] text-muted">
            Program enrollment comes from each program&apos;s published stallion lists; open a stallion for the source of each year.
            Fees and methods are set by the member who stands him. <Link href="/incentives/check">Check if your horse is eligible</Link>.
          </p>
        </section>
      )}
    </div>
  );
}
