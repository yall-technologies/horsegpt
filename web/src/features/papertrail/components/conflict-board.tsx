import { Card } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { secondCheck } from "../domain/second-check";
import { LIST } from "../config/limits";

export async function ConflictBoard() {
  const sb = await supabaseServer();
  const [{ data: fields }, { data: checks }] = await Promise.all([
    sb.from("papertrail_upload_fields").select("field_key, quote, animal_id").limit(LIST.rows),
    sb.from("papertrail_second_checks").select("question, left_quote, right_quote, status").limit(LIST.rows),
  ]);
  const rows = (fields ?? []) as { field_key: string; quote: string | null; animal_id: string | null }[];
  const byAnimal = new Map<string, Record<string, string>[]>();
  for (const row of rows) {
    const key = row.animal_id ?? "unfiled";
    const list = byAnimal.get(key) ?? [];
    const last = list[list.length - 1] ?? {};
    if (last[row.field_key]) list.push({ [row.field_key]: row.quote ?? "" });
    else list[list.length ? list.length - 1 : 0] = { ...last, [row.field_key]: row.quote ?? "" };
    if (!list.length) list.push({ [row.field_key]: row.quote ?? "" });
    byAnimal.set(key, list);
  }
  const found = [...byAnimal.values()].flatMap((papers) => {
    if (papers.length < 2) return [];
    return secondCheck(papers[0] ?? {}, papers[1] ?? {});
  });
  const stored = (checks ?? []) as { question: string; left_quote: string; right_quote: string; status: string }[];
  return (
    <Card>
      <p>Second Checker</p>
      {found.length === 0 && stored.length === 0 ? <p>No paper conflicts on file.</p> : null}
      <ul>
        {found.map((item) => <li key={item.question}>{item.question}</li>)}
        {stored.map((item) => <li key={item.question}>{item.question} ({item.status})</li>)}
      </ul>
    </Card>
  );
}
