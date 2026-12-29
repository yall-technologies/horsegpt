import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { getLang } from "@core/i18n/server";
import { PICK_WORDS } from "../domain/pick-words";
import { racingWords } from "../data/words";
import { RaceFrame } from "./race-frame";

export async function WordsPage() {
  const [r, lang] = await Promise.all([racingWords(), getLang()]);
  return (
    <RaceFrame tab="races" title="Racing words" sub="Plain meanings for the words you hear at the races.">
      <section aria-labelledby="form-words" className="grid gap-2">
        <h2 id="form-words" className="text-[19px]">Words on the pick form</h2>
        <dl className="grid gap-2 md:grid-cols-2">
          {PICK_WORDS.map((w) => (
            <div key={w.term} className="rounded-[16px] border border-line bg-card p-4">
              <dt className="font-bold" data-no-translate>{lang === "es" ? w.es : w.term}</dt>
              <dd className="text-muted">{w.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <h2 className="text-[19px]">More racing words</h2>
      {r.state === "error" ? <ErrorState title="The words didn&rsquo;t load." body="Reload the page to try again." />
        : !r.rows.length ? <EmptyState icon="book" title="No racing words yet" body="Look them up with all the other horse words." action={{ label: "See all horse words", href: "/learn/glossary" }} />
          : (
            <dl className="grid gap-2">
              {r.rows.map((w) => (
                <div key={w.id} className="rounded-[16px] border border-line bg-card p-4">
                  <dt className="font-bold long-text">{w.term}</dt>
                  <dd className="text-muted">{w.meaning}</dd>
                </div>
              ))}
            </dl>
          )}
      <Link href="/learn/glossary?topic=racing" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Search all horse words</Link>
    </RaceFrame>
  );
}
