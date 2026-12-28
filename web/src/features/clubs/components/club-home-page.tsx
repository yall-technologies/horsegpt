import { getTz } from "@core/config/tz";
import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { ask } from "@core/desk/call";
import { meetings } from "../data/meetings";
import { money } from "../domain/format";
import { whenText } from "../domain/when";
import { ClubFrame, NotInside, type ClubParams } from "./club-frame";
import { FamilyPart } from "./family-part";
import { OfficeForm } from "./office-form";
import { UpdateList } from "./update-list";

type Officer = { id: string; title: string; name: string };

export async function ClubHomePage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="home" title="Club home">
      {async (club) => {
        if (!club.office) return club.leads ? <Part id="open" title="Open the club office"><OfficeForm group={club.id} /></Part> : <p className="notice">This group has no club office yet. A leader of the group can open one.</p>;
        const [all, officers, tz] = await Promise.all([meetings(club.id), ask<Officer>("club_officer_list", { p_group: club.id }), getTz()]);
        const now = new Date().toISOString(), coming = all.rows.filter((m) => !m.called_off && new Date(m.starts_at).toISOString() >= now).reverse();
        const b = club.board, next = coming[0], at = `/clubs/${club.id}`;
        return (
          <>
            {!b.inside ? <NotInside /> : <Part id="next" title="Next meeting">
              {next ? <Rows><DoorRow href={`${at}/meetings/${next.id}`} icon="clock" title={next.title} words={`${whenText(next.starts_at, tz)}${next.place ? `. ${next.place}` : ""}`} /></Rows>
                : <p className="text-muted">No meeting set. {club.leads ? "Add one on the Meetings tab." : "It shows here when a leader adds one."}</p>}
            </Part>}
            <FamilyPart group={club.id} coming={coming} />
            {club.leads && (
              <Part id="waiting" title="Waiting on you">
                <Rows label="Waiting on you">
                  <DoorRow href={`${at}/riders`} icon="profiles" title={b.asked === 1 ? "1 rider waiting for a yes" : `${b.asked} riders waiting for a yes`} words={`${b.riders} in the club`} />
                  <DoorRow href={`${at}/riders#books`} icon="doc" title={b.books_waiting === 1 ? "1 record book to sign" : `${b.books_waiting} record books to sign`} />
                  <DoorRow href={`${at}/service`} icon="ribbon" title={b.service_waiting === 1 ? "1 service entry to check" : `${b.service_waiting} service entries to check`} />
                  <DoorRow href={`${at}/dues`} icon="wallet" title={`${money(Number(b.owed_cents))} in dues not paid`} />
                </Rows>
              </Part>
            )}
            {b.inside && <UpdateList group={club.id} campId={null} leads={club.leads} tz={tz} />}
            <Part id="officers" title="Officers">
              {officers.rows.length === 0 ? <p className="text-muted">{club.leads ? "Name your officers on the Riders tab." : "No officers named yet."}</p>
                : <Rows label="Officers">{officers.rows.map((o) => <li key={o.id} className="p-4 long-text"><strong>{o.title}:</strong> {o.name}</li>)}</Rows>}
            </Part>
            {club.leads && (
              <>
                <a href={`${at}/file`} className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Download the club spreadsheet</a>
                <Fold title="Change the office"><OfficeForm group={club.id} office={club.office} /></Fold>
              </>
            )}
          </>
        );
      }}
    </ClubFrame>
  );
}
