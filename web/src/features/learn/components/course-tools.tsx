import Link from "next/link";
import { ButtonLink } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { myBarns, type Course, type EditorQuestion, type LessonRow } from "@/lib/data/learn";
import { LEVELS, LIMITS, TOPICS, courseHref, lessonHref } from "@/lib/learn-core";
import { Fold } from "./fold";
import { ProgramForm } from "./program-form";
import { QuickForm } from "./quick-form";
import { editCourse, editQuestion, moveLesson, removeProgram } from "../actions/teach";
import { coursePrograms } from "../data/together";

const CHOICES = Array.from({ length: LIMITS.choicesMax }, (_, i) => i);

async function CourseDetails({ course }: { course: Course }) {
  const found = await myBarns();
  const barns = course.barn_id && !found.some((b) => b.barn_id === course.barn_id) ? [...found, { barn_id: course.barn_id, name: course.barn_name ?? "your team" }] : found;
  const id = course.id;
  return (
    <Fold label="Change the course" icon="pencil">
      <QuickForm action={editCourse} hidden={{ id }} label="Save course" variant="secondary" keep>
        <div className="field"><label htmlFor={`ct-${id}`}>Course name</label>
          <input id={`ct-${id}`} name="title" className="input" maxLength={LIMITS.title} defaultValue={course.title} required /></div>
        <div className="field"><label htmlFor={`cs-${id}`}>What it covers</label>
          <textarea id={`cs-${id}`} name="summary" rows={3} maxLength={LIMITS.summary} className="input resize-y py-3" defaultValue={course.summary} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field"><label htmlFor={`cp-${id}`}>Topic</label>
            <select id={`cp-${id}`} name="topic" className="input" defaultValue={course.topic}>{TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor={`cl-${id}`}>Level</label>
            <select id={`cl-${id}`} name="level" className="input" defaultValue={course.level}>{LEVELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        </div>
        <div className="field"><label htmlFor={`cb-${id}`}>Farm or team that can see it</label>
          <select id={`cb-${id}`} name="barn_id" className="input" defaultValue={course.barn_id ?? ""}>
            <option value="">No team</option>{barns.map((b) => <option key={b.barn_id} value={b.barn_id}>My team at {b.name}</option>)}
          </select></div>
      </QuickForm>
    </Fold>
  );
}

function LessonOrder({ course, lessons }: { course: Course; lessons: LessonRow[] }) {
  if (!lessons.length) return null;
  return (
    <Fold label="Change lessons and their order" icon="pencil">
      <ol className="grid gap-2">
        {lessons.map((l, i) => (
          <li key={l.id} className="grid gap-2 rounded-[12px] border border-line p-3">
            <p className="font-semibold long-text">{i + 1}. {l.title}</p>
            <div className="flex flex-wrap items-start gap-2">
              <ButtonLink href={`${lessonHref(course.slug, l.slug)}/edit`} size="sm" icon="pencil" aria-label={`Edit lesson ${i + 1}`}>Edit</ButtonLink>
              {i > 0 && <QuickForm action={moveLesson} hidden={{ id: l.id, up: "1" }} label="Move earlier" busyLabel="Moving…" variant="secondary" size="sm" />}
              {i < lessons.length - 1 && <QuickForm action={moveLesson} hidden={{ id: l.id, up: "0" }} label="Move later" busyLabel="Moving…" variant="secondary" size="sm" />}
            </div>
          </li>
        ))}
      </ol>
    </Fold>
  );
}

async function Programs({ course }: { course: Course }) {
  const programs = await coursePrograms(course.id);
  if (programs.state === "missing") return null;
  if (programs.state === "error") return <LoadFailed what="the programs" href={courseHref(course.slug)} />;
  return (
    <>
      <Fold label="Add a program">
        <p className="text-[15px] text-muted">A program is a conditioning plan or an arena routine that learners can add to their training plans.</p>
        <ProgramForm courseId={course.id} />
      </Fold>
      {programs.rows.map((p) => (
        <Fold key={p.id} label={`Change program: ${p.title}`} icon="pencil">
          {p.locked ? <p className="text-muted">You can remove this program, but its lines can&rsquo;t be opened here.</p> : <ProgramForm courseId={course.id} program={p} />}
          <QuickForm action={removeProgram} hidden={{ id: p.id }} label="Remove program" confirm="Tap again to remove" variant="ghost" size="sm" />
        </Fold>
      ))}
    </>
  );
}

function QuestionChange({ q }: { q: EditorQuestion }) {
  return (
    <Fold label={`Change quiz question ${q.position}`} icon="pencil">
      <QuickForm action={editQuestion} hidden={{ id: q.id }} label="Save question" variant="secondary" keep>
        <div className="field"><label htmlFor={`qp-${q.id}`}>Question</label>
          <input id={`qp-${q.id}`} name="prompt" className="input" maxLength={LIMITS.prompt} defaultValue={q.prompt} required /></div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Answers (pick the right one)</legend>
          {CHOICES.map((i) => (
            <div key={i} className="flex items-center gap-2">
              <label className="grid h-11 w-11 shrink-0 place-items-center">
                <input type="radio" name="answer" value={i} defaultChecked={q.answer === i} className="h-6 w-6 accent-[var(--color-teal)]" />
                <span className="sr-only">Answer {i + 1} is the right one</span>
              </label>
              <label htmlFor={`qc-${q.id}-${i}`} className="sr-only">Answer {i + 1}</label>
              <input id={`qc-${q.id}-${i}`} name={`choice${i + 1}`} className="input" maxLength={LIMITS.choice} defaultValue={q.choices[i] ?? ""} />
            </div>
          ))}
        </fieldset>
        <div className="field"><label htmlFor={`qe-${q.id}`}>Why it&rsquo;s right (optional)</label>
          <input id={`qe-${q.id}`} name="explanation" className="input" maxLength={LIMITS.explanation} defaultValue={q.explanation} /></div>
      </QuickForm>
    </Fold>
  );
}

/** For the people who can change a course. */
export async function CourseTools({ course, lessons, questions }: { course: Course; lessons: LessonRow[]; questions: EditorQuestion[] }) {
  if (!course.can_edit) return null;
  return (
    <div className="grid gap-3">
      {course.status === "published" && <p className="notice">This course is shared with everyone. If you change it, it goes back to a HorseGPT editor for a check.</p>}
      <Link href={`${courseHref(course.slug)}/numbers`} className="inline-flex min-h-12 items-center justify-self-start font-semibold">See how this course is doing</Link>
      <CourseDetails course={course} />
      <LessonOrder course={course} lessons={lessons} />
      <Programs course={course} />
      {questions.map((q) => <QuestionChange key={q.id} q={q} />)}
    </div>
  );
}
