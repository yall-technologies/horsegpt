import { Fold } from "@core/desk/bits";
import { dayOf } from "@core/desk/days";
import { DeskForm } from "@core/desk/desk-form";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { dropNews } from "../actions/drop-news";
import { saveNews } from "../actions/save-news";
import type { News } from "../data/news";
import { NewsForm } from "./news-form";

export const NewsCard = ({ site, news, tz }: { site: string; news: News; tz: string }) => (
  <Card className="grid gap-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{news.title}</h2><Badge tone={news.shown ? "ok" : "neutral"}>{news.shown ? "Showing" : "Hidden"}</Badge></div>
    <p className="text-[14.5px] text-muted">{dayOf(news.created_at, tz)}</p>
    <p className="line-clamp-4 whitespace-pre-wrap long-text">{news.body}</p>
    <DeskForm action={saveNews} submit={news.shown ? "Hide it" : "Show it"} variant="secondary" small keep hidden={{ site, news: news.id, title: news.title, body: news.body, shown: news.shown ? "0" : "1" }} />
    <Fold title="Change it"><NewsForm key={String(news.shown)} site={site} news={news} /></Fold>
    <Fold title="Delete it"><p className="pb-3 text-muted">It is gone for good.</p><DeskForm action={dropNews} submit="Delete this post" variant="danger" small hidden={{ site, news: news.id }} /></Fold>
  </Card>
);
