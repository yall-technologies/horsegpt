import "server-only";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Badge, PageHeader } from "@core/ui";
import { stateSigns } from "../data/state-signs";
import { templates } from "../data/templates";
import { SignTextForm, TemplateForm } from "./admin-forms";
import { Failed } from "./frame";
import { boxClass, Part } from "./part";

export const adminPapersMetadata: Metadata = { title: "Legal papers" };
/** Admin: the contract library and each state's sign. A change shows to members right away. */
export async function AdminPapersPage() {
  const [library, signs] = await Promise.all([templates(), stateSigns()]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Legal papers" sub="The contracts and state signs in DealPapers. Papers members already made keep their words. Every change goes in the audit log." />
      <Part id="library" title="Contracts">{library.state !== "ok" ? <Failed what="The contracts didn't load" /> : (
        <ul className="grid gap-2" aria-label="Contracts">{library.rows.map((t) => <Row key={t.key} name={t.name} badges={<>{!t.enabled && <Badge>Off</Badge>}{t.attorney_ok_on ? <Badge tone="ok">Read by an attorney</Badge> : <Badge tone="warn">Draft wording</Badge>}</>}><TemplateForm key={JSON.stringify(t)} t={t} /></Row>)}</ul>)}
      </Part>
      <Part id="signs" title="State signs" sub="Copy the words from the law itself, never from memory.">{signs.state !== "ok" ? <Failed what="The state signs didn't load" /> : (
        <ul className="grid gap-2" aria-label="State signs">{signs.rows.map((s) => <Row key={s.state} name={s.name} badges={s.sign_text ? <Badge tone="ok">Wording kept</Badge> : <Badge>No wording yet</Badge>}><SignTextForm key={JSON.stringify(s)} s={s} /></Row>)}</ul>)}
      </Part>
    </div>
  );
}
const Row = ({ name, badges, children }: { name: string; badges: ReactNode; children: ReactNode }) => (
  <li className={boxClass}>
    <div className="flex flex-wrap items-center gap-2"><h3 className="long-text min-w-0 text-[17px]">{name}</h3>{badges}</div>
    <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Change it</summary><div className="pt-2">{children}</div></details>
  </li>
);
