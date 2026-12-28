import type { Metadata } from "next";
import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { PageHeader } from "@core/ui";
import { WeekList, loadWeek, weekRules } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { todayIn } from "@/lib/care-dates";

export const metadata: Metadata = { title: "Your horses this week" };

const LINK = "inline-flex min-h-12 items-center underline";

export default async function HorsesWeek() {
  const me = (await getMe())!;
  const { on, days } = await weekRules();
  const week = on ? await loadWeek(me.userId, todayIn(await getTz()), days) : null;
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-5">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Your horses this week" />
      {!week ? <p className="notice">This weekly summary is switched off.</p> : (
        <>
          <p className="text-muted">The last {days} days and the next {days} days.</p>
          {week.listFailed && <p role="alert" className="error-box">Your horses didn&rsquo;t load. Reload the page to try again.</p>}
          {week.failed && <p role="alert" className="error-box">Some of this week didn&rsquo;t load. Reload the page to try again.</p>}
          {week.count === 0 && !week.listFailed && (week.viewOnly
            ? <p className="notice">Only owners and people with Can edit get a weekly summary of a horse.</p>
            : <p>No horses of yours yet. <Link href="/horses/new" className={LINK}>Add a horse</Link></p>)}
          <WeekList horses={week.horses} />
          {week.count > 0 && week.horses.length === 0 && !week.failed && <p>A quiet week. Nothing new and nothing coming up.</p>}
          {week.horses.length > 0 && week.quiet > 0 && <p className="text-muted">{week.quiet} {week.quiet === 1 ? "other horse" : "other horses"} had nothing new.</p>}
          {week.first && week.horses.length === 0 && (
            <p className="flex flex-wrap gap-x-5">
              <Link href={`/horses/a-${week.first}?tab=story`} className={LINK}>Add a milestone</Link>
              <Link href={`/care/${week.first}`} className={LINK}>Add a care record</Link>
            </p>
          )}
        </>
      )}
      <p><Link href="/horses/following" className={LINK}>Horses you follow</Link></p>
    </div>
  );
}
