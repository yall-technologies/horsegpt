import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { myWords } from "../comment-data";
import { WordForm } from "../comment-bits";

export const commentWordsMetadata: Metadata = { title: "Hidden words" };

// W31: the member's own hidden words. A comment on their posts that has one shows only to its writer and them.
export async function CommentWordsScreen() {
  const words = await myWords();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <Link href="/settings/social" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Social settings</Link>
      <h1>Hidden words</h1>
      <p className="text-muted">Comments on your posts with these words show only to the person who wrote them and to you.</p>
      <WordForm />
      {words.length === 0 ? <p className="text-muted">No hidden words yet.</p> : (
        <ul className="grid gap-2">{words.map((w) => <li key={w}><WordForm word={w} /></li>)}</ul>
      )}
    </div>
  );
}
