import Link from "next/link";
import { EmptyState } from "@core/ui";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import type { HorseRecord } from "@/lib/data/horses";
import { LifeForm, MilestoneForm, MilestoneList, SHOWS, moreRows, showOf, storyOrder, type Life } from "@features/my-horses";
import { SeasonTable, StoryList, loadStory, storyRules } from "@features/my-horses/server";

type Props = { animalId: string | null; horse: HorseRecord; life: Life; canEdit: boolean; show?: string; rows?: string; href: string };
const fold = "rounded-[14px] border border-line bg-side";
const foldTitle = "flex min-h-12 cursor-pointer items-center px-4 font-semibold";

// The horse's story: about, pinned milestones, each season, then everything by date.
export async function StoryTab({ animalId, horse, life, canEdit, show: typed, rows, href }: Props) {
  if (!animalId) return <EmptyState icon="clock" title="No story for this horse" body="Add the horse to your horses, then its milestones, photos, results and care show here by date." />;
  const name = horse.callName || horse.name;
  const show = showOf(typed);
  const [story, rules, tz] = await Promise.all([loadStory(animalId, { ref: horse.ref, name, foaled: horse.foaled }), storyRules(), getTz()]);
  const today = todayIn(tz);
  const all = storyOrder(story.items, show);
  const shown = moreRows(rows, rules.rows);
  return (
    <div className="mt-6 grid max-w-[820px] gap-7">
      {story.failed && <p role="alert" className="error-box">Part of the story didn&rsquo;t load. Reload the page to try again.</p>}
      {(life.about || life.tribute || canEdit) && (
        <section aria-labelledby="about" className="grid gap-3">
          <h2 id="about">About {name}</h2>
          {life.status === "died" && life.tribute && <blockquote className="border-l-4 border-gold pl-4 long-text whitespace-pre-wrap" data-testid="tribute">{life.tribute}</blockquote>}
          {life.about ? <p className="long-text whitespace-pre-wrap" data-testid="about-text">{life.about}</p> : canEdit && <p className="text-muted">Nothing written yet.</p>}
          {canEdit && <details className={fold}><summary className={foldTitle}>Edit about, or mark retired or died</summary><LifeForm animalId={animalId} name={name} life={life} today={today} quiet={rules.quiet} /></details>}
        </section>
      )}
      {(canEdit || story.milestones.some((m) => m.pinned)) && (
        <section aria-labelledby="milestones" className="grid gap-3">
          <h2 id="milestones">Milestones</h2>
          <MilestoneList animalId={animalId} milestones={story.milestones} kinds={rules.kinds} today={today} canEdit={canEdit} />
          {canEdit && <details className={fold}><summary className={foldTitle}>Add a milestone</summary><MilestoneForm key={story.milestones.length} animalId={animalId} kinds={rules.kinds} today={today} /></details>}
        </section>
      )}
      <SeasonTable seasons={story.seasons} />
      <section aria-labelledby="timeline" className="grid gap-4">
        <h2 id="timeline">Timeline</h2>
        <nav aria-label="Show in the timeline" className="flex flex-wrap gap-2">
          {SHOWS.map(([k, l]) => <Link key={k} href={`${href}&show=${k}`} scroll={false} aria-current={k === show ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 no-underline ${k === show ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:text-ink"}`}>{l}</Link>)}
        </nav>
        <StoryList items={all.slice(0, shown)} canEdit={canEdit} />
        {all.length > shown && <Link href={`${href}&show=${show}&rows=${shown + rules.rows}`} scroll={false} className="inline-flex min-h-12 items-center font-semibold">Show more ({all.length - shown} older)</Link>}
      </section>
    </div>
  );
}
