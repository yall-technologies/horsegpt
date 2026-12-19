import type { Metadata } from "next";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { myHorsesAdminAction } from "../../actions/admin-action";
import { MyHorsesAdminShell } from "./admin-shell";
import { WordRow } from "./word-row";

export const wordsAdminMetadata: Metadata = { title: "Words (admin)" };
const LISTS = ["species", "sex", "breed", "color", "tie_role", "job", "record_kind"] as const;
const LANG = /^[a-z]{2}(-[A-Z]{2})?$/;
type Label = { key: string; language: string; label: string; aliases: string[] };
type Q = { list?: string; lang?: string; missing?: string; saved?: string; error?: string };

// /admin/my-horses/words: every list word in English beside a second language; "Only missing" shows what still needs
// a translation. New languages start here (D9: English and Spanish on day one, more from Admin).
export async function WordsAdminPage({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const list = LISTS.find((l) => l === q.list) ?? "breed";
  const lang = q.lang && LANG.test(q.lang) && q.lang !== "en" ? q.lang : "es";
  const missing = q.missing === "1";
  const sb = await supabaseServer();
  const { my_horses_admin_rows: rows } = await liveNumbers(["my_horses_admin_rows"] as const);
  const [keys, labels] = await Promise.all([
    sb.from("word_list").select("key,sort,active").eq("list", list).order("sort").order("key").limit(rows),
    sb.from("word_labels").select("key,language,label,aliases").eq("list", list).in("language", ["en", lang]),
  ]);
  const by = new Map(((labels.data ?? []) as Label[]).map((l) => [`${l.key}:${l.language}`, l]));
  const all = ((keys.data ?? []) as { key: string; active: boolean }[]);
  const shown = missing ? all.filter((k) => !by.has(`${k.key}:${lang}`)) : all;
  const back = `/admin/my-horses/words?list=${list}&lang=${lang}${missing ? "&missing=1" : ""}`;
  return (
    <MyHorsesAdminShell here="/admin/my-horses/words" title="Words" sub="The words members pick from and say out loud, in each language." note={q}>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1"><label htmlFor="w-list" className="font-semibold">List</label>
          <select id="w-list" name="list" defaultValue={list} className="input min-h-12">{LISTS.map((l) => <option key={l} value={l}>{l.replace("_", " ")}</option>)}</select></div>
        <div className="grid gap-1"><label htmlFor="w-lang" className="font-semibold">Second language (code)</label>
          <input id="w-lang" name="lang" defaultValue={lang} pattern="[a-z]{2}(-[A-Z]{2})?" className="input min-h-12 w-28" /></div>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="missing" value="1" defaultChecked={missing} className="h-5 w-5" />Only missing</label>
        <button type="submit" className="btn btn-secondary min-h-12">Show</button>
      </form>
      <p className="text-muted" role="status">{shown.length} of {all.length} words{missing ? ` still need ${lang}` : ""}.</p>
      <ul className="grid gap-3">
        {shown.map((k) => <li key={k.key}><WordRow list={list} wordKey={k.key} lang={lang} back={back} en={by.get(`${k.key}:en`)} other={by.get(`${k.key}:${lang}`)} /></li>)}
      </ul>
      <section aria-labelledby="w-add-h" className="grid gap-2">
        <h2 id="w-add-h">Add a word to {list.replace("_", " ")}</h2>
        <form action={myHorsesAdminAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="back" value={back} /><input type="hidden" name="tool" value="word" />
          <input type="hidden" name="list" value={list} /><input type="hidden" name="language" value="en" />
          <div className="grid gap-1"><label htmlFor="w-new-key" className="font-semibold">Key (a-z, 0-9, _)</label><input id="w-new-key" name="key" required pattern="[a-z0-9_]{1,40}" className="input min-h-12" /></div>
          <div className="grid gap-1"><label htmlFor="w-new-label" className="font-semibold">English word</label><input id="w-new-label" name="label" required maxLength={80} className="input min-h-12" /></div>
          <div className="grid gap-1"><label htmlFor="w-new-aliases" className="font-semibold">Other ways to say it (commas)</label><input id="w-new-aliases" name="aliases" className="input min-h-12" /></div>
          <button type="submit" className="btn btn-primary min-h-12">Add word</button>
        </form>
      </section>
    </MyHorsesAdminShell>
  );
}
