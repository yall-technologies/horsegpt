import { getMe, supabaseServer } from "@/lib/supabase/server";
import { SetupFrame } from "@/components/setup/setup-frame";
import { SetupForm } from "@/components/setup/setup-form";

export default async function SetupPage() {
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: acc } = await sb.from("accounts").select("first_name,last_name,city,residence_state,roles").eq("user_id", me.userId).maybeSingle();
  return (
    <SetupFrame step={2}>
      <div className="grid gap-1.5">
        <h1 className="text-[30px] md:text-[34px]">Tell us who you are</h1>
        <p className="text-[17px] text-muted">This helps HorseGPT answer like it knows your program.</p>
      </div>
      <SetupForm acc={{ first_name: acc?.first_name ?? me.firstName, last_name: acc?.last_name ?? me.lastName, city: acc?.city ?? null,
        state: acc?.residence_state ?? null, roles: (acc?.roles as string[] | null) ?? [] }} />
    </SetupFrame>
  );
}
