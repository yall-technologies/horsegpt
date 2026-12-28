import { getMe } from "@core/supabase/server";
import { liveNumbers } from "@core/policy/live";
import { EmptyState } from "@core/ui/empty-state";
import { getEventCard, getPost, getPostLine, getResultCard, tagOptions } from "@/lib/data/social";
import { getGroupById } from "@/lib/data/groups";
import type { FeedPost } from "@/lib/social-card";
import { isUuid } from "@/lib/social-core";
import { myPages } from "../data/contacts";
import { myLists, myPeople, mySocialPrefs } from "../data/people";
import { myListings } from "@/lib/data/market";
import { myExtras } from "../data/extras";
import { groupMore } from "../data/groups";
import { membershipCard } from "../data/memberships";
import { moreSwitches } from "../data/more-switches";
import { setCard } from "../data/sets";
import { feedSwitches } from "../data/switches";
import { NO_EXTRAS, type Extras } from "../domain/extras";
import { waitingPollDays, type ComposeRun, type ComposeStart } from "../domain/compose";
import { ComposeForm } from "./compose-form";
import { FeedFrame } from "./feed-frame";

const TEXT_START = 500;
const REF = { team: "team_id", list: "circle_ref" } as const;
const audienceOf = (p: FeedPost) => (p.audience === "team" || p.audience === "list" ? `${p.audience}:${p[REF[p.audience]]}` : p.audience);

/** The boxes of the post being changed, as they are now. */
const fromPost = (p: FeedPost): Partial<ComposeStart> => ({
  id: p.id, live: p.state === "live" || p.state === "waiting", kind: p.kind, body: p.body, audience: audienceOf(p), files: p.media.map((m, i) => ({ path: m.path, url: m.url ?? null, alt: p.alts[i] ?? "", caption: p.more.captions?.[i] ?? "", video: m.kind === "video" })),
  place: p.place ?? "", whoComments: p.who_comments, hideCounts: p.hide_counts, poll: p.poll?.options ?? [], pollDays: p.state === "live" ? 1 : waitingPollDays(p.poll?.ends_at), publishAt: p.publish_at, page: p.page?.id ?? "", group: p.group,
  quote: p.quote && "id" in p.quote ? { id: p.quote.id, author: p.quote.author_name, body: p.quote.body } : null,
  file: p.more.file ?? null, sound: p.more.sound_of ? null : p.more.sound_path ?? null,
});

