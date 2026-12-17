import type { Metadata } from "next";
import Link from "next/link";
import { checkEligibility, myHorsesForCheck, myNominations, type CheckResult } from "@/lib/data/stallions";
import { dayLabel, nameKey, nominationYear, parseFoalYear, programSlug, stallionHref, usd, verdictText } from "@/lib/incentives";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { BackLink, SourceLink } from "@/components/stallions/bits";
import { NominationCard } from "@/components/stallions/nomination-card";
import { NominateForm } from "@/components/stallions/nominate-form";

export const metadata: Metadata = { title: "Check incentive eligibility" };

type SP = { horse?: string; name?: string; sire?: string; year?: string; program?: string };
const PAID: Record<string, string> = { unpaid: "Not paid yet", partial: "Partly paid", paid: "Paid", not_needed: "No fee needed" };

// Is my horse eligible? Pick one of my horses or type horse + sire + foal year -> one verdict per program, in plain words.
// From a verdict the member can save a nomination record on their own horse.
export default async function CheckPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const mine = await myHorsesForCheck();
  // ?horse= is one of my horses' ids, or a name typed in a sentence ("nominate Dobe for the futurity").
  const horseParam = (sp.horse ?? "").trim().slice(0, 120);
  const picked = mine.rows.find((h) => h.id === horseParam) ?? (horseParam ? mine.rows.find((h) => nameKey(h.name) === nameKey(horseParam)) ?? null : null);
  const name = (sp.name ?? "").trim().slice(0, 120) || picked?.name || (picked ? "" : horseParam);
  const sire = (sp.sire ?? "").trim().slice(0, 120) || picked?.sire || "";
  const year = parseFoalYear(sp.year) ?? picked?.foal_year ?? null;
  const asked = Boolean(name || sire);
  const yearBad = Boolean(sp.year?.trim()) && parseFoalYear(sp.year) == null;
  const [r, noms] = await Promise.all([
    asked ? checkEligibility(name, sire, year) : Promise.resolve(null),
    picked ? myNominations(picked.id) : Promise.resolve(null),
  ]);
  // A typed horse counts as mine only when it matches one of my horses by name.
  const ownHorse = picked ?? mine.rows.find((h) => nameKey(h.name) === nameKey(name)) ?? null;
  const savedKey = new Set((noms?.rows ?? []).map((n) => `${String(n.program_name ?? "").toLowerCase()}|${n.year ?? ""}`));
  const focus = sp.program ? sp.program.toLowerCase().trim() : null;
  const rowsAll = r && r.state === "ok" ? r.rows : [];
  const focusRow = focus ? rowsAll.find((c) => (c.slug ?? programSlug(c.row.program)) === focus || c.row.program.toLowerCase() === focus)
    ?? rowsAll.find((c) => c.row.program.toLowerCase().includes(focus) || focus.includes(c.row.program.toLowerCase())) : null;

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <BackLink href="/incentives">Incentive programs</BackLink>
      <PageHeader title="Is my horse eligible?" sub="Pick one of your horses, or type the horse, sire and foal year. We check every incentive program we hold." />

      {asked ? (
        <details className="rounded-[16px] border border-line bg-side">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold text-teal-dark"><Icon name="pencil" size={18} />Check a different horse</summary>
          <div className="px-3.5 pb-3.5 md:px-4 md:pb-4">
          <form method="get" aria-label="Check eligibility" className="grid gap-3">
            {sp.program && <input type="hidden" name="program" value={sp.program} />}
            {mine.rows.length > 0 && (
              <Field label="One of my horses" htmlFor="ck-h" hint="Fills in the name, sire and foal year from your horse's record.">
                <Select id="ck-h" name="horse" defaultValue={picked?.id ?? ""} aria-describedby="ck-h-hint">
                  <option value="">Pick a horse</option>
                  {mine.rows.map((h) => <option key={h.id} value={h.id}>{h.name}{h.foal_year ? ` (${h.foal_year})` : ""}</option>)}
                </Select>
              </Field>
            )}
            <fieldset className="grid gap-3">
              <legend className="mb-1 font-semibold">{mine.rows.length ? "Or type it in" : "Your horse"}</legend>
              <div className="grid gap-3 md:grid-cols-[2fr_2fr_1fr]">
                <Field label="Horse name" htmlFor="ck-n"><TextInput id="ck-n" name="name" defaultValue={sp.name ?? ""} placeholder={picked?.name ?? "Registered name"} autoComplete="off" /></Field>
                <Field label="Sire" htmlFor="ck-s"><TextInput id="ck-s" name="sire" defaultValue={sp.sire ?? ""} placeholder={picked?.sire ?? "Sire's registered name"} autoComplete="off" /></Field>
                <Field label="Foal year" htmlFor="ck-y"><TextInput id="ck-y" name="year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={sp.year ?? ""} placeholder={picked?.foal_year ? String(picked.foal_year) : "2024"} aria-invalid={yearBad || undefined} /></Field>
              </div>
            </fieldset>
            <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto md:justify-self-start")}><Icon name="check" size={20} />Check eligibility</button>
          </form>
          </div>
        </details>
      ) : (
        <div className="rounded-[16px] border border-line bg-side p-3.5 md:p-4">
          <form method="get" aria-label="Check eligibility" className="grid gap-3">
            {sp.program && <input type="hidden" name="program" value={sp.program} />}
            {mine.rows.length > 0 && (
              <Field label="One of my horses" htmlFor="ck-h" hint="Fills in the name, sire and foal year from your horse's record.">
                <Select id="ck-h" name="horse" defaultValue={picked?.id ?? ""} aria-describedby="ck-h-hint">
                  <option value="">Pick a horse</option>
                  {mine.rows.map((h) => <option key={h.id} value={h.id}>{h.name}{h.foal_year ? ` (${h.foal_year})` : ""}</option>)}
                </Select>
              </Field>
            )}
            <fieldset className="grid gap-3">
              <legend className="mb-1 font-semibold">{mine.rows.length ? "Or type it in" : "Your horse"}</legend>
              <div className="grid gap-3 md:grid-cols-[2fr_2fr_1fr]">
                <Field label="Horse name" htmlFor="ck-n"><TextInput id="ck-n" name="name" defaultValue={sp.name ?? ""} placeholder={picked?.name ?? "Registered name"} autoComplete="off" /></Field>
                <Field label="Sire" htmlFor="ck-s"><TextInput id="ck-s" name="sire" defaultValue={sp.sire ?? ""} placeholder={picked?.sire ?? "Sire's registered name"} autoComplete="off" /></Field>
                <Field label="Foal year" htmlFor="ck-y"><TextInput id="ck-y" name="year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} defaultValue={sp.year ?? ""} placeholder={picked?.foal_year ? String(picked.foal_year) : "2024"} aria-invalid={yearBad || undefined} /></Field>
              </div>
            </fieldset>
            <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto md:justify-self-start")}><Icon name="check" size={20} />Check eligibility</button>
          </form>
        </div>
      )}
      {yearBad && <p role="alert" className="error-box">Foal year should be four digits, like 2024. We checked without it.</p>}

      {!asked ? (
        <EmptyState icon="ribbon" title="Pick a horse to check" body="You'll get one answer per program: eligible, sire enrolled but foal not nominated (with the next deadline and fee), or not enrolled." />
      ) : r!.state === "error" ? (
        <ErrorState title="Eligibility can't be checked right now" body="Nothing is lost. Try again in a minute." />
      ) : r!.state === "missing" ? (
        <EmptyState icon="ribbon" title="Eligibility checks aren't switched on yet" body="They use the programs' published stallion and foal lists. Until then, check each program's website." action={{ label: "See incentive programs", href: "/incentives" }} />
      ) : !r!.rows.length ? (
        sire ? (
          <EmptyState icon="search" title={`No program lists ${name || "this horse"} yet`} body={`We found no program with ${sire} enrolled or ${name || "this horse"} nominated. Check the spelling, or check each program's website.`} action={{ label: "See incentive programs", href: "/incentives" }} />
        ) : (
          <EmptyState icon="search" title="Add the sire to check" body={`Programs list horses by their sire. Add ${name || "the horse"}'s sire and foal year, then check again.`} action={{ label: "See incentive programs", href: "/incentives" }} />
        )
      ) : (
        <section aria-labelledby="res-h" className="grid gap-3">
          <h2 id="res-h" className="long-text">
            {name ? nameKey(name) : "Your horse"}
            <span className="block text-[16px] font-normal text-muted">
              {sire ? <>by <Link href={stallionHref(sire)}>{nameKey(sire)}</Link></> : "Sire not given"}, {year ? `foaled ${year}` : "foal year not given"}
            </span>
          </h2>
          {focus && focusRow && (() => {
            const v = verdictText(focusRow.row, year, focusRow.next);
            const ny = nominationYear(focusRow.row, year) ?? new Date().getUTCFullYear();
            return (
              <NominationCard animalId={ownHorse && focusRow.row.verdict !== "not_enrolled" ? ownHorse.id : null} horse={ownHorse?.name ?? (name ? nameKey(name) : "your horse")}
                program={focusRow.row.program} year={ny} verdict={v.title} tone={v.tone === "ok" ? "ok" : v.tone === "warn" ? "warn" : "neutral"} line={v.line}
                fee={focusRow.next?.amountText ?? null} deadline={focusRow.next?.due ? dayLabel(focusRow.next.due) : null}
                saved={savedKey.has(`${focusRow.row.program.toLowerCase()}|${ny}`)} />
            );
          })()}
          {focus && !focusRow && <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-2.5">We don&apos;t hold a program called &ldquo;{sp.program}&rdquo;. Every program we check is listed below.</p>}
          <Summary rows={r!.rows} />
          <ul className="grid gap-3">
            {r!.rows.map((c) => (
              <Verdict key={c.row.program} c={c} year={year} focus={focus}
                own={ownHorse && c.row.verdict !== "not_enrolled" ? { id: ownHorse.id, name: ownHorse.name } : null}
                saved={savedKey.has(`${c.row.program.toLowerCase()}|${nominationYear(c.row, year) ?? ""}`)} />
            ))}
          </ul>
          {!ownHorse && <p className="text-[15px] text-muted">To keep a nomination record, <Link href="/horses">add this horse to My horses</Link> and check it again.</p>}
          <p className="rounded-[12px] border border-line bg-card px-3.5 py-3 text-[15px]">
            Always check the program&apos;s own rules. These answers come from each program&apos;s published stallion and foal lists, which can lag behind.
            Rule used: sire enrolled for the breeding year (foal year minus 1) or the foal year, and foal nominated.
          </p>
        </section>
      )}

      {picked && noms && noms.rows.length > 0 && (
        <section aria-labelledby="noms-h" className="grid gap-2">
          <h2 id="noms-h">Saved nominations for {picked.name}</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {noms.rows.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="font-semibold">{n.program_name ?? "Program"}{n.year ? <span className="font-normal text-muted num"> · {n.year}</span> : null}</span>
                <Badge tone={n.paid_status === "paid" || n.paid_status === "not_needed" ? "ok" : "warn"}>{PAID[n.paid_status] ?? n.paid_status}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Summary({ rows }: { rows: CheckResult[] }) {
  const n = (v: string) => rows.filter((r) => r.row.verdict === v).length;
  const e = n("eligible"), s = n("sire_enrolled"), x = n("not_enrolled");
  return <p className="text-[16px] num">{e} eligible · {s} sire enrolled, foal not nominated · {x} not enrolled</p>;
}

function Verdict({ c, year, own, saved, focus }: { c: CheckResult; year: number | null; own: { id: string; name: string } | null; saved: boolean; focus: string | null }) {
  const v = verdictText(c.row, year, c.next);
  const slug = c.slug ?? programSlug(c.row.program);
  const isFocus = focus != null && (focus === slug || focus === c.row.program.toLowerCase());
  return (
    <li className={`grid gap-2 rounded-[16px] border bg-card p-4 md:p-5 ${isFocus ? "border-teal" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[17px]"><Link href={`/incentives/${encodeURIComponent(slug)}`}>{c.row.program}</Link></h3>
        <Badge tone={v.tone === "ok" ? "ok" : v.tone === "warn" ? "warn" : "neutral"}>{v.title}</Badge>
      </div>
      <p className="text-[16.5px] font-semibold">{v.line}</p>
      {c.row.payouts_count ? <p className="text-[15px] num">{c.row.payouts_count} {c.row.payouts_count === 1 ? "payout" : "payouts"} on file{c.row.payouts_total ? `, ${usd(c.row.payouts_total)} counted` : ""}</p> : null}
      {c.row.note && <p className="text-[15px] text-muted">{c.row.note}</p>}
      <p className="flex flex-wrap gap-x-4 text-[15px]">
        <SourceLink href={c.row.source_url} label="Program's list" />
        {c.next?.source_url && <SourceLink href={c.next.source_url} label="Fee list" />}
      </p>
      {own && <NominateForm animalId={own.id} horse={own.name} program={c.row.program} year={nominationYear(c.row, year)} saved={saved} />}
    </li>
  );
}
