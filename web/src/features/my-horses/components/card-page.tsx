import type { ReactNode } from "react";
import { PrintButton } from "@/components/riding/print-button";
import { fmtDay } from "@/lib/care-dates";
import { Icon, Photo } from "@core/ui";
import { Logo } from "@core/ui/logo";
import type { CardView } from "../domain/card";
import { callLink, looksLike, tagToken } from "../domain/tag-view";
import { openCard } from "../services/open-card";

const DOLLAR = 100;
const PAPER = { coggins: "Coggins", health_certificate: "Health certificate" } as const;
const money = (cents: number) => (cents / DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });
const Frame = ({ children }: { children: ReactNode }) => <main id="main" className="mx-auto grid min-h-dvh max-w-[640px] content-start gap-6 bg-main px-5 pb-12 pt-6"><Logo />{children}</main>;
const Part = ({ title, rows }: { title: string; rows: string[] | null }) => rows && (
  <section className="grid gap-1"><h2>{title}</h2>{rows.length ? <ul className="divide-y divide-line">{rows.map((r) => <li key={r} className="py-2 long-text">{r}</li>)}</ul> : <p className="text-muted">Nothing to show.</p>}</section>
);
const parts = (h: CardView): [string, string[] | null][] => [
  ["Papers", h.papers && h.papers.map((p) => `${PAPER[p.kind]}: ${fmtDay(p.occurred_on)}${p.expires_on ? ` to ${fmtDay(p.expires_on)}` : ""}`)],
  ["Registration", h.numbers && h.numbers.map((n) => [n.registry, n.value].filter(Boolean).join(" "))],
  ["Milestones", h.milestones && h.milestones.map((m) => `${fmtDay(m.happened_on)}: ${m.title}`)],
  ["Results", h.results && h.results.map((r) => [r.starts_on && fmtDay(r.starts_on), r.event, r.class, r.place && `place ${r.place}`, r.time_text ?? r.score, r.money_cents && money(r.money_cents)].filter(Boolean).join(", "))],
];

/** The page a horse card's link opens, for anyone, with or without an account. */
export async function CardPage({ params }: { params: Promise<{ token: string }> }) {
  const token = tagToken((await params).token);
  const found = token ? await openCard(token) : null;
  if (found === "down") return <Frame><h1>This card didn&rsquo;t load</h1><p role="alert">Check your signal and open it again.</p></Frame>;
  if (!found) return <Frame><h1>This card is closed</h1><p>Its last day passed, or the owner closed it. Ask them for a new link.</p></Frame>;
  const { view: h, photoUrl } = found;
  const name = h.barn_name || h.name;
  return (
    <Frame>
      <header className="grid gap-3">
        <Photo src={photoUrl} alt={`Photo of ${name}`} className="aspect-[4/3] w-full rounded-[16px] object-cover" />
        <h1 className="long-text">{name}</h1>
        {name !== h.name && <p className="long-text">{h.name}</p>}
        <p className="long-text">{looksLike(h)}</p>
        {h.markings && <p className="long-text"><span className="font-semibold">Markings: </span>{h.markings}</p>}
        {(h.sire || h.dam) && <p className="long-text">By {h.sire ?? "a sire not on file"}, out of {h.dam ?? "a dam not on file"}</p>}
      </header>
      {h.note && <section aria-labelledby="card-note" className="grid gap-1"><h2 id="card-note">From the owner</h2><p className="long-text whitespace-pre-wrap">{h.note}</p></section>}
      {h.contacts.length > 0 && (
        <section aria-labelledby="card-call" className="grid gap-2"><h2 id="card-call">Call</h2>
          {h.contacts.map((c) => <a key={c.phone + c.name} href={callLink(c.phone)} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 font-semibold text-ink no-underline hover:text-ink"><Icon name="user" /><span className="long-text min-w-0">{c.name}{c.relation && ` (${c.relation})`}<span className="block font-normal tabular-nums">{c.phone}</span></span></a>)}</section>
      )}
      {parts(h).map(([title, rows]) => <Part key={title} title={title} rows={rows} />)}
      <footer className="grid gap-3 print:hidden"><div><PrintButton /></div><p className="text-muted">Made for {h.label}. Opens through {fmtDay(h.ends_on)}. Print it if you&rsquo;ll be without signal.</p></footer>
    </Frame>
  );
}