type Query = Record<string, string | undefined>;
/** New post. Can start from a horse, page, event, result, group, a post to repost, or a run to film; ?edit= opens one of mine; ?as=story makes a story. */
export async function ComposePage({ q, run }: { q: Query; run: ComposeRun | null }) {
  const me = await getMe();
  const one = async (id: string | undefined) => (isUuid(id) ? (await getPost(id)).rows[0] ?? null : null);
  const [tags, show, result, editing, quoted, group, lists, pages, prefs, on, n, newer, people, ads, sound, beside, set] = await Promise.all([
    tagOptions(me?.userId ?? ""), isUuid(q.event) ? getEventCard(q.event) : null, isUuid(q.result) ? getResultCard(q.result) : null, one(q.edit), isUuid(q.quote) ? getPostLine(q.quote) : null, isUuid(q.group) ? getGroupById(q.group) : null, myLists(), myPages(), mySocialPrefs(), feedSwitches(),
    liveNumbers(["post_length", "post_photos_max", "poll_choices_max", "poll_days_max", "post_file_mb", "post_clip_marks_max"]),
    moreSwitches(), myPeople(), myListings(), one(q.sound), one(q.beside), isUuid(q.set) ? setCard(q.set) : null,
  ]);
  const at = group ?? editing?.group ?? null;
  const [plan, groupSet, old] = await Promise.all([me && newer.members ? membershipCard(me.userId) : null, at ? groupMore(at.id) : null, editing ? myExtras(editing) : null]);
  if (show && !tags.events.some((e) => e.id === show.id)) tags.events.unshift({ id: show.id, name: show.name });
  if (q.run && !run) return <FeedFrame><EmptyState icon="video" title="We can't find that run" body="Its results may have been corrected since. Open the show again and pick the run." action={{ label: "Find results", href: "/results/find" }} /></FeedFrame>;
  if ((q.edit && !editing?.mine) || (q.quote && quoted?.audience !== "everyone") || (q.group && !group)) return <FeedFrame><EmptyState icon="eyeOff" title="That isn't here any more" body="It was deleted, or it isn't yours to change." action={{ label: "Write a new post", href: "/feed/new" }} /></FeedFrame>;
  const story = editing ? editing.kind === "story" : q.as === "story";
  if (story && !on.stories) return <FeedFrame><EmptyState icon="camera" title="Stories are switched off right now" action={{ label: "Write a post", href: "/feed/new" }} /></FeedFrame>;
  const live = !story && !editing && q.as === "live";
  if (live && !newer.live) return <FeedFrame><EmptyState icon="video" title="Lives are switched off right now" action={{ label: "Write a post", href: "/feed/new" }} /></FeedFrame>;
  const from = (p: FeedPost | null) => (p && !p.more.no_remix ? { id: p.id, name: p.author_name } : null);
  const extras: Extras = old ?? { ...NO_EXTRAS, soundOf: from(sound), beside: from(beside), topic: q.topic && groupSet?.topics.includes(q.topic) ? q.topic : "", live: live ? { kind: q.kind === "together" ? "together" : "video", link: "", questions: true, startsAt: "" } : null };
  const pick = (v: string | undefined, list: { id: string }[]) => (v && list.some((x) => x.id === v) ? v : "");
  const start: ComposeStart = {
    id: null, live: false, kind: story ? "story" : "post", body: (q.text ?? run?.label ?? "").slice(0, TEXT_START), audience: prefs.audience, files: [], place: "", whoComments: prefs.who_comments, hideCounts: prefs.hide_counts,
    poll: [], pollDays: 1, publishAt: null, page: on.pagePosts ? pick(q.page, pages) : "", group, quote: quoted ? { id: quoted.id, author: quoted.author_name, body: quoted.body ?? "" } : null,
    horse: pick(q.horse, tags.horses), profile: pick(q.profile, tags.profiles), event: pick(q.event, tags.events), extras, file: null, sound: null, set: !editing && !story && !group && set?.mine && set.kind !== "folder" ? { id: set.id, name: set.name } : null, ...(editing ? fromPost(editing) : null),
  };
  const title = editing ? (editing.kind === "story" ? "Change your story" : "Change your post") : run ? "Add a video of this run" : story ? "New story" : live ? "New live" : beside ? "Add your video to theirs" : quoted ? "Repost" : "New post";
  const sub = run ? "It goes up as a post, and plays on the run's page for whoever you pick." : editing ? "People who saw it can see that it changed, and what it said before." : story ? "A photo, a short video or a few words that show for a short time." : "Share a ride, a result, a new horse or barn news.";
  return (
    <FeedFrame title={title} sub={sub} back={group ? { href: `/groups/${group.slug}`, label: group.name } : undefined}>
      <ComposeForm start={start} result={result} run={run}
        choices={{ ...tags, lists: lists.rows, pages: on.pagePosts ? pages : [], schedule: on.schedule,
          more: { listings: ads.rows.filter((a) => a.status === "active").map((a) => ({ id: a.id, name: a.title })), people: people.rows.map((p) => ({ id: p.user_id, name: p.name })), topics: groupSet?.topics ?? [], nameless: newer.nameless && Boolean(groupSet?.allow_anonymous), members: Boolean(plan), video: newer.video, phone: newer.phone, help: newer.help },
          limits: { length: n.post_length, files: n.post_photos_max, fileMb: n.post_file_mb, marks: n.post_clip_marks_max, pollChoices: n.poll_choices_max, pollDays: n.poll_days_max } }} />
    </FeedFrame>
  );
}
