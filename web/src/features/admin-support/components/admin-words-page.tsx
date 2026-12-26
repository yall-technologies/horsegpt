import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { wordList, wordListSwitch } from "../server/fair-decisions";
import { NotOnYet, Section } from "./bits";
import { WordAdd } from "./word-add";
import { WordRow } from "./word-row";

export const adminWordsMetadata: Metadata = { title: "Word list" };

export async function AdminWords() {
  await requireAdmin();
  const [list, flag] = await Promise.all([wordList(), wordListSwitch()]);
  const on = flag.rows[0]?.enabled;
  return (
    <>
      <PageHeader title="Word list" sub="Words that stop a post or flag it for staff. Checked in posts, comments and group posts." />
      <div className="notice mb-6">
        <p className="font-semibold">
          {on === true ? "The word list is on. Posts are being checked."
            : on === false ? "The word list is off. Nothing is checked until it is turned on."
            : "We couldn't check whether the word list is on."}
        </p>
        <Link href="/admin/settings?q=word+list" className="inline-flex min-h-11 items-center font-semibold">Open the switch</Link>
      </div>
      {list.state === "error" ? <ErrorState title="The word list didn't load" body="Reload the page to try again." />
        : list.state === "missing" ? <NotOnYet what="The word list" />
        : (
          <>
            <Section id="add" title="Add words">
              {/* A new key after each change clears the form for the next word. */}
              <WordAdd key={list.rows.map((w) => w.id + w.does).join()} />
            </Section>
            <Section id="listed" title="On the list">
              {list.rows.length === 0 ? <EmptyState icon="shield" title="No words yet" body="Add a word above to stop or flag posts that use it." />
                : <ul className="grid gap-2">{list.rows.map((w) => <li key={w.id}><WordRow word={w} /></li>)}</ul>}
            </Section>
          </>
        )}
    </>
  );
}
