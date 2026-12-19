"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { registryRows } from "@/lib/registry-read";
import { claimMessageKey, isClaimRole, type ClaimKind } from "@/lib/registry-claims-core";
import { isMissing } from "@core/data/safe";

// "Claim this page" on horse and person pages built from public records. The page's name and the proof check both
// come from the results database (read here with the server key), never from the form. Proof = the member's verified
// phone / confirmed email matches a contact on file (yes/no only: contacts never leave the database), or (horses) the
// member already holds the person page the records list as owner or breeder. Anything else waits for a review.

const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const SLUG = /^[a-f0-9]{12}$/;
const back = (kind: ClaimKind, slug: string, msg: string) => `/${kind}/${slug}?claim=${msg}#claim`;

type Check = { name: string; phone_matched: boolean; email_matched: boolean; contacts_on_file: number; record_role: string | null };

export async function claimRegistryPage(f: FormData) {
  const kind = text(f, "kind", 10) as ClaimKind;
  const slug = text(f, "slug", 20);
  if ((kind !== "person" && kind !== "horse") || !SLUG.test(slug)) redirect("/horse");
  const role = kind === "person" ? "self" : text(f, "role", 20);
  if (!isClaimRole(kind, role)) redirect(back(kind, slug, "failed"));
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(`/${kind}/${slug}`)}`);
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  const phone = auth.user?.phone && auth.user.phone_confirmed_at ? auth.user.phone : null;
  if (!phone) redirect(back(kind, slug, "phone_needed"));
  const email = auth.user?.email && auth.user.email_confirmed_at ? auth.user.email : null;
  const svc = supabaseService();
  if (!svc) redirect(back(kind, slug, "not_ready"));

  // person pages this member already holds (proof for a horse the records say they own or bred)
  let mine: string[] = [];
  if (kind === "horse") {
    const { data } = await svc.from("registry_links").select("slug").eq("user_id", me.userId).eq("kind", "person").eq("status", "active");
    mine = (data ?? []).map((r: { slug: string }) => r.slug);
  }
  const chk = await registryRows<Check>("horsegpt_entity_claim_check", { p_kind: kind, p_slug: slug, p_phone: phone, p_email: email, p_person_slugs: mine });
  if (chk.state !== "ok") redirect(back(kind, slug, "not_ready"));
  const c = chk.rows[0];
  if (!c) redirect(back(kind, slug, "failed"));

  const { data, error } = await svc.rpc("service_registry_claim", {
    p_user: me.userId, p_kind: kind, p_slug: slug, p_name: c.name, p_role: role,
    p_phone_matched: Boolean(c.phone_matched), p_email_matched: Boolean(c.email_matched),
    p_contacts_on_file: Number(c.contacts_on_file) || 0, p_record_role: c.record_role, p_member_note: text(f, "note", 500) || null,
  });
  if (error) {
    const msg = isMissing(error) ? "not_ready" : claimMessageKey(error.message ?? "");
    if (msg === "failed") console.error("[claims] claim:", error.message);
    redirect(back(kind, slug, msg));
  }
  revalidatePath(`/${kind}/${slug}`);
  redirect(back(kind, slug, data === "approved" ? "approved" : "pending"));
}

async function pageFrom(f: FormData): Promise<{ kind: ClaimKind; slug: string }> {
  const kind = text(f, "kind", 10) as ClaimKind;
  const slug = text(f, "slug", 20);
  if ((kind !== "person" && kind !== "horse") || !SLUG.test(slug)) redirect("/horse");
  return { kind, slug };
}

export async function decideRegistryClaim(f: FormData) {
  const p = await pageFrom(f);
  const id = text(f, "claim", 40);
  const decision = text(f, "decision", 10);
  const ret = text(f, "return", 40);
  if (!/^[0-9a-f-]{36}$/.test(id) || (decision !== "approve" && decision !== "reject")) redirect(back(p.kind, p.slug, "failed"));
  const sb = await supabaseServer();
  const { error } = await sb.rpc("registry_decide_claim", { p_claim: id, p_decision: decision, p_note: text(f, "note", 500) || null });
  const msg = error ? claimMessageKey(error.message ?? "") : decision === "approve" ? "decided_yes" : "decided_no";
  if (error && msg === "failed") console.error("[claims] decide:", error.message);
  revalidatePath(`/${p.kind}/${p.slug}`);
  revalidatePath("/admin/claims");
  if (ret === "admin") redirect(`/admin/claims?msg=${msg}`);
  redirect(back(p.kind, p.slug, msg));
}

export async function withdrawRegistryClaim(f: FormData) {
  const p = await pageFrom(f);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("registry_withdraw_claim", { p_claim: text(f, "claim", 40) });
  revalidatePath(`/${p.kind}/${p.slug}`);
  redirect(back(p.kind, p.slug, error ? "failed" : "withdrawn"));
}

export async function leaveRegistryPage(f: FormData) {
  const p = await pageFrom(f);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("registry_leave", { p_link: text(f, "link", 40) });
  revalidatePath(`/${p.kind}/${p.slug}`);
  redirect(back(p.kind, p.slug, error ? "failed" : "left"));
}
