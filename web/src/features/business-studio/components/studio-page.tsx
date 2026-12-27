import { DoorRow, NumberRow, Part, Rows } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { getTz } from "@core/config/tz";
import { studioBoard, waitingPosts } from "../data/board";
import { StudioFrame, type StudioQuery } from "./studio-frame";

/** Owner Studio's first screen: one page's numbers, what is waiting, and a door to each tool. */
export async function StudioPage({ searchParams }: StudioQuery) {
  const query = await searchParams;
  return (
    <StudioFrame query={query} tab="board" title="Owner Studio" sub="How your page is doing and what needs you.">
      {async (page, on) => {
        const [b, posts, tz] = await Promise.all([studioBoard(page.id), waitingPosts(page.id), getTz()]), q = `?page=${page.id}`;
        if (!b) return <p role="alert" className="error-box">Your numbers didn&rsquo;t load. Reload the page to try again.</p>;
        return (
          <>
            <Part id="waiting" title="Waiting on you">
              <Rows label="Waiting on you">
                {on.questions && <DoorRow href={`/business/studio/questions${q}`} icon="help" title={b.open_questions === 0 ? "No questions waiting" : b.open_questions === 1 ? "1 question to answer" : `${b.open_questions} questions to answer`} words="From people who opened your page" />}
                {on.offers && <DoorRow href={`/business/studio/counter${q}`} icon="ticket" title="Mark an offer used" words="Type the six letters a customer shows you" />}
                <DoorRow href={`/crm?page=${page.id}`} icon="profiles" title="Contact list" words="Followers who shared, people you added, and follow-ups" />
              </Rows>
            </Part>
            <Part id="numbers" title={`Last ${b.days} days`}>
              <NumberRow items={[
                { label: "Followers", value: b.followers, href: `/profiles/${page.slug}/followers` }, { label: "New followers", value: b.new_followers },
                { label: "Shared contact", value: b.shared, href: `/crm${q}` }, { label: "Offers saved", value: b.offers_saved, href: on.offers ? `/business/studio/offers${q}` : undefined },
                { label: "Offers used", value: b.offers_used }, { label: "Code scans, all time", value: b.scans, href: on.kits ? `/business/studio/kits${q}` : undefined },
              ]} />
            </Part>
            <Part id="posts" title="Posts set for later">
              {posts.rows.length === 0 ? <p className="text-muted">None waiting. You can pick a day and time when you write a post.</p>
                : <Rows label="Posts set for later">{posts.rows.map((p) => <DoorRow key={p.id} href={`/feed/${p.id}`} icon="clock" title={p.body?.trim() || "Post with a photo or video"} words={p.publish_at ? `Goes up ${dayOf(p.publish_at, tz)}` : undefined} />)}</Rows>}
            </Part>
            <Part id="more" title="Everything for your page">
              <Rows label="Everything for your page">
                <DoorRow href={`/feed/new?page=${page.id}`} icon="pencil" title="Write a post as your page" />
                <DoorRow href="/feed/insights" icon="gauge" title="How your posts did" />
                <DoorRow href="/market" icon="wallet" title={`Listings for sale: ${b.listings}`} />
                <DoorRow href="/producer" icon="ribbon" title={`Shows coming up: ${b.shows}`} />
                <DoorRow href={`/sites${q}`} icon="globe" title="Your own website" words="A public page with your horses, offers and a contact form" />
                <DoorRow href={`/profiles/${page.slug}`} icon="eye" title="See your page as members do" />
              </Rows>
            </Part>
          </>
        );
      }}
    </StudioFrame>
  );
}
