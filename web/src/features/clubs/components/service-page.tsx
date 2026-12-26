import { Fold, Part, Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { serviceEntries } from "../data/books";
import { roster } from "../data/roster";
import { hoursText } from "../domain/format";
import { ClubFrame, type ClubParams } from "./club-frame";
import { RiderService } from "./rider-service";
import { ServiceCheck } from "./service-check";

export async function ServicePage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="service" title="Service hours">
      {async (club) => {
        const all = await roster(club.id), mine = all.rows.filter((r) => r.mine && r.status === "in");
        if (!club.leads) return (
          <Listing state={all.state} count={mine.length} what="Service hours" icon="ribbon" empty="No riders of yours here" hint="Add yourself or your child on the Riders tab, then write down service hours here." action={{ label: "Go to Riders", href: `/clubs/${club.id}/riders` }}>
            {mine.map((r) => <RiderService key={r.id} r={r} level={`r-${r.id}`} />)}
          </Listing>
        );
        const list = await serviceEntries({ group: club.id });
        const who = (rider: string) => all.rows.find((r) => r.id === rider)?.name ?? "A rider who left";
        const waiting = list.rows.filter((e) => !e.checked_at && !e.refused_at), counted = list.rows.filter((e) => e.checked_at), refused = list.rows.filter((e) => e.refused_at);
        return (
          <>
            <Part id="waiting" title="Waiting for a check">
              <p className="text-muted">Say yes only to hours you know happened. The family sees your answer.</p>
              <Listing state={list.state} count={waiting.length} what="Service hours" icon="ribbon" empty="Nothing to check" hint="Hours riders write down show here.">
                <ul className="grid gap-3">{waiting.map((e) => <li key={e.id}><ServiceCheck e={e} who={who(e.rider_id)} /></li>)}</ul>
              </Listing>
            </Part>
            <Part id="totals" title="This season">
              {all.rows.length === 0 ? <p className="text-muted">No riders yet.</p>
                : <Rows label="Hours counted for each rider">{all.rows.filter((r) => r.status === "in").map((r) => <li key={r.id} className="p-4 long-text"><strong>{r.name}:</strong> {hoursText(Number(r.service_minutes))}</li>)}</Rows>}
            </Part>
            {counted.length > 0 && <Fold title="Already counted"><ul className="grid gap-3">{counted.map((e) => <li key={e.id}><ServiceCheck e={e} who={who(e.rider_id)} /></li>)}</ul></Fold>}
            {refused.length > 0 && <Fold title="Not counted"><ul className="grid gap-3">{refused.map((e) => <li key={e.id}><ServiceCheck e={e} who={who(e.rider_id)} /></li>)}</ul></Fold>}
            {mine.map((r) => <RiderService key={r.id} r={r} level={`r-${r.id}`} />)}
          </>
        );
      }}
    </ClubFrame>
  );
}
