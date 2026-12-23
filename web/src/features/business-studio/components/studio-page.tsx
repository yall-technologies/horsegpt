import { PageHeader } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";

export async function StudioPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [{ data: asks }, { data: codes }, { data: posts }, { data: kits }, { data: buys }] = await Promise.all([
    sb.from("business_ai_questions").select("id, question, status").eq("business_id", me?.userId ?? ""),
    sb.from("studio_discount_codes").select("id, code, percent_off, status").eq("business_id", me?.userId ?? ""),
    sb.from("studio_channel_posts").select("id, channel, body, status").eq("business_id", me?.userId ?? ""),
    sb.from("studio_promo_kits").select("id, tier").eq("business_id", me?.userId ?? ""),
    sb.from("crm_follows").select("id, follow_state").eq("owner_crm_id", me?.userId ?? ""),
  ]);
  const questions = (asks ?? []) as { id: string; question: string }[];
  const discounts = (codes ?? []) as { id: string; code: string; percent_off: number }[];
  const scheduled = (posts ?? []) as { id: string; channel: string; body: string }[];
  const promo = (kits ?? []) as { id: string; tier: string }[];
  const follows = (buys ?? []) as { id: string; follow_state: string }[];
  const groups = [
    { title: "What visitors asked", none: "Questions from your ranch site show here.", rows: questions.map((q) => ({ id: q.id, text: q.question })) },
    { title: "Followers", none: "People who follow your page show here.", rows: follows.map((f) => ({ id: f.id, text: f.follow_state })) },
    { title: "Discount codes", none: "Your codes show here.", rows: discounts.map((c) => ({ id: c.id, text: `${c.code}, ${c.percent_off}% off` })) },
    { title: "Promo kits", none: "Your kits show here.", rows: promo.map((k) => ({ id: k.id, text: k.tier })) },
    { title: "Scheduled posts", none: "Posts waiting to go out show here.", rows: scheduled.map((p) => ({ id: p.id, text: `${p.channel}: ${p.body}` })) },
  ];
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-6">
      <PageHeader title="Owner Studio" />
      {groups.map((g) => (
        <section key={g.title} className="grid gap-2">
          <h2 className="text-[18px]">{g.title}</h2>
          {g.rows.length === 0 ? <p className="text-[15px] text-muted">{g.none}</p> : (
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
              {g.rows.map((r) => <li key={r.id} className="px-4 py-3 long-text first-letter:uppercase">{r.text}</li>)}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
