import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { CAP_LINE, CAP_LONG } from "../../config/caps";
import { socialSwitch } from "../../config/switches";
import { getGroup, groupMembers, myGroups } from "../groups-data";
import { groupPlus } from "../plus-data";
import { AdminForm } from "../plus-forms";

export const groupAdminMetadata: Metadata = { title: "Group settings" };
const BADGES = [["new_member", "New member"], ["rising", "Rising"], ["top_contributor", "Top contributor"], ["helper", "Helper"], ["admin_pick", "Admin pick"]] as const;
const box = "grid gap-3 rounded-[16px] border border-line bg-card p-4";
const field = "grid gap-1 font-semibold";

// W37: the group admin's tools. Only the group's owner and admins reach it; the database checks every write.
export async function GroupAdminScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = (await getGroup(slug)).rows[0];
  const back = <Link href={`/groups/${slug}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Group</Link>;
  if (!g || (g.my_role !== "owner" && g.my_role !== "admin")) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="lock" title="Group admins only" body="Ask the group's owner to make you an admin." /></div>;
  const [p, members, mine, anonOn] = await Promise.all([groupPlus(g.id), groupMembers(g.id), myGroups(), socialSwitch("social_group_anonymous")]);
  const k = { group: g.id, slug };
  const auto = (kind: string) => p.auto.find((a) => a.kind === kind);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      {back}<h1>Group settings: {g.name}</h1>
      <section className={box}><h2>Rules</h2>
        {p.rules.map((r) => <AdminForm key={r.id} {...k} what="remove" label={`Remove "${r.title}"`} danger><input type="hidden" name="table" value="rule" /><input type="hidden" name="item" value={r.id} /></AdminForm>)}
        <AdminForm {...k} what="rule" label="Add rule"><label className={field}>Rule<input name="title" required maxLength={CAP_LINE} className="input min-h-12" /></label><label className={field}>More detail (optional)<textarea name="body" rows={2} maxLength={CAP_LONG} className="input" /></label></AdminForm>
      </section>
      <section className={box}><h2>Join questions</h2>
        {p.questions.map((q) => <AdminForm key={q.id} {...k} what="remove" label={`Remove "${q.question}"`} danger><input type="hidden" name="table" value="question" /><input type="hidden" name="item" value={q.id} /></AdminForm>)}
        <AdminForm {...k} what="question" label="Add question"><label className={field}>Question<input name="question" required maxLength={CAP_LINE} className="input min-h-12" /></label><label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="required" value="1" defaultChecked className="size-5 accent-teal" />Must answer</label></AdminForm>
      </section>
      <section className={box}><h2>Channels</h2>
        {p.channels.map((c) => <AdminForm key={c.id} {...k} what="remove" label={`Remove ${c.name}`} danger><input type="hidden" name="table" value="channel" /><input type="hidden" name="item" value={c.id} /></AdminForm>)}
        <AdminForm {...k} what="channel" label="Add channel"><label className={field}>Name<input name="name" required maxLength={CAP_LINE} className="input min-h-12" placeholder="For sale" /></label></AdminForm>
      </section>
      <section className={box}><h2>Auto rules</h2>
        <AdminForm {...k} what="auto" label="Save"><input type="hidden" name="kind" value="approve_if_answered" /><label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="enabled" value="1" defaultChecked={auto("approve_if_answered")?.enabled ?? false} className="size-5 accent-teal" />Let people in once they answer every required question</label></AdminForm>
        <AdminForm {...k} what="auto" label="Save"><input type="hidden" name="kind" value="hold_posts_with_words" /><label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="enabled" value="1" defaultChecked={auto("hold_posts_with_words")?.enabled ?? false} className="size-5 accent-teal" />Hold posts with these words for review</label><label className={field}>Words, separated by commas<input name="words" defaultValue={auto("hold_posts_with_words")?.words.join(", ")} className="input min-h-12" /></label></AdminForm>
      </section>
      <section className={box}><h2>Group setup</h2>
        <AdminForm {...k} what="settings" label="Save">
          <label className={field}>Part of a bigger group<select name="parent" defaultValue={p.parent_id ?? ""} className="input min-h-12"><option value="">None</option>{mine.rows.filter((m) => m.id !== g.id && (m.my_role === "owner" || m.my_role === "admin")).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          {anonOn && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="anonymous" value="1" defaultChecked={p.allow_anonymous} className="size-5 accent-teal" />Members may post without their name (admins still see it)</label>}
        </AdminForm>
      </section>
      <section className={box}><h2>Badges</h2>
        <AdminForm {...k} what="badge" label="Give badge">
          <label className={field}>Member<select name="user" className="input min-h-12">{members.rows.filter((m) => m.status === "active").map((m) => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
          <label className={field}>Badge<select name="badge" className="input min-h-12">{BADGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </AdminForm>
      </section>
    </div>
  );
}
