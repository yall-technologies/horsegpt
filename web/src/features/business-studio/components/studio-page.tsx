import { PageHeader, Card } from "@core/ui";
import { supabaseServer, getMe } from "@core/supabase/server";

export async function StudioPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const [{ data: asks }, { data: codes }, { data: posts }] = await Promise.all([
    sb.from("business_ai_questions").select("id, question, status").eq("user_id", me?.userId ?? ""),
    sb.from("studio_discount_codes").select("id, code, percent_off, status"),
    sb.from("studio_channel_posts").select("id, channel, body, status"),
  ]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Business Owner Studio" sub="What visitors asked AI versus what they bought, discount codes, promo kits, and the Corral, site and Facebook scheduler." />
      <Card>
        <h2>Visitor questions</h2>
        <ul>{((asks ?? []) as { id: string; question: string }[]).map((a) => <li key={a.id}>{a.question}</li>)}</ul>
      </Card>
      <Card>
        <h2>Discount codes</h2>
        <ul>{((codes ?? []) as { id: string; code: string; percent_off: number }[]).map((c) => <li key={c.id}>{c.code}</li>)}</ul>
      </Card>
      <Card>
        <h2>Scheduled posts</h2>
        <ul>{((posts ?? []) as { id: string; channel: string; body: string }[]).map((p) => <li key={p.id}>{p.channel}: {p.body}</li>)}</ul>
      </Card>
      <p>Four-tier creator promo and QR kit: starter, barn, ranch, circuit. Team roles stay on the barn roster.</p>
    </div>
  );
}
