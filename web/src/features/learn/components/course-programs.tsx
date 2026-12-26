import { Badge } from "@core/ui";
import { SectionTitle } from "@/components/learn/parts";
import { LoadFailed } from "@/components/social/states";
import { listHorses, callName } from "@/lib/data/care";
import { courseHref } from "@/lib/learn-core";
import { ArenaDrawing } from "./arena-drawing";
import { Fold } from "./fold";
import { QuickForm } from "./quick-form";
import { loadProgram } from "../actions/teach";
import { coursePrograms, type Program } from "../data/together";
import { byDay, lineDetail, plural, spots } from "../domain/program";

type Horses = { id: string; name: string }[];

function Lines({ program }: { program: Program }) {
  const items = program.items ?? [];
  return (
    <div className="grid gap-3">
      {program.kind === "routine" && spots(items).length > 0 && <ArenaDrawing items={items} />}
      {byDay(items).map((g) => (
        <div key={g.day} className="grid gap-1">
          <h4 className="font-semibold">{g.day}</h4>
          <ul className="grid gap-1">
            {g.lines.map(({ n, item }) => (
              <li key={n} className="long-text">
                <span className="font-semibold">{n}. {item.exercise}</span>
                <span className="text-muted"> · {item.minutes} min{lineDetail(item) ? ` · ${lineDetail(item)}` : ""}</span>
                {item.note && <span className="block text-[15px] text-muted">{item.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AddToPlans({ program, horses }: { program: Program; horses: Horses }) {
  return (
    <Fold label="Add to my training plans">
      <QuickForm action={loadProgram} hidden={{ id: program.id }} label="Add it" busyLabel="Adding…" variant="secondary">
        {horses.length > 0 && (
          <div className="field"><label htmlFor={`horse-${program.id}`}>Horse (optional)</label>
            <select id={`horse-${program.id}`} name="animal_id" className="input" defaultValue="">
              <option value="">No horse</option>{horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select></div>
        )}
        <div className="field"><label htmlFor={`start-${program.id}`}>Start date (today if left empty)</label>
          <input id={`start-${program.id}`} name="starts_on" type="date" className="input" /></div>
      </QuickForm>
    </Fold>
  );
}

export async function CoursePrograms({ courseId, slug }: { courseId: string; slug: string }) {
  const programs = await coursePrograms(courseId);
  if (programs.state === "missing") return null;
  if (programs.state === "error") return <LoadFailed what="the programs" href={courseHref(slug)} />;
  if (!programs.rows.length) return null;
  const horses: Horses = programs.rows.some((p) => !p.locked) ? (await listHorses()).rows.map((h) => ({ id: h.id, name: callName(h) })) : [];
  return (
    <section id="programs" aria-labelledby="programs-h">
      <SectionTitle icon="steps"><span id="programs-h">Programs</span></SectionTitle>
      <ul className="grid gap-3">
        {programs.rows.map((p) => (
          <li key={p.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <div className="grid gap-1">
              <h3 className="text-[17px] font-bold long-text">{p.title}</h3>
              <p className="flex flex-wrap items-center gap-2 text-[14.5px] text-muted">
                <Badge tone="neutral">{p.kind === "routine" ? "Arena routine" : "Conditioning plan"}</Badge>
                {plural(p.weeks, "week")} · {plural(p.line_count, "line")}
              </p>
              {p.about && <p className="whitespace-pre-line long-text">{p.about}</p>}
            </div>
            {p.locked ? <p className="text-muted">This program comes with the course. Get the course to see it.</p> : <><Lines program={p} /><AddToPlans program={p} horses={horses} /></>}
          </li>
        ))}
      </ul>
    </section>
  );
}
