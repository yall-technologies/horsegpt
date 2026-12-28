import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { Fold, Part } from "@core/desk/bits";
import { isId } from "@core/desk/form";
import { longDate, todayIn } from "@/lib/care-dates";
import { camp, campList, placesLeft } from "../data/camps";
import { roster } from "../data/roster";
import { money } from "../domain/format";
import { CampFamily } from "./camp-family";
import { CampForm } from "./camp-form";
import { CampRoll } from "./camp-roll";
import { ClubFrame } from "./club-frame";
import { UpdateList } from "./update-list";

export async function CampPage({ params }: { params: Promise<{ id: string; campId: string }> }) {
  const { id, campId } = await params;
  return (
    <ClubFrame id={id} tab="camps" title="Camp" camps>
      {async (club) => {
        const c = isId(campId) ? await camp(campId) : null;
        if (!c || c.group_id !== club.id) notFound();
        const [list, left, all, tz] = await Promise.all([campList(c.id), placesLeft(c.id), roster(club.id), getTz()]);
        const closed = c.status !== "open" || c.to_on < todayIn(tz);
        return (
          <>
            <Part id="about" title={c.title}>
              {c.status === "called_off" && <p className="notice">This camp is called off.</p>}
              <p>{longDate(c.from_on)}{c.to_on === c.from_on ? "" : ` to ${longDate(c.to_on)}`}{c.place ? `. ${c.place}` : ""}</p>
              <p>{[c.ages && `Ages ${c.ages}`, c.price_cents != null && (c.price_cents ? money(Number(c.price_cents)) : "Free"), left != null && `${left} of ${c.places} places left`].filter(Boolean).join(". ")}</p>
              {c.price_cents ? <p className="text-muted">No card is taken here. Pay a leader by cash, check or another way.</p> : null}
              {c.about && <p className="whitespace-pre-wrap long-text">{c.about}</p>}
              {c.bring && <p className="whitespace-pre-wrap long-text">Bring: {c.bring}</p>}
            </Part>
            {list.state !== "ok" || all.state !== "ok" ? <p role="alert" className="error-box">The camp list didn&rsquo;t load. Reload the page to try again.</p> : <CampFamily camp={c} group={club.id} riders={all.rows.filter((r) => r.mine && r.status === "in")} list={list.rows} closed={closed} />}
            {!club.leads && all.state === "ok" && !all.rows.some((r) => r.mine && r.status === "in") && <p className="notice">To ask for a place, add your rider on the Riders tab and wait for a leader&rsquo;s yes.</p>}
            <UpdateList group={club.id} campId={c.id} leads={club.leads} tz={tz} />
            {club.leads && <>{list.state === "ok" && <CampRoll camp={c} list={list.rows} />}<Fold title="Change this camp"><CampForm group={club.id} camp={c} /></Fold></>}
          </>
        );
      }}
    </ClubFrame>
  );
}
