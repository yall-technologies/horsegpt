import { ButtonLink, Card, EmptyState } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import type { FollowerContact } from "./contact-data";
import { LoadFailed } from "../posts/states";

// SO-07: the page owner's contact list. Only followers who share contact appear; do-not-contact is left out.
export function OwnerContacts({ slug, list }: { slug: string; list: Loaded<FollowerContact> }) {
  if (list.state === "missing") return <EmptyState icon="user" title="Contact lists aren't switched on yet" body="Nothing to do now." />;
  if (list.state === "error") return <LoadFailed what="your contact list" href={`/profiles/${slug}/followers`} />;
  return (
    <section aria-labelledby="contacts-h" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="contacts-h" className="text-[18px]">Contact list <span className="num text-muted">({list.rows.length})</span></h2>
        {list.rows.length > 0 && <ButtonLink href={`/profiles/${slug}/followers/export`} variant="secondary" size="sm" icon="file">Export CSV</ButtonLink>}
      </div>
      {list.rows.length === 0 ? (
        <Card tone="cream"><p>No follower has shared their contact with you yet.</p></Card>
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Followers who share contact">
          {list.rows.map((r) => (
            <li key={r.user_id} className="grid gap-0.5 px-4 py-3">
              <span className="font-semibold">{r.name ?? "Member"}</span>
              <span className="text-[14.5px] text-muted">
                {[r.phone, r.email].filter(Boolean).join(" · ") || "No phone or email on file"}{r.text_ok ? " · texts OK" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[14.5px] text-muted">Members can stop sharing at any time. Exports you keep are yours to look after under the follower terms.</p>
    </section>
  );
}
