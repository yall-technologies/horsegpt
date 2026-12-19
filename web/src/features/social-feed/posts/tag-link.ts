import type { IconName } from "@core/ui/icons";
import type { Tag } from "../feed/social-data";

// Where a tag on a post goes, its icon and its kind word. An empty href means "can't open" (no slug or handle).
const KIND: Record<Tag["kind"], { icon: IconName; word: string }> = {
  animal: { icon: "horse", word: "Horse" },
  profile: { icon: "farm", word: "Page" },
  member: { icon: "user", word: "Member" },
  event: { icon: "calendar", word: "Event" },
};

export function tagLink(t: Tag): { key: string; href: string; label: string; icon: IconName; kind: string } {
  const href = t.kind === "animal" ? `/horses/a-${t.id}`
    : t.kind === "profile" ? (t.slug ? `/profiles/${t.slug}` : "")
    : t.kind === "event" ? (t.slug ? `/events/${t.slug}` : "")
    : (t.handle ? `/members/${t.handle}` : "");
  return { key: `${t.kind}-${t.id}`, href, label: t.name, icon: KIND[t.kind].icon, kind: KIND[t.kind].word };
}
