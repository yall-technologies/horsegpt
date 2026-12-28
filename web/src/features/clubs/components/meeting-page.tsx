import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { Fold, Part } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { LongField } from "@core/desk/fields";
import { isId } from "@core/desk/form";
import { timeIn } from "@/lib/care-dates";
import { saveMinutes } from "../actions/save-minutes";
import { marks, meeting } from "../data/meetings";
import { roster } from "../data/roster";
import { whenText } from "../domain/when";
import { ClubFrame } from "./club-frame";
import { GoingPart } from "./going-part";
import { MeetingForm } from "./meeting-form";
import { RollPart } from "./roll-part";

const MINUTES_MAX = 10000;

export async function MeetingPage({ params }: { params: Promise<{ id: string; meetingId: string }> }) {
  const { id, meetingId } = await params;
  return (
    <ClubFrame id={id} tab="meetings" title="Meeting">
      {async (club) => {
        const m = isId(meetingId) ? await meeting(club.id, meetingId) : null;
        if (!m) notFound();
        const [all, said, tz] = await Promise.all([roster(club.id), marks([m.id]), getTz()]);
        const riding = all.rows.filter((r) => r.status === "in");
        return (
          <>
            <Part id="about" title={m.title}>
              {m.called_off && <p className="notice">This meeting is called off.</p>}
              <p>{whenText(m.starts_at, tz)}{m.ends_at ? ` to ${timeIn(m.ends_at, tz)}` : ""}</p>
              {m.place && <p className="long-text">{m.place}</p>}
              {m.agenda && <p className="whitespace-pre-wrap long-text">{m.agenda}</p>}
            </Part>
            {all.state !== "ok" || said.state !== "ok" ? <p role="alert" className="error-box">Who is going and who came didn&rsquo;t load, so it can&rsquo;t be changed right now. Reload the page to try again.</p> : (
              <>
                {!m.called_off && <GoingPart meeting={m.id} riders={riding.filter((r) => r.mine)} marks={said.rows} />}
                {club.leads && <RollPart meeting={m.id} riders={riding} marks={said.rows} />}
              </>
            )}
            <Part id="minutes" title="Minutes">
              {m.minutes ? <p className="whitespace-pre-wrap long-text">{m.minutes}</p> : <p className="text-muted">{club.leads ? "Not written yet. Write them below after the meeting." : "Not written yet."}</p>}
              {club.leads && <Fold title="Write the minutes"><DeskForm action={saveMinutes} submit="Save minutes" hidden={{ meeting: m.id }} keep><LongField name="minutes" label="Minutes" rows={8} max={MINUTES_MAX} value={m.minutes} /></DeskForm></Fold>}
            </Part>
            {club.leads && <Fold title="Change this meeting"><MeetingForm key={tz} group={club.id} tz={tz} meeting={m} /></Fold>}
          </>
        );
      }}
    </ClubFrame>
  );
}
