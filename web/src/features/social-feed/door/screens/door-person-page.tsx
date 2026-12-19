import type { Metadata } from "next";
import { socialLimits } from "../../config/limits";
import { isHandle } from "../../domain/member-handle";
import { publicPerson, publicPosts } from "../public-data";
import { DoorFrame, MembersOnly, placeLine } from "../door-bits";

type Props = { params: Promise<{ handle: string }> };

export async function doorPersonMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  const p = isHandle(handle) ? await publicPerson(handle) : null;
  return { title: p ? p.display_name : "Only for members" };
}

// C24: a member's public page for anyone, signed in or not.
export async function DoorPersonScreen({ params }: Props) {
  const { handle } = await params;
  const p = isHandle(handle) ? await publicPerson(handle) : null;
  if (!p) return <MembersOnly />;
  const posts = await publicPosts(p.handle, (await socialLimits()).social_feed_page_size);
  const sub = [p.competes_as && `Competes as ${p.competes_as}`, p.roles.join(", "), placeLine(p.city, p.residence_state)].filter(Boolean).join(" · ");
  return (
    <DoorFrame name={p.display_name} sub={sub || undefined}>
      <section className="grid gap-3" aria-label="Posts">
        <h2 className="text-[19px] font-bold">Posts</h2>
        {posts.rows.length === 0 ? <p className="text-muted">No public posts yet.</p> : (
          <ul className="grid gap-3">
            {posts.rows.map((x) => (
              <li key={x.id} className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
                <p className="text-[14.5px] text-muted">{new Date(x.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
                {x.body && <p className="long-text">{x.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </DoorFrame>
  );
}
