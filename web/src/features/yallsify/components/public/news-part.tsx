import { getTz } from "@core/config/tz";
import { dayOf } from "@core/desk/days";
import type { PublicNews } from "../../domain/public-site";
import { Section } from "./section";

export async function NewsPart({ news }: { news: PublicNews[] | null }) {
  if (!news?.length) return null;
  const tz = await getTz();
  return (
    <Section id="news" title="News">
      <ul className="grid gap-5">
        {news.map((n) => (
          <li key={n.id} className="grid gap-1"><h3 className="long-text">{n.title}</h3><p className="text-[14.5px] text-muted">{dayOf(n.created_at, tz)}</p><p className="whitespace-pre-wrap long-text">{n.body}</p></li>
        ))}
      </ul>
    </Section>
  );
}
