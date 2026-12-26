import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { myLists } from "../data/my-lists";
import { resultNumbers } from "../data/numbers";
import { FormStrip } from "./form-strip";

/** On My results: the published runs of the pages I claimed, or how to claim one. */
export async function MyPublished() {
  const [mine, n] = await Promise.all([myLists(), resultNumbers(["results_form_runs"])]);
  if (mine.state === "error") return <ErrorState title="Your published runs didn't load" body="Try again in a minute." />;
  if (mine.state === "none") {
    return <p className="rounded-[16px] border border-line bg-side p-4 text-[16px]"><span>Do published results carry your name?</span> <Link href="/horse?kind=person" className="inline-flex min-h-12 items-center font-semibold underline">Find your page and claim it</Link></p>;
  }
  if (!mine.lines.length || !n) return null;
  return (
    <section aria-label="Published under my name" className="grid gap-3" data-testid="my-published">
      <FormStrip lines={mine.lines} most={n.results_form_runs} />
      <p><ButtonLink href="/results/season" icon="ribbon" size="sm">My season and goals</ButtonLink></p>
    </section>
  );
}
