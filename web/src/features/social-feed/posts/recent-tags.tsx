"use client";
import { Icon } from "@core/ui";

export type RecentTag = { kind: "animal" | "profile" | "event"; id: string; name: string };
const ICON = { animal: "horse", profile: "farm", event: "calendar" } as const;

// Recent tags first (walkthrough 221): one tap adds a horse, page or event used lately.
export function RecentTags({ tags, picked, onPick }: { tags: RecentTag[]; picked: Set<string>; onPick: (t: RecentTag) => void }) {
  const left = tags.filter((t) => !picked.has(`${t.kind}-${t.id}`));
  if (!left.length) return null;
  return (
    <div className="grid gap-2">
      <p className="text-[14.5px] font-semibold text-muted">Recent</p>
      <ul className="flex flex-wrap gap-2" aria-label="Recent tags">
        {left.map((t) => (
          <li key={`${t.kind}-${t.id}`}>
            <button type="button" onClick={() => onPick(t)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-3 font-semibold">
              <Icon name={ICON[t.kind]} size={18} />{t.name}<span className="sr-only"> (add tag)</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
