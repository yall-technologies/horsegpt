import { readProblem } from "@core/data/said-error";
import { Card, ErrorState } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { secondCheck } from "../domain/second-check";
import { LIST } from "../config/limits";

export async function ConflictBoard() {
  const me = await getMe();
  if (!me) {
    return (
      <Card>
        <p>Second Checker</p>
        <p>No paper conflicts on file.</p>
      </Card>
    );
  }
  const sb = await supabaseServer();
  const [fieldsRes, checksRes] = await Promise.all([
    sb.from("papertrail_upload_fields").select("field_key, quote, animal_id").eq("owner_id", me.userId).limit(LIST.rows),
    sb.from("papertrail_second_checks").select("question, left_quote, right_quote, status").eq("owner_id", me.userId).limit(LIST.rows),
  ]);
  const readError = fieldsRes.error || checksRes.error;
  if (readError) {
    return <ErrorState title="Could not load Second Checker" body={readProblem(readError) ?? ""} />;
  }
  const rows = (fieldsRes.data ?? []) as { field_key: string; quote: string | null; animal_id: string | null }[];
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
  const stored = (checksRes.data ?? []) as { question: string; left_quote: string; right_quote: string; status: string }[];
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
