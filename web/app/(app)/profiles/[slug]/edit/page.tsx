import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@core/ui/empty-state";
import { getMe, supabaseServer } from "@core/supabase/server";
import { ProfileForm } from "@features/accounts-signin";
import { updateProfile } from "../../actions";
import type { Profile } from "@/lib/profiles";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("*").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  const mayEdit = data.owner_id === me?.userId || (await sb.rpc("can_act_for", { p_owner: data.owner_id })).data === true;
  if (!mayEdit) return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <Link href={`/profiles/${slug}`} className="inline-flex min-h-12 items-center font-semibold">Back to {(data as Profile).name}</Link>
      <EmptyState icon="lock" title="Only page managers can edit this page" body={`You can follow ${(data as Profile).name} or suggest a fix. If this is your page, claim it to manage it.`} action={{ label: "Claim this page", href: `/profiles/${slug}/claim` }} />
    </div>
  );
  return (
    <div className="grid gap-4">
      <h1>Edit {(data as Profile).name}</h1>
      <ProfileForm action={updateProfile} profile={data as Profile} submitLabel="Save changes" />
    </div>
  );
}
