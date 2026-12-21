import { PageHeader, Card, EmptyState, EntityShell } from "@core/ui";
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
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <PageHeader title="Business Owner Studio" sub="What visitors asked AI versus what they bought, discount codes, promo kits, and the Corral, site and Facebook scheduler." />
      {me ? <EntityShell entityType="organization" entityUuid={me.userId} title={me.firstName} role="Producer" claimed /> : null}
      <Card>
        <h2>Visitor questions</h2>
        {questions.length === 0 ? <EmptyState title="No visitor questions" body="Questions from ranch sites show here." /> : <ul>{questions.map((a) => <li key={a.id}>{a.question}</li>)}</ul>}
      </Card>
      <Card>
        <h2>Follows and buys</h2>
        {follows.length === 0 ? <EmptyState title="No follows yet" body="Follows that roll up to this CRM show here." /> : <ul>{follows.map((f) => <li key={f.id}>{f.follow_state}</li>)}</ul>}
      </Card>
      <Card>
        <h2>Discount codes</h2>
        {discounts.length === 0 ? <EmptyState title="No discount codes" body="Codes you create show here." /> : <ul>{discounts.map((c) => <li key={c.id}>{c.code}</li>)}</ul>}
      </Card>
      <Card>
        <h2>Promo kits</h2>
        {promo.length === 0 ? <EmptyState title="No promo kits" body="Starter, barn, ranch and circuit kits show here." /> : <ul>{promo.map((k) => <li key={k.id}>{k.tier}</li>)}</ul>}
      </Card>
      <Card>
        <h2>Scheduled posts</h2>
        {scheduled.length === 0 ? <EmptyState title="No scheduled posts" body="Corral, site and Facebook posts show here." /> : <ul>{scheduled.map((p) => <li key={p.id}>{p.channel}: {p.body}</li>)}</ul>}
      </Card>
    </div>
  );
}
