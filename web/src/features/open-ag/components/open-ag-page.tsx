import type { Metadata } from "next";
import Link from "next/link";
import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { plain } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { PageHeader } from "@core/ui/page-header";
import { joinCircle } from "../actions/join-circle";
import { startCircle } from "../actions/start-circle";
import { FIELD } from "../config/limits";
import { loadHome } from "../services/load-home";
import type { Circle } from "../services/rows";
import { CARD, LINK, NotLoaded, PAGE, Switched } from "./bits";
import { KeyAsks } from "./key-asks";
import { PartnerPart } from "./partner-part";
import { ShareFind } from "./share-form";

export const openAgMetadata: Metadata = { title: "Open Ag" };
const Circles = ({ list }: { list: Circle[] }) => <ul className="grid gap-3">{list.map((c) => <li key={c.id} className={CARD}><Link href={`/knowledge/open-ag/circles/${c.id}`} className={LINK}>{c.circle_name}</Link></li>)}</ul>;

async function Body() {
  const h = await loadHome();
  if (!h) return null;
  return (
    <div className={PAGE}>
      <PageHeader title="Open Ag" sub="Small private circles where neighbors share what they've learned: hay prices, a good vet, a rule that changed." />
      {h.failed && <NotLoaded />}
      <section className="grid gap-3" aria-labelledby="circles"><h2 id="circles">Your circles</h2>
        {h.open.length === 0 ? <p className="text-muted">You&apos;re not in a circle yet. Start one, or join with a code someone gave you.</p> : <Circles list={h.open} />}
        <MoreBox title="Join with a code"><ActionForm action={joinCircle} submit="Join"><Box label="Code" htmlFor="join-code" hint="Six letters and numbers."><TextInput id="join-code" name="code" required maxLength={FIELD.code} autoCapitalize="characters" autoComplete="off" /></Box></ActionForm></MoreBox>
        <MoreBox title="Start a circle"><ActionForm action={startCircle} submit="Start it"><Box label="What to call it" htmlFor="new-circle"><TextInput id="new-circle" name="circle_name" required maxLength={FIELD.circle} /></Box></ActionForm></MoreBox>
        {h.closed.length > 0 && <MoreBox title="Closed circles" count={h.closed.length}><Circles list={h.closed} /></MoreBox>}
      </section>
      {h.finds.length > 0 && <section className="grid gap-3" aria-labelledby="finds"><h2 id="finds">Checked finds</h2>
        <ul className="grid gap-3">{h.finds.map((f) => (
          <li key={f.id} className={CARD}><a href={f.source_url} target="_blank" rel="noopener noreferrer" className={LINK}>{plain(f.fact_key)}</a>
            {h.open.length > 0 && <MoreBox title="Share it with a circle"><ShareFind find={f} circles={h.open} /></MoreBox>}</li>
        ))}</ul></section>}
      <PartnerPart h={h} />
      <KeyAsks />
    </div>
  );
}
export const OpenAgPage = () => <Switched>{Body}</Switched>;
