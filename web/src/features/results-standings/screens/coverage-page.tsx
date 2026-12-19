import type { Metadata } from "next";
import Link from "next/link";
import { resultsRules } from "../data/rules";
import { myClaimsAndCorrections } from "../data/statbook-read";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { FreshBadge } from "../components/fresh-badge";
import { day } from "../components/format";
import { FIELD } from "../config/limits";

export const coverageMetadata: Metadata = { title: "Coverage and corrections" };
const BACK = "/results/coverage";
const STATUS: Record<string, string> = { open: "Waiting to send", sent: "Sent to the association", fixed: "Fixed", declined: "The association said no" };

// R30 (W44, RS-45): what we hold, how fresh each source is, and how to fix a result. Each association's correction
// window is a list row in Admin Studio; the deadline shown is the event date plus that window.
export async function CoveragePage() {
  const rules = await resultsRules();
  const sources = rules.sources.filter((s) => s.released && !s.killed);
  const windows = rules.list("correction_windows");
  const mine = await myClaimsAndCorrections();
  return (
    <Frame title="Coverage and corrections" tab="disciplines" off={!rules.on("results_coverage")}
      sub="What we hold, how fresh it is, and how to get a wrong result fixed.">
      <Block title="Sources and how fresh they are" n={sources.length}>
        <ul className="divide-y divide-line">{sources.map((s) => (
          <Line key={s.results_key}><div className="min-w-0 flex-1"><p className="font-semibold">{s.name}</p><FreshBadge source={s} /></div></Line>
        ))}</ul>
        <p className="text-[14.5px]"><Link href="/results/disciplines" className="underline">Results we hold, by discipline</Link></p>
      </Block>
      {rules.on("results_corrections") && (
        <Block title="Ask for a correction">
          <p className="text-[15px] text-muted">Tell us what&apos;s wrong. We send it to the association and track it here.</p>
          <Act act="correction_ask" back={BACK} submit="Send for a fix" variant="primary">
            <label className="field">Source<select name="source" required className="input">{sources.map((s) => <option key={s.results_key} value={s.results_key}>{s.name}</option>)}</select></label>
            <label className="field">Which result (event name or link)<input name="ref" required maxLength={FIELD.place} className="input" /></label>
            <label className="field">Association<select name="association" required className="input">{windows.map((w) => <option key={w.item_key} value={w.item_key}>{w.label}</option>)}</select></label>
            <label className="field">Event date<input name="event_date" type="date" className="input" /></label>
            <label className="field">What&apos;s wrong<textarea name="what" required minLength={FIELD.minNote} maxLength={FIELD.note} className="input" /></label>
            <label className="field">Proof link (optional)<input name="evidence" type="url" maxLength={FIELD.link} placeholder="https://" className="input" /></label>
          </Act>
        </Block>
      )}
      <Block title="Your correction requests" n={mine.corrections.rows.length}>
        {!mine.corrections.rows.length ? <p className="text-muted">None yet.</p> : (
          <ul className="divide-y divide-line">{mine.corrections.rows.map((c) => (
            <Line key={c.id}><div className="min-w-0 flex-1"><p className="font-semibold long-text">{c.what}</p>
              <p className="text-[14.5px] text-muted">{[c.ref, day(c.created_at)].filter(Boolean).join(" · ")}</p></div>
              <p className="text-[14.5px]">{STATUS[c.status] ?? c.status}{c.deadline ? ` · association deadline ${day(c.deadline)}` : ""}</p></Line>
          ))}</ul>
        )}
      </Block>
    </Frame>
  );
}
