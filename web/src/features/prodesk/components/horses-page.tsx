import { getTz } from "@core/config/tz";
import { DoorRow, Fold, Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { Button, ButtonLink } from "@core/ui/button";
import { todayIn } from "@/lib/care-dates";
import { proHorses } from "../data/horses";
import { dueFirst, findHorses, lastNext } from "../domain/horses";
import { HorseForm } from "./horse-form";
import { ProFrame, type ProQuery } from "./pro-frame";

export async function HorsesPage({ searchParams }: ProQuery) {
  const query = await searchParams, show = query.show === "due" || query.show === "away" ? query.show : "all";
  return (
    <ProFrame asked={query.page} tab="horses" title="Horses" sub="Every horse you look after, due first." path="/pro/horses">
      {async ({ page }) => {
        const [horses, tz] = await Promise.all([proHorses(page.id, show === "due"), getTz()]), today = todayIn(tz), words = query.q ?? "";
        const shown = findHorses(dueFirst(horses.rows.filter((h) => h.archived === (show === "away"))), words);
        const to = (s: string) => `/pro/horses?page=${page.id}&show=${s}`;
        return (
          <>
            <Fold title="Add a horse" open={horses.state === "ok" && horses.rows.length === 0 && show === "all"}><HorseForm page={page.id} /></Fold>
            <nav aria-label="Which horses" className="flex flex-wrap gap-2">
              {([["all", "All"], ["due", "Due soon"], ["away", "Put away"]] as const).map(([key, label]) => <ButtonLink key={key} size="sm" href={to(key)} variant={show === key ? "primary" : "secondary"} aria-current={show === key ? "true" : undefined}>{label}</ButtonLink>)}
            </nav>
            <form method="get" className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="page" value={page.id} /><input type="hidden" name="show" value={show} />
              <label className="field grid min-w-0 flex-1 gap-1">Find a horse, person or place<input name="q" defaultValue={words} className="input min-h-12" /></label>
              <Button type="submit" icon="search">Find</Button>
            </form>
            <Listing state={horses.state} count={shown.length} what="Your horses" icon="horse" empty={words ? "No horse matches that" : show === "due" ? "No horses due soon" : show === "away" ? "No horses put away" : "No horses yet"} hint={words || show !== "all" ? "Tap All to see every horse." : "Add your first horse above. Then you can plan stops and write visits."}>
              <Rows label="Horses">{shown.map((h) => <DoorRow key={h.id} href={`/pro/horses/${h.id}?page=${page.id}`} icon="horse" title={h.person ? `${h.name} (${h.person})` : h.name} words={lastNext(h, today)} />)}</Rows>
            </Listing>
          </>
        );
      }}
    </ProFrame>
  );
}
