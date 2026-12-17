import type { Metadata } from "next";
import Link from "next/link";
import { getStallion, type StallionProgram } from "@/lib/data/stallions";
import { centsLabel, dayLabel, methodLabel, nameKey, parseDueDate, programSlug } from "@/lib/incentives";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { EntityLinkCard } from "@/components/entities/bits";
import { BackLink, PriceStats, SourceLink } from "@/components/stallions/bits";

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  return { title: nameKey(decodeURIComponent(name)).slice(0, 60) || "Stallion" };
}

const dateText = (s: string | null) => {
  const iso = parseDueDate(s);
  return iso ? dayLabel(iso) : s ?? "";
};

// One stallion: incentive programs by year, member stud info, mares sold in foal to him, offspring sale prices.
export default async function StallionPage({ params }: { params: Promise<{ name: string }> }) {
  const { name: raw } = await params;
  const s = await getStallion(decodeURIComponent(raw));
  const states = [s.memberState, s.programsState, s.inFoalState, s.statsState];
  if (!s.name) return <EmptyState className="mt-4" icon="horse" title="No stallion here" action={{ label: "Find a stallion", href: "/stallions" }} />;
  if (states.every((x) => x === "error")) {
    return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4"><BackLink href="/stallions">Stallions</BackLink><ErrorState title="This stallion page didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  }
  if (states.every((x) => x === "missing")) {
    return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4"><BackLink href="/stallions">Stallions</BackLink>
      <EmptyState icon="horse" title="Stallion pages aren't switched on yet" body="They fill in from the incentive programs' stallion lists and public sale results." action={{ label: "See incentive programs", href: "/incentives" }} /></div>;
  }
  const nothing = !s.member && !s.programs.length && !s.inFoal.length && !s.stats.some((x) => x.sold);
  const m = s.member;
  const book = m ? `/breeding/new?stallion=${encodeURIComponent(m.animal_id)}` : `/breeding/new?stallion_name=${encodeURIComponent(s.name)}`;

  // Programs grouped by year, newest first.
  const byYear = new Map<string, StallionProgram[]>();
  for (const p of s.programs) byYear.set(p.year, [...(byYear.get(p.year) ?? []), p]);
  const years = [...byYear.keys()].sort((a, b) => b.localeCompare(a));
  const programNames = [...new Set(s.programs.map((p) => p.program))];
  const sub = [
    programNames.length ? `${programNames.length} incentive ${programNames.length === 1 ? "program" : "programs"}` : null,
    years.length ? `${years[years.length - 1]}–${years[0]}` : null,
    m ? "Standing with a member" : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <BackLink href="/stallions">Stallions</BackLink>
      <PageHeader title={s.name} sub={sub || "Stallion"}
        action={<ButtonLink href={book} variant="primary" icon="heart" className="max-md:hidden">Request a breeding</ButtonLink>} />
      <ButtonLink href={book} variant="primary" icon="heart" className="-mt-3 w-full md:hidden">Request a breeding</ButtonLink>

      {nothing && (
        <EmptyState icon="search" title="We don't have records for this stallion yet"
          body="He isn't on an incentive program's list we hold, and no member stands him. Check the spelling of the registered name."
          action={{ label: "Find a stallion", href: "/stallions" }} />
      )}

      {m && (
        <section aria-labelledby="stud-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <h2 id="stud-h" className="text-[19px]">Standing at stud</h2>
          <dl className="grid gap-x-6 gap-y-2 text-[16px] sm:grid-cols-2">
            <div><dt className="text-[14.5px] font-semibold text-muted">Stud fee</dt><dd className="font-semibold num">{m.fee_cents != null ? `${centsLabel(m.fee_cents)}${m.fee_year ? ` for ${m.fee_year}` : ""}` : "On request"}</dd></div>
            <div><dt className="text-[14.5px] font-semibold text-muted">Standing at</dt><dd>
              {m.standing_profile_slug ? <Link href={`/profiles/${encodeURIComponent(m.standing_profile_slug)}`} className="underline">{m.station_name ?? "Farm page"}</Link> : m.station_name ?? "Not listed"}
              {m.state ? `, ${m.state}` : ""}
            </dd></div>
            <div><dt className="text-[14.5px] font-semibold text-muted">Breeding methods</dt><dd>{m.methods?.length ? m.methods.map(methodLabel).join(", ") : "Ask the station"}</dd></div>
            <div><dt className="text-[14.5px] font-semibold text-muted">About him</dt><dd>{[m.color, m.breed, m.foal_year ? `foaled ${m.foal_year}` : null].filter(Boolean).join(", ") || "Not listed"}</dd></div>
          </dl>
          <p className="text-[15px] text-muted">Fee and methods are set by the member who stands him. HorseGPT doesn&apos;t take payment; you pay the stallion owner directly.</p>
          {m.standing_profile_slug && (
            <p><Link href={`/messages/new?profile=${encodeURIComponent(m.standing_profile_slug)}`} className="inline-flex min-h-12 items-center gap-2 font-semibold underline"><Icon name="envelope" size={18} />Message about booking</Link></p>
          )}
        </section>
      )}

      <section aria-labelledby="prog-h" className="grid gap-3">
        <h2 id="prog-h">Incentive programs by year</h2>
        {s.programsState === "error" ? <ErrorState title="Programs can't be read right now" body="Try again in a minute." />
          : !years.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No incentive program lists him{s.programsState === "missing" ? " yet: this part isn't switched on" : ""}. <Link href="/incentives" className="underline">See all programs</Link>.</p>
          : (
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {years.slice(0, 8).map((y) => (
                <li key={y} className="grid gap-1 px-4 py-3 md:grid-cols-[72px_1fr] md:items-center md:px-5">
                  <h3 className="text-[17px] num">{y}</h3>
                  <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
                    {byYear.get(y)!.map((p) => (
                      <li key={p.program} className="inline-flex flex-wrap items-center gap-x-1.5 text-[15.5px]">
                        <Link href={`/incentives/${programSlug(p.program)}`} className="inline-flex min-h-11 items-center font-semibold underline">{p.program}</Link>
                        {p.status && !/^enrolled/i.test(p.status) && <span className="text-muted">({p.status})</span>}
                        {p.source_url && /^https?:\/\//.test(p.source_url) && (
                          <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center rounded-[8px] bg-soft px-1.5 text-[13px] font-semibold text-teal-dark no-underline hover:bg-line">
                            source<span className="sr-only">: {p.program} {y} stallion list (opens in a new tab)</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        <p className="text-[15px] text-muted">From each program&apos;s published stallion list (&ldquo;source&rdquo; opens it). Always check the program&apos;s own rules before you breed. <Link href="/incentives/check">Check a foal&apos;s eligibility</Link>.</p>
      </section>

      <section aria-labelledby="sale-h" className="grid gap-3">
        <h2 id="sale-h">Offspring at auction</h2>
        {s.statsState === "error" ? <ErrorState title="Sale prices can't be read right now" body="Try again in a minute." />
          : !s.stats.some((x) => x.sold) ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No offspring sale results on file{s.statsState === "missing" ? " yet: this part isn't switched on" : ""}.</p>
          : <PriceStats rows={s.stats} caption="Sale prices of his foals by sale year, from public sale results." />}
        {s.stats.some((x) => x.sold) && <p className="-mt-1 text-[15px]"><Link href={`/sales?sire=${encodeURIComponent(s.name)}`}>See each sale result and its source</Link></p>}
      </section>

      <section aria-labelledby="foal-h" className="grid gap-3">
        <h2 id="foal-h">Mares sold in foal to him</h2>
        {s.inFoalState === "error" ? <ErrorState title="In-foal sales can't be read right now" body="Try again in a minute." />
          : !s.inFoal.length ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">None on file{s.inFoalState === "missing" ? " yet: this part isn't switched on" : ""}.</p>
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {s.inFoal.map((f, i) => (
                <li key={`${f.mare}-${i}`} className="grid gap-0.5 px-4 py-3 md:px-5">
                  <p className="font-semibold long-text">{f.mare}</p>
                  <p className="text-[15px] text-muted">{[f.sale_name, f.sale_date ? dateText(f.sale_date) : null, f.hip ? `Hip ${f.hip}` : null, f.last_service_date ? `Last bred ${dateText(f.last_service_date)}` : null].filter(Boolean).join(" · ")}</p>
                  <p className="text-[15px]"><SourceLink href={f.source_url} label="Sale result" /></p>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section aria-labelledby="more-h" className="grid gap-2">
        <h2 id="more-h">More about him</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <li><EntityLinkCard name={s.name} kind="horse" /></li>
          <li><Link href={s.sireKey ? `/sires/${encodeURIComponent(s.sireKey)}` : `/sires?q=${encodeURIComponent(s.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink">
            <Icon name="ribbon" className="text-teal" /><span className="flex-1 font-semibold">Offspring results (sire page)</span><Icon name="chevronRight" className="text-muted" /></Link></li>
          <li><Link href={`/horses?q=${encodeURIComponent(s.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink">
            <Icon name="horse" className="text-teal" /><span className="flex-1 font-semibold">Pedigree and registry record</span><Icon name="chevronRight" className="text-muted" /></Link></li>
        </ul>
        {!m && <p className="text-[15px] text-muted"><Badge>Not standing with a member</Badge> A breeding request saves the stallion by name on your breeding record; contact his station yourself.</p>}
      </section>
    </div>
  );
}
