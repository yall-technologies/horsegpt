import { getTz } from "@core/config/tz";
import { isId } from "@core/desk/form";
import { EmptyState } from "@core/ui/empty-state";
import { liveText } from "@core/policy/live";
import { isYmd, todayIn } from "@/lib/care-dates";
import { proHorses } from "../data/horses";
import { oneVisit } from "../data/visits";
import { horseChoices } from "../domain/horses";
import { workFor } from "../domain/work";
import { AfterVisit } from "./after-visit";
import { ProFrame, type ProQuery } from "./pro-frame";
import { VisitForm } from "./visit-form";
import { VisitSheet } from "./visit-sheet";

/** The visit sheet: a new one, or ?visit= to open one again. */
export async function VisitPage({ searchParams }: ProQuery) {
  const query = await searchParams, visit = isId(query.visit) ? await oneVisit(query.visit) : null;
  return (
    <ProFrame asked={visit?.page_id ?? query.page} tab="today" title={visit ? "Visit" : "New visit"} path="/pro/visit">
      {async ({ page, desk, member, on }) => {
        if (query.visit && !visit) return <p role="alert" className="error-box">That visit isn&rsquo;t here any more.</p>;
        const [horses, work, tz] = await Promise.all([proHorses(page.id), liveText("pro_work_list"), getTz()]);
        if (horses.state !== "ok") return <p role="alert" className="error-box">Your horses didn&rsquo;t load. Reload the page to try again.</p>;
        const choices = horseChoices(horses.rows, visit?.pro_horse_id), horse = visit?.pro_horse_id ?? query.horse;
        if (choices.length === 0) return <EmptyState icon="horse" title="Add a horse first" body="A visit sheet is about one horse." action={{ label: "Add a horse", href: `/pro/horses?page=${page.id}` }} />;
        const today = todayIn(tz), name = horses.rows.find((h) => h.id === horse);
        return (
          <>
            {visit?.sent === "yes" ? <VisitSheet visit={visit} horse={name?.name ?? "Horse"} />
              : <VisitForm key={visit?.id ?? `new-${horse}-${query.stop}`} page={page.id} member={member} visit={visit} horses={choices} horse={horse} day={isYmd(query.day) ? query.day : today} stop={isId(query.stop) ? query.stop : null} work={workFor(work, desk.trade, visit?.work)} drafts={on.aiNotes} />}
            {visit && <AfterVisit visit={visit} page={page.id} linked={Boolean(name?.animal_id)} canSend={on.sendToOwner} today={today} />}
          </>
        );
      }}
    </ProFrame>
  );
}
