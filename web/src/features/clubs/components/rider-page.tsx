import { notFound } from "next/navigation";
import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { setRider } from "../actions/set-rider";
import { dues } from "../data/dues";
import { oneRider } from "../data/roster";
import { ClubFrame } from "./club-frame";
import { DueCard } from "./due-card";
import { RiderBooks } from "./rider-books";
import { RiderService } from "./rider-service";

export async function RiderPage({ params }: { params: Promise<{ id: string; riderId: string }> }) {
  const { id, riderId } = await params;
  return (
    <ClubFrame id={id} tab="riders" title="Rider">
      {async (club) => {
        const r = await oneRider(club.id, riderId);
        if (!r) notFound();
        const owed = await dues(club.id), mine = owed.rows.filter((d) => d.rider_id === r.id);
        return (
          <>
            <Part id="who" title={r.name}>
              <p className="long-text">{[r.status === "asked" ? "Waiting for a leader to say yes" : r.office, r.school, r.grade && `Grade ${r.grade}`].filter(Boolean).join(". ") || "In the club"}</p>
              <Rows><DoorRow href={`/clubs/${club.id}/health/${r.id}`} icon="doc" title="Health form and pick-up people" words={r.has_health ? "Health form on file" : "No health form yet"} /></Rows>
            </Part>
            <RiderBooks group={club.id} rider={r.id} family={r.mine} />
            <RiderService r={r} />
            <Part id="dues" title="Dues">
              {owed.state === "error" ? <p role="alert" className="error-box">Dues didn&rsquo;t load. Reload the page to try again.</p>
                : mine.length === 0 ? <p className="text-muted">No dues yet. They show here when a leader adds them.</p>
                : <ul className="grid gap-3">{mine.map((d) => <li key={d.id}><DueCard d={d} who={r.name} leads={club.leads} /></li>)}</ul>}
            </Part>
            <Fold title="Take this rider off the club">
              <p className="pb-3 text-muted">They leave the rider list and lose any office. Leaders can no longer open their health form.</p>
              <DeskForm action={setRider} submit="Take them off" variant="danger" small hidden={{ rider: r.id, to: "left", back: club.id }} />
            </Fold>
          </>
        );
      }}
    </ClubFrame>
  );
}
