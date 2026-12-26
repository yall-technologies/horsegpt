import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { saveNews } from "../actions/save-news";
import type { News } from "../data/news";
import { MAX } from "../domain/site";

export const NewsForm = ({ site, news }: { site: string; news?: News }) => (
  <DeskForm action={saveNews} submit={news ? "Save changes" : "Post it"} hidden={{ site, news: news?.id }} keep={Boolean(news)}>
    <TextField name="title" label="Headline" max={MAX.newsTitle} required value={news?.title} placeholder="Two stalls open in May" />
    <LongField name="body" label="The news" rows={5} max={MAX.newsBody} required value={news?.body} />
    <TickField name="shown" label="Show it on my website" on={news?.shown ?? true} />
  </DeskForm>
);
