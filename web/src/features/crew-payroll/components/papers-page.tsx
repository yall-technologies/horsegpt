import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { inBook } from "@features/money";
import { pickBook } from "@features/money/server";
import { loadCrew } from "../services/load-crew";
import { Name, Row } from "./bits";
import { PAPER_WORDS } from "./paper-list";
import { CrewSwitch, NoPay, PartFailed, Shell, type AskedBook } from "./shell";

export const papersMetadata: Metadata = { title: "Crew papers" };
async function Body({ searchParams }: AskedBook) {
  const place = await pickBook((await searchParams).book), { book } = place;
  const frame = (children: React.ReactNode) => <Shell title="Crew papers" sub="What to have on file for each person. Keep the papers themselves in your own locked folder." tab="papers" path="/crew/papers" place={place}>{children}</Shell>;
  if (!book.canChange) return frame(<NoPay />);
  const d = await loadCrew(book), need = d.here.filter((p) => p.open > 0), fine = d.here.filter((p) => p.open === 0);
  const link = (id: string, name: string) => <Link href={inBook(`/crew/people/${id}#papers`, book)} className="inline-flex min-h-12 min-w-0 items-center text-[17px] font-semibold underline"><Name>{name}</Name></Link>;
  return frame(<>
    {d.failed && <PartFailed />}
    {d.here.length === 0 && <EmptyState icon="file" title="Nobody on your crew yet" body="Add somebody and their list of papers shows up here." action={{ label: "Go to your crew", href: inBook("/crew", book) }} />}
    {d.here.length > 0 && need.length === 0 && <p>Every paper on the list is on file.</p>}
    <ul className="grid gap-3" aria-label="People with papers to look at">
      {need.map((p) => (
        <Row key={p.w.id}>
          {link(p.w.id, p.w.name)}
          <ul className="grid gap-2">{p.papers.filter((x) => x.state !== "ok").map((x) => <li key={x.kind.id} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 long-text">{x.kind.label}</span><Badge tone={PAPER_WORDS[x.state].tone}>{PAPER_WORDS[x.state].words}</Badge></li>)}</ul>
        </Row>
      ))}
    </ul>
    {fine.length > 0 && <MoreBox title="All on file" count={fine.length}><ul className="grid gap-1">{fine.map((p) => <li key={p.w.id}>{link(p.w.id, p.w.name)}</li>)}</ul></MoreBox>}
  </>);
}
export const PapersPage = (props: AskedBook) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
