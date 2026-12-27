import type { Metadata } from "next";
import Link from "next/link";
import { isState, US_STATES } from "@core/config/states";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { WORDS_MAX } from "../config/finder";
import { listVenues } from "../data/venues";

export const venuesMetadata: Metadata = { title: "Arenas" };

export async function VenuesPage({ searchParams }: { searchParams: Promise<{ q?: string; state?: string }> }) {
  const p = await searchParams;
  const q = (p.q ?? "").slice(0, WORDS_MAX), state = p.state && isState(p.state) ? p.state : "";
  const r = await listVenues(q, state);
  return (
    <div className="grid gap-5">
      <PageHeader title="Arenas" sub="Every arena with an event on HorseGPT: what's coming there, and what members say about the ground." />
      <form role="search" aria-label="Find arenas" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[2fr_1fr_auto] md:items-end">
        <Field label="Arena" htmlFor="vn-q"><TextInput id="vn-q" name="q" defaultValue={q} autoComplete="off" /></Field>
        <Field label="State" htmlFor="vn-state"><Select id="vn-state" name="state" defaultValue={state}><option value="">Any state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
        <button type="submit" className={buttonClass("primary", "md")}>Find arenas</button>
      </form>
      {r.failed ? <ErrorState title="Arenas can't be read right now" body="Try again in a minute." /> : !r.rows.length ? <EmptyState icon="pin" title="No arenas match" body="An arena gets a page when an event is held there." action={{ label: "Find events", href: "/events" }} /> : (
        <ul className="grid gap-2 md:grid-cols-2">{r.rows.map((v) => <li key={v.id}><Link href={`/events/venues/${v.slug}`} className="grid min-h-14 content-center rounded-[14px] border border-line bg-card px-4 py-2.5 no-underline hover:bg-soft"><span className="font-semibold long-text">{v.name}</span><span className="text-[15px] text-muted">{[v.city, v.state].filter(Boolean).join(", ")}</span></Link></li>)}</ul>
      )}
    </div>
  );
}
