import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/profile-form";
import { updateProfile } from "../../actions";
import type { Profile } from "@/lib/profiles";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("*").eq("slug", slug).maybeSingle();
  if (!data || data.owner_id !== me?.userId) notFound();
  return (
    <div className="grid gap-4">
      <h1>Edit {(data as Profile).name}</h1>
      <ProfileForm action={updateProfile} profile={data as Profile} submitLabel="Save changes" />
    </div>
  );
}
