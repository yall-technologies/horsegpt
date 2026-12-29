import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { AddHorseForm } from "@features/my-horses";
import { identityRules } from "@features/my-horses/server";
import { newHorseAudience } from "@/lib/data/horse-privacy";

export const metadata: Metadata = { title: "Add horse" };

export default async function NewAnimal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("name,kind,owner_id").eq("slug", slug).maybeSingle();
  if (!data || data.owner_id !== me?.userId || !["farm", "business"].includes(data.kind)) notFound();
  const [seenBy, { colors }] = await Promise.all([newHorseAudience(), identityRules()]);
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-4">
      <h1 className="long-text">Add a horse to {data.name}</h1>
      <AddHorseForm page={slug} back={`/profiles/${slug}`} seenBy={seenBy} colors={colors} />
    </div>
  );
}
