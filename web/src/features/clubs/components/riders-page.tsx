import { Listing } from "@core/desk/listing";
import { roster } from "../data/roster";
import { ClubFrame, type ClubParams } from "./club-frame";
import { JoinForm } from "./join-form";
import { OfficerPart } from "./officer-part";
import { RiderCard } from "./rider-card";
import { WaitingBooks } from "./waiting-books";

export async function RidersPage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="riders" title="Riders">
      {async (club) => {
        const all = await roster(club.id), riders = [...all.rows].sort((a, b) => Number(b.status === "asked") - Number(a.status === "asked"));
        return (
          <>
            <Listing state={all.state} count={riders.length} what="Riders" icon="profiles" empty="No riders yet" hint={club.leads ? "Riders and parents ask to join from this tab. You say yes here." : "Add yourself or your child below."}>
              <ul className="grid gap-3">{riders.map((r) => <li key={r.id}><RiderCard r={r} group={club.id} leads={club.leads} /></li>)}</ul>
            </Listing>
            <JoinForm club={club} />
            {club.leads && <><WaitingBooks group={club.id} riders={riders} /><OfficerPart group={club.id} riders={riders} /></>}
          </>
        );
      }}
    </ClubFrame>
  );
}
