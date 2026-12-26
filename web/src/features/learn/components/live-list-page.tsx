import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BackLink, NotOnYet, SectionTitle } from "@/components/learn/parts";
import { liveLessons, type Live } from "../data/together";
import { learnSwitches } from "../data/switches";
import { groupLive, seatsWords } from "../domain/together";
import { When } from "./when";

const HERE = "/learn/live";

function LiveList({ rows }: { rows: Live[] }) {
  return (
    <ul className="grid gap-3">
      {rows.map((l) => (
        <li key={l.id}>
          <Link href={`${HERE}/${l.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="font-bold long-text">{l.title}</span>
            <span className="text-[15px]"><When iso={l.starts_at} /></span>
            <span className="text-[14px] text-muted long-text">{l.minutes} min · with {l.teacher_name} · {seatsWords(l.seats, l.taken)}</span>
            <span className="flex flex-wrap gap-2">
              {l.cancelled && <Badge tone="danger">Cancelled</Badge>}
              {l.mine && <Badge tone="teal">You teach this</Badge>}
              {!l.mine && l.seated && <Badge tone="ok">You have a seat</Badge>}
              {l.locked && <Badge>Comes with a course</Badge>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export async function LiveListPage() {
  const [sw, lessons] = await Promise.all([learnSwitches(), liveLessons()]);
  const back = <BackLink href="/learn" label="Learn" />;
  if (!sw.live || lessons.state === "missing") return <div className="mx-auto max-w-[760px]">{back}<NotOnYet what="Live lessons" /></div>;
  const g = groupLive(lessons.rows);
  const ahead = [["mine", "You teach", g.mine], ["seated", "Your seats", g.seated], ["open", "Open to join", g.open]] as const;
  const none = ahead.every(([, , rows]) => rows.length === 0);
  return (
    <div className="mx-auto max-w-[760px]">
      {back}
      <PageHeader title="Live lessons" sub="Lessons at a set day and time, with a teacher."
        action={<ButtonLink href={`${HERE}/new`} variant="primary" icon="plus">Put up a live lesson</ButtonLink>} />
      {lessons.state === "error" ? <LoadFailed what="live lessons" href={HERE} /> : (
        <>
          <section aria-labelledby="ahead" className="grid gap-4">
            <SectionTitle><span id="ahead">Coming up</span></SectionTitle>
            {none && <EmptyState title="Nothing on the calendar yet" body="Look at the courses while you wait." action={{ label: "See all courses", href: "/learn" }} />}
            {ahead.map(([key, label, rows]) => rows.length > 0 && (
              <div key={key} className="grid gap-3"><h3 className="text-[17px]">{label}</h3><LiveList rows={rows} /></div>
            ))}
          </section>
          {g.past.length > 0 && (
            <section aria-labelledby="past">
              <SectionTitle><span id="past">Past</span></SectionTitle>
              <LiveList rows={g.past} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
