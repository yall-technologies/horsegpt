import { SureButton } from "@core/ui/confirm-button";
import type { Metadata } from "next";
import Link from "next/link";
import { PATTERNS, patternByKey } from "@/lib/rules/patterns";
import { ASSOCIATIONS, checkedLabel } from "@/lib/rules/associations";
import { listSavedPatterns } from "@/lib/data/rules";
import { PatternDrawing } from "@/components/rules/pattern-svg";
import { Practice } from "@/components/rules/practice";
import { OutLink } from "@/components/rules/rule-search";
import { buttonClass } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, TextArea, TextInput } from "@/components/care/fields";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Show patterns" };

const ERRORS: Record<string, string> = {
  title: "Give the pattern a name (2 to 120 letters).",
  need: "Add a photo or PDF, or paste a link.",
  link: "That link doesn't look right. It should start with https://",
  type: "Use a photo (JPG, PNG, WebP, HEIC) or a PDF.",
  big: "That file is over 20 MB. Send a smaller photo or PDF.",
  store: "The file didn't upload. Check your signal and try again.",
  save: "The pattern didn't save. Try again in a minute.",
};

export default async function PatternsPage({ searchParams }: { searchParams: Promise<{ o?: string; p?: string; saved?: string; removed?: string; err?: string }> }) {
  const sp = await searchParams;
  const pattern = patternByKey(sp.p ?? "barrels") ?? need(PATTERNS[0], "patterns");
  const saved = await listSavedPatterns();
  const official = ASSOCIATIONS.flatMap((a) => (a.patterns ?? []).map((l) => ({ a, l })));
  const err = sp.err ? ERRORS[sp.err] ?? ERRORS.save : null;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <p><Link href="/rules" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All rules</Link></p>
      <PageHeader title="Show patterns" sub="Standard speed patterns with their measurements, a practice mode that reads the steps aloud, and links to official pattern books." />

      <nav aria-label="Patterns">
        <ul className="flex flex-wrap gap-2">
          {PATTERNS.map((p) => (
            <li key={p.key}>
              <Link href={`/rules/patterns?p=${p.key}`} aria-current={p.key === pattern.key ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold no-underline ${p.key === pattern.key ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-side text-ink hover:bg-soft"}`}>
                {p.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
        <section aria-labelledby="pat-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <h2 id="pat-h" className="text-[19px]">{pattern.name}</h2>
          <div className="grid justify-items-center"><PatternDrawing k={pattern.key} /></div>
          <h3 className="text-[16px]">Measurements</h3>
          <ul className="grid list-disc gap-1 pl-6">{pattern.measurements.map((m) => <li key={m}>{m}</li>)}</ul>
          {pattern.note && <p className="text-[15px] text-muted">{pattern.note}</p>}
          <p className="text-[15px] text-muted">Shows may shorten a pattern to fit the arena. The rulebook of the show you enter always wins.</p>
          <div className="grid gap-1 text-[15px]">
            <span className="font-semibold">Sources</span>
            <ul className="grid gap-1">{pattern.sources.map((s) => <li key={s.url}><OutLink link={s} /></li>)}</ul>
          </div>
        </section>
        <Practice key={pattern.key} name={pattern.name} steps={pattern.steps} />
      </div>

      <section id="official" aria-labelledby="official-h" className="grid scroll-mt-20 gap-2">
        <h2 id="official-h" className="text-[19px]">Official pattern books</h2>
        <p className="text-muted">Reining, cow horse and rodeo patterns are published by the associations. They open on the association&rsquo;s site.</p>
        <ul className="grid gap-1.5">
          {official.map(({ a, l }) => <li key={`${a.key}-${l.label}`} className={sp.o === a.key ? "rounded-[10px] border border-gold bg-gold-soft px-3 py-1.5" : undefined}><span className="font-semibold">{a.short}: </span><OutLink link={l} /></li>)}
        </ul>
      </section>

      <section aria-labelledby="mine-h" className="grid gap-3">
        <h2 id="mine-h" className="text-[19px]">Your saved patterns</h2>
        {sp.saved && <p role="status" className="notice">Pattern saved to your notes.</p>}
        {sp.removed && <p role="status" className="notice">Pattern removed.</p>}
        {err && <p role="alert" className="error-box">{err}</p>}
        {saved.state === "error" ? <ErrorState title="Your saved patterns didn't load" body="Nothing is lost. Reload the page to try again." />
          : saved.state === "missing" ? <p className="text-muted">Saving patterns isn&rsquo;t switched on yet.</p>
          : saved.rows.length === 0 ? <p className="text-muted" data-testid="no-saved">No saved patterns yet. Save a class pattern from a show bill, a photo of the posted pattern, or a link.</p>
          : (
            <ul className="grid gap-2">
              {saved.rows.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{s.title}</span>
                    <span className="block text-[15px] text-muted">{[s.discipline, `saved ${checkedLabel(s.created_at.slice(0, 10))}`].filter(Boolean).join(" · ")}</span>
                    {s.note && <span className="block text-[15px] long-text">{s.note}</span>}
                    <span className="flex flex-wrap gap-x-4">
                      {s.file_url && <a href={s.file_url} target="_blank" rel="noopener noreferrer">Open {s.file_name ?? "file"}</a>}
                      {s.link_url && <a href={s.link_url} target="_blank" rel="noopener noreferrer">Open link</a>}
                    </span>
                  </span>
                  <form method="post" action="/api/rules/patterns">
                    <input type="hidden" name="action" value="delete" />
                    <input type="hidden" name="id" value={s.id} />
                    <SureButton type="submit" variant="ghost" size="sm" icon="trash" aria-label={`Remove ${s.title}`}>Remove</SureButton>
                  </form>
                </li>
              ))}
            </ul>
          )}

        {saved.state !== "missing" && (
          <form method="post" action="/api/rules/patterns" encType="multipart/form-data" className="grid gap-3 rounded-[16px] border border-line bg-side p-4" aria-labelledby="save-h">
            <h3 id="save-h" className="text-[17px]">Save a pattern</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Name" htmlFor="sp-title"><TextInput id="sp-title" name="title" required minLength={2} maxLength={120} placeholder="e.g. NRHA Pattern 5, Saturday" /></Field>
              <Field label="Class or discipline (optional)" htmlFor="sp-disc"><TextInput id="sp-disc" name="discipline" maxLength={60} placeholder="e.g. Ranch riding" /></Field>
            </div>
            <Field label="Photo or PDF (optional)" htmlFor="sp-file" hint="Up to 20 MB. Kept private in your files."><TextInput id="sp-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="py-2" /></Field>
            <Field label="Or a link (optional)" htmlFor="sp-link"><TextInput id="sp-link" name="link" type="url" maxLength={500} placeholder="https://" /></Field>
            <Field label="Notes (optional)" htmlFor="sp-note"><TextArea id="sp-note" name="note" maxLength={1000} rows={2} /></Field>
            <div><button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="plus" size={20} />Save pattern</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
