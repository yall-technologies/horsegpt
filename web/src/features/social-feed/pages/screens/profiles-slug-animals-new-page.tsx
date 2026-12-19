import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { AnimalForm } from "../add-horse-form";

export const profilesSlugAnimalsNewMetadata: Metadata = { title: "Add horse" };

export async function ProfilesSlugAnimalsNewScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("name,kind,owner_id").eq("slug", slug).maybeSingle();
  if (!data || data.owner_id !== me?.userId || !["farm", "business"].includes(data.kind)) notFound();
  return (
    <div className="grid gap-4">
      <h1 className="long-text">Add a horse to {data.name}</h1>
      <AnimalForm slug={slug} />
    </div>
  );
}
