import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { mySportResults, reviewedSportResults, sportResultCounts } from "../data/sport-results";
import { isUploadSport, uploadSports } from "../domain/sport-results-core";
import { resultsRules } from "../data/rules";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { ActionForm } from "@/components/community/action-form";
import { Select, TextInput } from "@/components/community/bits";
import { SportResultSummary } from "../components/sport-result-summary";
import { TrustChip } from "@features/uploads-documents";
import { addSportResultAction } from "../actions/add-sport-result-action";
import { appealSportResultAction } from "../actions/appeal-sport-result-action";
import { disputeSportResultAction } from "../actions/dispute-sport-result-action";

export const sportResultsMetadata: Metadata = { title: "Add results for other sports" };

// Sports with no published results we can hold (the database list upload_sports, edited in the Results studio).
// Members who were there add them with a source; nothing counts until a reviewer checks it.
export async function SportResultsPage({ searchParams }: { searchParams: Promise<{ sport?: string }> }) {
  const sp = await searchParams;
  const sports = uploadSports((await resultsRules()).list("upload_sports"));
  const sport = sports.find((s) => isUploadSport(sp.sport, sports) && s.id === sp.sport) ?? sports[0];
  if (!sport) return <div className="mx-auto grid max-w-[900px] gap-4"><ErrorState title="No sports to add yet" body="An admin turns sports on in the Results studio." /></div>;
  const me = await getMe();
  const [mine, reviewed, counts] = await Promise.all([
    me ? mySportResults(me.userId) : Promise.resolve({ state: "ok" as const, data: [] }),
    reviewedSportResults(sport.id),
    sportResultCounts(),
  ]);
  const c = counts.data.find((x) => x.discipline_id === sport.id);
  const myHere = mine.data.filter((r) => r.discipline_id === sport.id);
  const off = reviewed.state === "missing" || mine.state === "missing";
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <PageHeader title="Add results for other sports"
        sub={<>We hold no published results for these sports yet. If you were there or have the program, add them here. <Link href="/add-results">Other sports go here</Link>.</>} />
      <Tabs label="Sport" current={sport.id} items={sports.map((s) => ({ key: s.id, label: s.label, href: `/add-results/sports?sport=${s.id}` }))} />
      {off && <ErrorState title="Adding results for these sports isn't switched on yet" body="Nothing was lost. Try again later." />}
      <p className="text-[15px] text-muted">
        {sport.label}: {c?.reviewed ?? 0} reviewed result{c?.reviewed === 1 ? "" : "s"}, {c?.waiting ?? 0} waiting for review.
      </p>
      <div className="grid gap-6 md:grid-cols-[1fr_280px] md:items-start">
        <Card className="min-w-0">
          <h2 className="mb-3 text-[20px]">Add a {sport.label.toLowerCase()} result</h2>
          <ActionForm action={addSportResultAction} submit="Add result" hidden={{ sport: sport.id }}>
            <div className="grid gap-3 md:grid-cols-2">
              <TextInput name="event" label="Event or show" required maxLength={200} placeholder="2025 National Championships" />
              <TextInput name="date" label="Date" type="date" required />
              <TextInput name="location" label="Where (optional)" maxLength={160} placeholder="City, State" />
              <TextInput name="class" label="Class or race (optional)" maxLength={160} />
              <TextInput name="horse" label="Horse" required maxLength={120} autoComplete="off" />
              <TextInput name="rider" label="Rider (optional)" maxLength={120} autoComplete="off" />
              <TextInput name="extra" label={`${sport.extra} (optional)`} maxLength={120} autoComplete="off" />
              <TextInput name="place" label="Placing (optional)" inputMode="numeric" maxLength={6} placeholder="1" />
              <TextInput name="score" label={`${sport.score} (optional)`} maxLength={40} />
              <TextInput name="money" label="Money won (optional)" inputMode="decimal" maxLength={14} placeholder="450" />
            </div>
            <fieldset className="grid gap-3 rounded-[12px] border border-line p-3">
              <legend className="px-1 font-semibold">Where this result comes from (required)</legend>
              <TextInput name="source_url" label="Link to the results" type="url" maxLength={600} placeholder="https://"
                hint="A results page, PDF or post. With a link it comes in as Community with proof." />
              <TextInput name="source_note" label="Or name the source" maxLength={500} placeholder="Printed program, page 4"
                hint="Program, newspaper, posted sheet. Without a link it comes in as Unproven." />
            </fieldset>
            <p className="text-[15px] text-muted">It shows as Waiting for review and doesn&apos;t count in totals, leaderboards or horse pages until a reviewer checks it.</p>
          </ActionForm>
        </Card>
        <Card tone="cream" className="grid gap-2 text-[15px]">
          <h2 className="text-[17px]">How review works</h2>
          <p>A HorseGPT reviewer checks the source you gave. You can&apos;t review your own results.</p>
          <p>Approved results show as Reviewed. Anyone can dispute one with proof, and it goes back to review.</p>
          <p>If yours is not approved, you get the reason and can appeal once within 10 days.</p>
          <p>Nothing is ever deleted. Every step is kept in the history.</p>
        </Card>
      </div>

      <section className="grid gap-3">
        <h2 className="text-[20px]">Your {sport.label.toLowerCase()} results</h2>
        {!me ? <p>Sign in to see what you added.</p> : !myHere.length ? <p className="text-muted">You haven&apos;t added any yet.</p> : (
          <ul className="grid gap-3">
            {myHere.map((r) => (
              <li key={r.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                <SportResultSummary r={r} sports={sports} trust={<TrustChip level={r.trust_level} />} />
                {r.status === "rejected" && !r.appealed_at && (
                  <ActionForm action={appealSportResultAction} submit="Appeal" variant="secondary" hidden={{ id: r.id }}>
                    <TextInput name="reason" label="Why it should stand" maxLength={1000} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-[20px]">Reviewed {sport.label.toLowerCase()} results</h2>
        {reviewed.state === "error" ? <ErrorState title="These results can't be read right now" body="Try again in a minute." />
          : !reviewed.data.length ? <EmptyState icon="doc" title="None reviewed yet" body="Member results show here once a reviewer approves them." />
          : (
            <ul className="grid gap-3">
              {reviewed.data.map((r) => (
                <li key={r.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                  <SportResultSummary r={r} sports={sports} trust={<TrustChip level={r.trust_level} />} />
                  {me && r.status === "approved" && r.submitted_by !== me.userId && (
                    <details>
                      <summary className="cursor-pointer font-semibold">Something wrong? Dispute it</summary>
                      <ActionForm action={disputeSportResultAction} submit="Send dispute" variant="secondary" hidden={{ id: r.id }} className="mt-2">
                        <TextInput name="reason" label="What's wrong" maxLength={1000} />
                        <TextInput name="evidence" label="Link to proof (optional)" type="url" maxLength={600} placeholder="https://" />
                      </ActionForm>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
