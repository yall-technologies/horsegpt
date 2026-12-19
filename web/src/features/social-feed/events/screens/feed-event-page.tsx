import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, PageHeader } from "@core/ui";
import { isUuid } from "../../domain/social-core";
import { socialLimits } from "../../config/limits";
import { listFeed } from "../../feed/social-data";
import { PostFeed } from "../../posts/post-feed";
import { memberNames } from "../../people/member-names";
import { attendees, eventCard } from "../event-data";
import { RsvpPanel } from "../rsvp-panel";

export const feedEventMetadata: Metadata = { title: "Event" };

// The social side of an event: RSVP, who's going and posts tagged with it. The event record is the Events app's.
export async function FeedEventScreen({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const e = await eventCard(id);
  if (!e) notFound();
  const lim = await socialLimits();
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [posts, people] = await Promise.all([listFeed("event", before, id), attendees(id, lim.social_feed_page_size)]);
  const names = await memberNames(people.rows.map((p) => p.member));
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title={e.name} sub={[e.starts_on, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")} />
      <Link href={`/events/${e.slug}`} className="inline-flex min-h-12 items-center font-semibold">Event details and entries</Link>
      <RsvpPanel event={id} />
      {people.rows.length > 0 && (
        <section className="grid gap-2"><h2>Going and interested</h2>
          <ul className="flex flex-wrap gap-2">{people.rows.map((p) => {
            const n = names.get(p.member);
            return <li key={p.member} className="tag">{n?.handle ? <Link href={`/members/${n.handle}`}>{n.name}</Link> : n?.name ?? "Member"}{p.status === "interested" ? " · interested" : ""}</li>;
          })}</ul>
        </section>
      )}
      <section className="grid gap-2"><h2>Posts</h2>
        <ButtonLink href={`/feed/new?event=${id}`} icon="plus" className="justify-self-start">Post about this event</ButtonLink>
        {posts.rows.length === 0 ? <p className="text-muted">No posts about this event yet.</p> : <PostFeed posts={posts.rows} base={`/feed/event/${id}`} pageSize={lim.social_feed_page_size} />}
      </section>
    </div>
  );
}
