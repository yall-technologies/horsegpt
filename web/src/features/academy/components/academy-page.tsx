import { EmptyState, PageHeader, ReportBlock } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";

export async function AcademyPage() {
  const sb = await supabaseServer();
  const { data } = await sb.from("academy_explainers").select("id, title, video_url, age_gate");
  const rows = (data ?? []) as { id: string; title: string; video_url: string; age_gate: string }[];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="SaddleAcademy" sub="Short explainer videos for barn skills." />
      {rows.length === 0 ? <EmptyState title="No explainers yet" body="Short videos show here when a trainer posts one." /> : (
        <ul className="grid gap-2">
          {rows.map((v) => (
            <li key={v.id} className="rounded-[16px] border border-line bg-card p-4">
              <p className="font-semibold">{v.title}</p>
              <a href={v.video_url} className="tap-link">Watch</a>
              <ReportBlock targetHref={`/learn/academy#${v.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
