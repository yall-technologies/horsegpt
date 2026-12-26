import type { Metadata } from "next";
import Link from "next/link";
import { getLines, getPageState } from "@/lib/data/page-people";
import { PeopleLists } from "@/components/people/people-lists";
import { Flash } from "@/components/people/flash";
import { SubPage } from "@/components/people/sub-page";
import { PersonContacts } from "@features/my-horses";
import { RanchTeams, loadPersonContacts, loadRanchTeams } from "@features/my-horses/server";
import { getHorseAccess } from "@/lib/data/horses";
import { horseCtx } from "./ctx";

export const metadata: Metadata = { title: "People and roles" };

// The horse's people and roles on their own page (owners, trainer, barn, lessee, vet, farrier...): the same lists as the
// horse page's People tab, plus links to the history, shares and sale screens. Who may change what is decided by
// the page state (claimed, frozen) and each person's role, same as the tab.
export default async function HorsePeople({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; msg?: string }> }) {
  const c = await horseCtx(params, searchParams);
  const { msg } = await searchParams;
  const access = await getHorseAccess(c.ref);
  const [lines, st, reach, teams] = await Promise.all([getLines(c.page), getPageState(c.page), access.animalId && access.canEdit ? loadPersonContacts(access.animalId) : null, access.animalId ? loadRanchTeams(access.animalId) : []]);
  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title={`${c.short} · People and roles`} sub="Who owns this horse and who works with it, and what each person may do.">
      <Flash msg={msg} />
      <PeopleLists lines={lines.rows} state={st.state} load={lines.state} what={c.short} base={c.base} q={c.q} isHorse dispute={{ page: c.page.ref, back: `${c.base}${c.q}` }} />
      <RanchTeams teams={teams} />
      {reach && (reach.rows.length > 0 || reach.state === "error") && (
        <section aria-labelledby="reach" className="grid gap-3"><h2 id="reach">Reach people with no account</h2>
          <p>Only this horse&rsquo;s owners and editors see these.</p>
          {reach.state === "error" ? <p role="alert" className="error-box">These didn&rsquo;t load. Reload the page.</p> : <PersonContacts people={reach.rows} />}</section>)}
      <nav aria-label="More about this horse's people" className="flex flex-wrap gap-x-5 gap-y-2">
        <Link href={`${c.base}/history${c.q}`}>History of changes</Link>
        <Link href={`${c.base}/shares${c.q}`}>Ownership shares</Link>
        <Link href={`${c.base}/sell${c.q}`}>Sell or hand over</Link>
        <Link href="/groups/new">Start an owners&rsquo; group chat</Link>
      </nav>
    </SubPage>
  );
}
