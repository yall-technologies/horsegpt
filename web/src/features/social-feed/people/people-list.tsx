import Link from "next/link";
import { roleLabel } from "./role-label";
import { Avatar, Badge, ButtonLink, EmptyState, Icon } from "@core/ui";

export type PersonRow = { id: string; name: string; kind?: string | null; roles: string[]; slug?: string | null; confirmed?: boolean };

// People and businesses tied to a horse or a page. Each one can hold several roles at once
// (owner and breeder, trainer and rider...). Who may claim or approve a role is decided by the backend.
export function PeopleList({ people, addHref, addLabel = "Add person", what, state }: {
  people: PersonRow[]; addHref?: string; addLabel?: string; what: string; state: "ok" | "missing" | "error";
}) {
  if (state === "error") {
    return <p role="alert" className="error-box">People didn&rsquo;t load. Reload the page to try again.</p>;
  }
  if (people.length === 0) {
    return (
      <EmptyState icon="profiles" title="No people listed yet"
        body={<>Owners, breeders, trainers and businesses tied to {what} show here, each with their roles.{addHref ? " Add the first one." : ""}</>}>
        {addHref && <ButtonLink href={addHref} variant="primary" icon="plus">{addLabel}</ButtonLink>}
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2 md:grid-cols-2">
        {people.map((p) => (
          <li key={p.id} className="flex items-start gap-3 rounded-[16px] border border-line bg-card p-3.5">
            <Avatar initials={initials(p.name)} size={44} />
            <div className="min-w-0 flex-1">
              <p className="font-bold long-text">
                {p.slug ? <Link href={`/profiles/${p.slug}`} className="text-ink">{p.name}</Link> : p.name}
              </p>
              <ul aria-label={`Roles for ${p.name}`} className="mt-1.5 flex flex-wrap gap-1.5">
                {p.roles.map((r) => <li key={r}><Badge>{roleLabel(r)}</Badge></li>)}
                {p.confirmed === false && <li><Badge tone="warn"><Icon name="alert" size={14} />Waiting for approval</Badge></li>}
              </ul>
            </div>
          </li>
        ))}
      </ul>
      {addHref && <ButtonLink href={addHref} variant="secondary" icon="plus" className="justify-self-start">{addLabel}</ButtonLink>}
    </div>
  );
}

function initials(name: string) {
  const w = name.trim().split(/\s+/);
  return (w[0]?.[0] ?? "?") + (w.length > 1 ? (w[w.length - 1] ?? "")[0] : "");
}
