import Link from "next/link";
import type { Tag } from "@/lib/social-card";
import { Icon, type IconName } from "@core/ui/icons";

const KIND: Record<Tag["kind"], { word: string; icon: IconName; href: (t: Tag) => string }> = {
  animal: { word: "Horse", icon: "horse", href: (t) => `/horses/a-${t.id}` },
  profile: { word: "Page", icon: "farm", href: (t) => (t.slug ? `/profiles/${t.slug}` : "") },
  member: { word: "Member", icon: "user", href: (t) => (t.handle ? `/members/${t.handle}` : "") },
  event: { word: "Event", icon: "flag", href: (t) => (t.slug ? `/events/${t.slug}` : "") },
};

export function PostTags({ tags }: { tags: Tag[] }) {
  const shown = tags.filter((t) => KIND[t.kind].href(t));
  if (!shown.length) return null;
  return (
    <ul aria-label="Tagged" className="flex flex-wrap gap-2">
      {shown.map((t) => (
        <li key={`${t.kind}-${t.id}`}>
          <Link href={KIND[t.kind].href(t)} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-[15px] font-semibold text-ink no-underline hover:bg-soft">
            <Icon name={KIND[t.kind].icon} size={18} className="text-muted" /><span className="sr-only">{KIND[t.kind].word}: </span><span className="max-w-[16rem] truncate">{t.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
