import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@core/ui";
import { barnView, type Asked } from "../data/barn";
import { gearHome } from "../data/gear";
import { optionsFor } from "../data/options";
import type { Attention } from "../domain/gear";
import { amount } from "../domain/say";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";

function AttentionRow({ item }: { item: Attention }) {
  const more = (item.service || item.lentTo || item.on) && (
    <>{item.on && <p>{item.on}</p>}{item.service && <p>{item.service}</p>}{item.lentTo && <p>Lent to {item.lentTo}</p>}</>
  );
  return (
    <Row title={<Link href={item.href} className="inline-flex min-h-11 items-center">{item.name}</Link>} more={more}
      side={item.tags.map((t) => <Badge key={t.words} tone={t.tone}>{t.words}</Badge>)} />
  );
}

function Lists({ counts }: { counts: Record<"machines" | "tack" | "repairs" | "stock", number> }) {
  const links = [
    { href: "/barn/machines", label: "Tools and machines", n: counts.machines },
    { href: "/barn/tack", label: "Tack", n: counts.tack },
    { href: "/barn/repairs", label: "Repairs", n: counts.repairs },
    { href: "/barn/stock", label: "Stock", n: counts.stock },
    { href: "/print/barn-labels", label: "Labels to print", n: 0 },
  ];
  return (
    <Rows label="Gear lists">
      {links.map((l) => (
        <li key={l.href}>
          <Link href={l.href} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 font-semibold">
            <span>{l.label}</span>{l.n > 0 && <span className="text-muted">{amount(l.n)}</span>}
          </Link>
        </li>
      ))}
    </Rows>
  );
}

async function Body({ barn, today, edit }: { barn: string; today: string; edit: boolean }) {
  const [{ whole, attention, counts }, options] = await Promise.all([gearHome(barn, today), optionsFor(barn, ["toolKinds", "sites"])]);
  return (
    <div className="grid gap-6">
      {edit && <div><FormButton form="tool" barn={barn} options={options} label="Add a tool or machine" variant="primary" size="md" icon="plus" className="max-md:w-full" /></div>}
      <Part title="Needs attention">
        {!whole && <Quiet>Some of the gear didn&apos;t load. Reload the page to try again.</Quiet>}
        {attention.length > 0 ? <Rows label="Needs attention">{attention.map((a) => <AttentionRow key={a.key} item={a} />)}</Rows>
          : whole && <Quiet>Nothing needs attention right now.</Quiet>}
      </Part>
      <Part title="All gear"><Lists counts={counts} /></Part>
    </div>
  );
}

/** The gear home: what needs a look, and the way into each list. Children show under it, barn or no barn. */
export async function GearPage({ searchParams, children }: { searchParams: Asked; children?: ReactNode }) {
  const view = await barnView(searchParams);
  return (
    <>
      <BarnFrame view={view} screen="machines" title="Gear" sub="Tools, tack and repairs.">{view.barn && <Body barn={view.barn.barn_id} today={view.today} edit={view.can.edit} />}</BarnFrame>
      {children}
    </>
  );
}
