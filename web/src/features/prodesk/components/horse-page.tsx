import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { DoorRow, Fold, Part, Rows } from "@core/desk/bits";
import { isId } from "@core/desk/form";
import { Listing } from "@core/desk/listing";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { longDate, todayIn } from "@/lib/care-dates";
import { horseOffice, proHorses } from "../data/horses";
import { horseVisits } from "../data/visits";
import { mapHref, telHref } from "../domain/day";
import { lastNext } from "../domain/horses";
import { HorseForm } from "./horse-form";
import { ProFrame, type ProQuery } from "./pro-frame";

export async function HorsePage({ params, searchParams }: ProQuery & { params: Promise<{ id: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]), owner = isId(id) ? await horseOffice(id) : null;
  if (!owner) notFound();
  return (
    <ProFrame asked={owner} tab="horses" title="Horse" path="/pro/horses" back={{ href: `/pro/horses?page=${query.page ?? owner}`, label: "Horses" }}>
      {async ({ page }) => {
        const [horses, visits, tz] = await Promise.all([proHorses(page.id), horseVisits(id), getTz()]), h = horses.rows.find((x) => x.id === id);
        if (!h) return <p role="alert" className="error-box">{horses.state === "ok" ? "That horse isn't on this page's list." : "This horse didn't load. Reload the page to try again."}</p>;
        return (
          <>
            <Card className="grid gap-2">
              <h2 className="text-[22px] long-text">{h.name}{h.archived ? " (put away)" : ""}</h2>
              <p className="long-text">{[h.person, h.place].filter(Boolean).join(". ")}</p>
              <p className="text-muted">{lastNext(h, todayIn(tz))}</p>
              {h.about && <p className="whitespace-pre-wrap long-text">{h.about}</p>}
              <div className="flex flex-wrap gap-3">
                {h.phone && <a href={telHref(h.phone)} className="inline-flex min-h-12 items-center font-semibold">Call {h.phone}</a>}
                {h.place && <a href={mapHref(h.place)} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center font-semibold">Open in maps</a>}
              </div>
              <ButtonLink href={`/pro/visit?page=${page.id}&horse=${h.id}`} variant="primary" icon="pencil" className="justify-self-start">Write a visit</ButtonLink>
            </Card>
            <Part id="visits" title="Visits">
              <Listing state={visits.state} count={visits.rows.length} what="Visits" icon="doc" empty="No visits yet" hint="Write the first one and it stays here.">
                <Rows label="Visits">{visits.rows.map((v) => <DoorRow key={v.id} href={`/pro/visit?page=${page.id}&visit=${v.id}`} icon="doc" title={longDate(v.visited_on)} words={[v.status === "draft" ? "Not finished" : "Finished", v.work.join(", ")].filter(Boolean).join(". ")} />)}</Rows>
              </Listing>
            </Part>
            <Fold title="Change this horse"><HorseForm page={page.id} horse={h} /></Fold>
          </>
        );
      }}
    </ProFrame>
  );
}
