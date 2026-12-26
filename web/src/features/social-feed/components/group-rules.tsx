import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { liveNumbers } from "@core/policy/live";
import { askToJoin } from "../actions/ask-to-join";
import { saveGroupRules } from "../actions/save-group-rules";
import { groupFamily, groupNumbers, groupsIRun, type GroupRules } from "../data/groups";

/** The group's rules, and the groups above and below it. Shown to anybody who can see the group. */
export async function GroupAbout({ id, rules }: { id: string; rules: GroupRules }) {
  const family = await groupFamily(id, rules.parent_id);
  return (
    <>
      {rules.rules && <details className="rounded-[14px] border border-line bg-side"><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Group rules</summary><p className="whitespace-pre-line px-4 pb-4 long-text">{rules.rules}</p></details>}
      {family.parent && <p>Part of <Link href={`/groups/${family.parent.slug}`} className="font-semibold">{family.parent.name}</Link></p>}
      {family.chapters.length > 0 && <p className="flex flex-wrap gap-x-4">Chapters: {family.chapters.map((c) => <Link key={c.id} href={`/groups/${c.slug}`} className="font-semibold">{c.name}</Link>)}</p>}
    </>
  );
}

/** Asking to join, with the group's own questions. */
export function JoinAsk({ id, questions }: { id: string; questions: string[] }) {
  return (
    <ActionForm action={askToJoin} hidden={{ group: id }} submit="Ask to join">
      {questions.map((q, i) => <div key={q} className="field"><label htmlFor={`q-${i}`}>{q}</label><input id={`q-${i}`} name="answer" required maxLength={500} className="input min-h-12" /></div>)}
      <div className="field"><label htmlFor="join-note">Note to the group admins (optional)</label><input id="join-note" name="note" maxLength={300} className="input min-h-12" placeholder="How you know the group" /></div>
    </ActionForm>
  );
}

const Tick = ({ name, on, children }: { name: string; on: boolean; children: React.ReactNode }) => (
  <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5 accent-[var(--color-teal)]" />{children}</label>
);

/** For the group's owner and admins: its rules, its questions, and how posts go up. */
export async function GroupRulesForm({ id, rules }: { id: string; rules: GroupRules }) {
  const [{ group_questions_max: most }, run] = await Promise.all([liveNumbers(["group_questions_max"]), groupsIRun(id)]);
  return (
    <details className="border-t border-line pt-1">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Rules, questions and posting</summary>
      <ActionForm action={saveGroupRules} hidden={{ group: id }} submit="Save" className="pt-2">
        <div className="field"><label htmlFor="g-rules">Group rules</label><textarea id="g-rules" name="rules" rows={4} maxLength={2000} defaultValue={rules.rules ?? ""} className="input py-3" /></div>
        <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">Questions for people who ask to join</legend>
          {Array.from({ length: Math.max(most, rules.join_questions.length) }, (_, i) => <input key={i} name="question" maxLength={200} defaultValue={rules.join_questions[i] ?? ""} aria-label={`Question ${i + 1}`} placeholder={`Question ${i + 1}`} className="input min-h-12" />)}
        </fieldset>
        <Tick name="approve" on={rules.approve_posts}>An admin looks at each post before it goes up</Tick>
        <Tick name="block_links" on={rules.block_links}>No links in members&rsquo; posts</Tick>
        {(run.length > 0 || rules.parent_id) && (
          <div className="field"><label htmlFor="g-parent">Chapter of</label>
            <select id="g-parent" name="parent" defaultValue={rules.parent_id ?? ""} className="input min-h-12"><option value="">Not a chapter</option>{run.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>
        )}
      </ActionForm>
    </details>
  );
}

const FIGURES = [["members", "Members"], ["joined", "Joined"], ["active", "Taking part"], ["posts", "Posts"], ["comments", "Comments"]] as const;
/** For the group's owner and admins: the last 30 days in totals. */
export async function GroupNumbersCard({ id }: { id: string }) {
  const n = (await groupNumbers(id)).rows[0];
  if (!n) return null;
  return (
    <section aria-label="The last 30 days" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 className="text-[17px]">The last 30 days</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">{FIGURES.map(([k, label]) => <div key={k}><dt className="text-[14.5px] text-muted">{label}</dt><dd className="num text-[22px] font-bold">{n[k]}</dd></div>)}</dl>
    </section>
  );
}
