import { getTz } from "@core/config/tz";
import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { meetings, type Meeting } from "../data/meetings";
import { whenText } from "../domain/when";
import { ClubFrame, type ClubParams } from "./club-frame";
import { MeetingForm } from "./meeting-form";

function MeetingRows({ id, title, rows, club, tz }: { id: string; title: string; rows: Meeting[]; club: string; tz: string }) {
  if (rows.length === 0) return null;
  return (
    <Part id={id} title={title}>
      <Rows label={title}>{rows.map((m) => <DoorRow key={m.id} href={`/clubs/${club}/meetings/${m.id}`} icon="clock" title={m.called_off ? `Called off: ${m.title}` : m.title} words={whenText(m.starts_at, tz)} />)}</Rows>
    </Part>
  );
}

export async function MeetingsPage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="meetings" title="Meetings">
      {async (club) => {
        const [list, tz] = await Promise.all([meetings(club.id), getTz()]);
        const now = new Date().toISOString(), ahead = (m: Meeting) => new Date(m.starts_at).toISOString() >= now;
        return (
          <>
            {club.leads && <Fold title="New meeting" open={list.state === "ok" && list.rows.length === 0}><MeetingForm group={club.id} tz={tz} /></Fold>}
            <Listing state={list.state} count={list.rows.length} what="Meetings" icon="clock" empty="No meetings yet" hint={club.leads ? "Add the first one above. Families are told." : "Meetings show here when a leader adds them."}>
              <MeetingRows id="coming" title="Coming up" rows={list.rows.filter(ahead).reverse()} club={club.id} tz={tz} />
              <MeetingRows id="past" title="Past" rows={list.rows.filter((m) => !ahead(m))} club={club.id} tz={tz} />
            </Listing>
          </>
        );
      }}
    </ClubFrame>
  );
}
