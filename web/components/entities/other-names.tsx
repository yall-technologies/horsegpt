import Link from "next/link";
import { entityHref } from "@/lib/entity-core";
import { WrongButton } from "@/components/community/wrong-sheet";
import type { OtherName } from "@/lib/data/entities";
import { proofLine } from "@/lib/name-proof";
import { getLang } from "@core/i18n/server";
import { Section } from "./bits";

// Every other name this person's results were listed under, each with why we know it's the same person, and links for two people listed as one.
export async function OtherNames({ rows, page }: { rows: OtherName[]; page: string }) {
  const names = rows.filter((r) => r.what === "name");
  const people = rows.filter((r) => r.what === "person");
  const joint = rows.filter((r) => r.what === "listed_with");
  if (!rows.length) return null;
  const lang = await getLang();
  return (
    <>
      {people.length > 0 && (
        <Section id="ppl-h" title="This is more than one person">
          <NameLinks rows={people} />
        </Section>
      )}
      {names.length > 0 && (
        <Section id="aka-h" title="Also listed as">
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="other-names">
            {names.map((r) => (
              <li key={r.slug} className="grid gap-0.5 px-4 py-3 md:px-5">
                <span className="font-semibold long-text">{r.name}</span>
                <span className="text-[14.5px] text-muted"><span>{r.reason}</span>{r.reason ? " · " : ""}<span>{proofLine({ ...r, reason: null }, lang)}</span></span>
                <WrongButton label="That isn't me" className="justify-self-start" target={{ kind: "person", id: r.slug, label: r.name, current: { not_me: page } }} />
              </li>
            ))}
          </ul>
          <p className="text-[14.5px] text-muted">Each name&apos;s results are on this page in their own list. We don&apos;t add the lists up, because the same run can be in two of them.</p>
        </Section>
      )}
      {joint.length > 0 && (
        <Section id="with-h" title="Listed together with someone">
          <NameLinks rows={joint} />
        </Section>
      )}
    </>
  );
}

function NameLinks({ rows }: { rows: OtherName[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 rounded-[16px] border border-line bg-card px-4 py-2 md:px-5">
      {rows.map((r) => <li key={r.slug}><Link href={entityHref("person", r.slug)} className="inline-flex min-h-12 items-center font-semibold underline long-text">{r.name}</Link></li>)}
    </ul>
  );
}
