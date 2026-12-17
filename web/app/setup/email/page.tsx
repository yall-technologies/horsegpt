import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { SetupFrame } from "@/components/setup/setup-frame";
import { EmailBackupForm } from "./form";

export const metadata: Metadata = { title: "Add an email" };

// Right after joining with a cell number: ask once for a backup email. Skippable; leads on to /setup.
export default async function EmailBackupPage() {
  const me = await getMe();
  if (!me || process.env.PHONE_SIGNIN !== "1" || me.email) redirect("/setup");
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  const typed = String((data.user?.user_metadata as { contact_email?: string } | undefined)?.contact_email ?? "");
  return (
    <SetupFrame step={1}>
      <div className="grid gap-5">
        <div className="grid gap-2">
          <h1 className="text-[32px] leading-[1.1] md:text-[34px]">Add an email for backup</h1>
          <p className="text-[17px] text-muted">If you lose your phone or change numbers, an email lets you get back in. We also use it for receipts. You can skip this and add it later.</p>
        </div>
        <EmailBackupForm defaultEmail={typed} />
      </div>
    </SetupFrame>
  );
}
