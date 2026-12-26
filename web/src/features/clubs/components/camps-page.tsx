import { DoorRow, Fold, Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { longDate } from "@/lib/care-dates";
import { camps, placesLeft } from "../data/camps";
import { CampForm } from "./camp-form";
import { ClubFrame, type ClubParams } from "./club-frame";

export async function CampsPage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="camps" title="Camps" camps>
      {async (club) => {
        const list = await camps(club.id), left = await Promise.all(list.rows.map((c) => placesLeft(c.id)));
        return (
          <>
            {club.leads && <Fold title="New camp" open={list.state === "ok" && list.rows.length === 0}><CampForm group={club.id} /></Fold>}
            <Listing state={list.state} count={list.rows.length} what="Camps" icon="ribbon" empty="No camps yet" hint={club.leads ? "Add one above, then families can ask for a place." : "Camps show here when a leader adds one."}>
              <Rows label="Camps">
                {list.rows.map((c, i) => <DoorRow key={c.id} href={`/clubs/${club.id}/camps/${c.id}`} icon="ribbon" title={c.title} words={`${longDate(c.from_on)}. ${c.status === "called_off" ? "Called off" : c.status === "closed" ? "Closed" : c.status === "draft" ? "Only leaders see it" : left[i] === 0 ? "Full, waiting line open" : `${left[i] ?? c.places} of ${c.places} places left`}`} />)}
              </Rows>
            </Listing>
          </>
        );
      }}
    </ClubFrame>
  );
}
