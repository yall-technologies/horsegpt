import { Fold } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { dues } from "../data/dues";
import { roster } from "../data/roster";
import { AddDuesForm } from "./add-dues-form";
import { ClubFrame, type ClubParams } from "./club-frame";
import { DueCard } from "./due-card";

export async function DuesPage({ params }: ClubParams) {
  const { id } = await params;
  return (
    <ClubFrame id={id} tab="dues" title="Dues">
      {async (club) => {
        const [list, all] = await Promise.all([dues(club.id), roster(club.id)]);
        const rows = list.rows.filter((d) => club.leads || all.rows.some((r) => r.id === d.rider_id && r.mine)).sort((a, b) => Number(Boolean(a.paid_on)) - Number(Boolean(b.paid_on)));
        const who = (rider: string) => all.rows.find((r) => r.id === rider)?.name ?? "A rider who left";
        return (
          <>
            <p className="notice">No card is taken here. Pay a leader by cash, check or another way, and they mark it paid.</p>
            {club.leads && <Fold title="Add dues" open={list.state === "ok" && rows.length === 0}><AddDuesForm group={club.id} riders={all.rows} /></Fold>}
            <Listing state={list.state} count={rows.length} what="Dues" icon="wallet" empty="No dues yet" hint={club.leads ? "Add dues above for one rider or everybody." : "Your riders' dues show here when a leader adds them."}>
              <ul className="grid gap-3">{rows.map((d) => <li key={d.id}><DueCard d={d} who={who(d.rider_id)} leads={club.leads} /></li>)}</ul>
            </Listing>
          </>
        );
      }}
    </ClubFrame>
  );
}
