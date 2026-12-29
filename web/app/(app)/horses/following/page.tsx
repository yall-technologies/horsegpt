import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { FollowedList, NewsList, cardRules, followedHorses, loadNews } from "@features/my-horses/server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { BackLink } from "@/components/entities/bits";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Horses you follow" };

export default async function FollowedHorses() {
  const me = (await getMe())!;
  const [horses, rules, tz] = await Promise.all([followedHorses(me.userId), cardRules(), getTz()]);
  const news = await loadNews(horses.rows, todayIn(tz), rules.newsDays);
  return (
    <div className="mx-auto grid max-w-[960px] gap-5">
      <BackLink href="/horses">Horses</BackLink>
      <PageHeader title="Horses you follow" />
      {horses.state === "error" ? <p role="alert" className="error-box">Your followed horses didn&rsquo;t load. Reload the page to try again.</p> : (
        <>
          {horses.rows.length > 0 && <section aria-labelledby="news" className="grid gap-3"><h2 id="news">What&rsquo;s new</h2>
            {news.failed && <p role="alert" className="error-box">Some news didn&rsquo;t load. Reload the page to try again.</p>}
            <NewsList rows={news.rows} days={rules.newsDays} /></section>}
          <section aria-label="Horses" className="grid gap-3"><FollowedList horses={horses.rows} /></section>
        </>
      )}
    </div>
  );
}
