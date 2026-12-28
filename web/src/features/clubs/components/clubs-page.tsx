import { getTz } from "@core/config/tz";
import { DeskFrame } from "@core/desk/desk-frame";
import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { myClubs } from "../data/clubs";
import { myOldPages } from "../data/old-pages";
import { whenText } from "../domain/when";
import { OfficeForm } from "./office-form";

export async function ClubsPage() {
  const [{ state, clubs, toOpen, leadsAny }, tz, old] = await Promise.all([myClubs(), getTz(), myOldPages()]);
  return (
    <DeskFrame title="ClubBarn" sub="The office for a youth or riding club: riders, meetings, dues, record books and camps.">
      <Listing state={state} count={clubs.length} what="Your clubs" icon="ribbon" empty="No clubs yet" hint="Join your club's group, or open an office for a club you lead.">
        <ul className="grid gap-3">
          {clubs.map((c) => (
            <li key={c.id}>
              <Card className="grid gap-2">
                <h2 className="text-[19px] long-text">{c.name}</h2>
                <Rows><DoorRow href={`/clubs/${c.id}`} icon="ribbon" title={c.leads ? "Run this club" : "Open this club"} words={c.next ? `Next: ${c.next.title}, ${whenText(c.next.starts_at, tz)}` : "No meeting set yet"} /></Rows>
              </Card>
            </li>
          ))}
        </ul>
      </Listing>
      {toOpen.length > 0 && (
        <Part id="open" title="Open an office for a club I lead">
          {toOpen.map((g) => <Fold key={g.id} title={g.name}><OfficeForm group={g.id} /></Fold>)}
        </Part>
      )}
      {old.length > 0 && <p className="text-muted long-text">Club pages you made before: {old.join(", ")}. Start a group with the same name to run it here.</p>}
      {!leadsAny && state === "ok" && <ButtonLink href="/groups/new" variant="secondary" className="justify-self-start">Start a group for your club</ButtonLink>}
    </DeskFrame>
  );
}
