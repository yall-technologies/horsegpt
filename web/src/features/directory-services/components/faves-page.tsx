import Link from "next/link";
import { Button } from "@core/ui/button";
import { isState } from "@core/config/states";
import { SERVICE_LABEL } from "@/components/directory/kinds";
import { faves } from "../data/people";
import { bizSwitches } from "../data/switches";
import { placeText } from "../domain/words";
import { PickField, StateField } from "./fields";
import { BizFrame, Part, Quiet, Row } from "./frame";

const FIRST_YEAR = 2026;
/** The businesses members voted for this year, by kind. Every member gets one vote for each kind. */
export async function FavesPage({ searchParams }: { searchParams: Promise<{ state?: string; year?: string }> }) {
  const [q, on] = await Promise.all([searchParams, bizSwitches()]);
  const now = new Date().getFullYear(), years = Array.from({ length: Math.max(1, now - FIRST_YEAR + 1) }, (_, i) => now - i);
  const year = years.find((y) => String(y) === q.year) ?? now, state = q.state && isState(q.state) ? q.state : null;
  const { rows } = on.faves ? await faves(year, state) : { rows: [] };
  const kinds = [...new Set(rows.map((r) => r.fits))];
  return (
    <BizFrame title="Barn Faves" sub="Voted by members. One vote each year for each kind of business." back={{ href: "/directory", label: "Find a pro" }}>
      {!on.faves ? <Quiet>Voting is switched off right now.</Quiet> : (
        <>
          <form className="flex flex-wrap items-end gap-2"><StateField any="Every state" defaultValue={state} /><PickField label="Year" name="year" options={years.map((y) => [String(y), String(y)] as const)} defaultValue={String(year)} /><Button type="submit">Show</Button></form>
          {kinds.length === 0 ? <Quiet>No winners{state ? " in that state" : ""} yet. Open a business you like and tap &ldquo;Vote Barn Fave&rdquo;. A business shows here once a few members agree.</Quiet>
            : kinds.map((k) => (
              <Part key={k} id={k} title={SERVICE_LABEL[k] ?? k}>
                <ol className="grid gap-2">{rows.filter((r) => r.fits === k).map((r) => <Row key={r.id} className="grid-cols-[2.5rem_1fr_auto] items-center"><span className="num text-[22px] font-bold text-gold-ink">{r.place}</span><span><Link href={`/profiles/${r.slug}`} className="font-semibold long-text">{r.name}</Link><span className="block text-[15px] text-muted">{placeText(r)}</span></span><span className="num text-[15px]">{r.votes} {r.votes === 1 ? "vote" : "votes"}</span></Row>)}</ol>
              </Part>
            ))}
        </>
      )}
    </BizFrame>
  );
}
