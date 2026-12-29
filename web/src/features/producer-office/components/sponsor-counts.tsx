import type { SponsorCount } from "../data/sponsor-office";
import { Section } from "./section";

export function SponsorCounts({ counts, failed }: { counts: SponsorCount[]; failed: boolean }) {
  return (
    <Section id="sponsor-report" title="Report for each sponsor" sub="Real counts of members. Your staff are left out of who saw and who opened.">
      {failed ? <p role="alert">The report can&apos;t be read right now.</p> : !counts.length ? <p className="text-muted">Add a sponsor to see counts.</p> : (
        <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
          <table className="w-full text-left text-[15.5px]">
            <caption className="sr-only">Report for each sponsor</caption>
            <thead><tr>{["Sponsor", "People who saw it", "Opened it", "Claimed", "Used"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {counts.map((c) => (
                <tr key={c.sponsor_id} className="border-t border-line">
                  <th scope="row" className="px-3 py-2">{c.name}</th>
                  {[c.people_saw, c.people_opened, c.claims, c.used].map((n, i) => <td key={i} className="num px-3 py-2">{Number(n)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
