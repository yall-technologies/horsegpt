import type { Metadata } from "next";
import { publicGroup, publicPage } from "../public-data";
import { DoorFrame, MembersOnly, placeLine } from "../door-bits";

type Props = { params: Promise<{ slug: string }> };
const SLUG = /^[a-z0-9-]{2,80}$/;

export async function doorPageMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = SLUG.test(slug) ? await publicPage(slug) : null;
  return { title: p ? p.name : "Only for members" };
}

// C24: a farm, business, club or event page for anyone.
export async function DoorPageScreen({ params }: Props) {
  const { slug } = await params;
  const p = SLUG.test(slug) ? await publicPage(slug) : null;
  if (!p) return <MembersOnly />;
  return (
    <DoorFrame name={p.name} sub={[p.kind, placeLine(p.city, p.state)].filter(Boolean).join(" · ")}>
      {p.about && <p className="long-text">{p.about}</p>}
      {p.website?.startsWith("https://") && <a href={p.website} rel="noopener noreferrer nofollow" target="_blank" className="font-semibold">Website</a>}
    </DoorFrame>
  );
}

export async function doorGroupMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const g = SLUG.test(slug) ? await publicGroup(slug) : null;
  return { title: g ? g.name : "Only for members" };
}

export async function DoorGroupScreen({ params }: Props) {
  const { slug } = await params;
  const g = SLUG.test(slug) ? await publicGroup(slug) : null;
  if (!g) return <MembersOnly />;
  return (
    <DoorFrame name={g.name} sub={["Group", placeLine(g.city, g.state)].filter(Boolean).join(" · ")}>
      {g.about && <p className="long-text">{g.about}</p>}
    </DoorFrame>
  );
}
