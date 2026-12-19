import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@core/ui";
import { socialSwitch } from "../../config/switches";
import { memberNames } from "../../people/member-names";
import { anniversaries, memories } from "../keep-data";

export const memoriesMetadata: Metadata = { title: "Memories" };

// C36: on this day, friend anniversaries; horse birthdays come from My Horses at join-up.
export async function MemoriesScreen() {
  if (!(await socialSwitch("social_memories"))) notFound();
  const [mem, ann] = await Promise.all([memories(), anniversaries()]);
  const names = await memberNames(ann.rows.map((a) => a.friend));
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Memories" sub="Only you see these." />
      <section className="grid gap-2"><h2>On this day</h2>
        {mem.rows.length === 0 ? <p className="text-muted">Your memories show up here.</p> : (
          <ul className="grid gap-2">{mem.rows.map((m) => (
            <li key={m.id} className="grid gap-1 rounded-[14px] border border-line p-3">
              <p className="text-[14.5px] text-muted">{m.years_ago === 1 ? "1 year ago" : `${m.years_ago} years ago`}</p>
              <p className="line-clamp-4 long-text">{m.body}</p>
              <p className="flex flex-wrap gap-3"><Link href={`/feed/${m.id}`} className="font-semibold">Open</Link><Link href={`/feed/new?quote=${m.id}`} className="font-semibold">Share it again</Link></p>
            </li>
          ))}</ul>
        )}
      </section>
      {ann.rows.length > 0 && (
        <section className="grid gap-2"><h2>Friends since</h2>
          <ul className="grid gap-1">{ann.rows.map((a) => <li key={a.friend}>{names.get(a.friend)?.name ?? "A friend"}: {a.years === 1 ? "1 year" : `${a.years} years`} of friendship today</li>)}</ul>
        </section>
      )}
      <section className="grid gap-2"><h2>Horse birthdays</h2><p className="text-muted">Foaling days from My Horses show here once My Horses is connected.</p></section>
    </div>
  );
}
