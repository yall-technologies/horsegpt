import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { supabaseServer } from "@/lib/supabase/server";
import { JoinForm } from "./form";
import { PhoneJoinForm } from "./phone-form";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Join" };

const MESSAGES: Record<string, string> = {
  used: "This invite link has already been used. Each link works once. Ask the person who invited you for a new one.",
  expired: "This invite link has expired. Ask the person who invited you for a new one.",
  revoked: "This invite link was turned off. Ask the person who invited you for a new one.",
  unknown: "We can't find this invite link. Check that you copied the whole link.",
};

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const sb = await supabaseServer();
  const { data: status, error } = await sb.rpc("invite_open", { p_code: code.slice(0, 40) });
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      {error ? (
        <p role="alert" className="error-box">We couldn’t check this invite right now. Wait a minute and reload the page.</p>
      ) : status === "ok" ? (
        <>
          <div className="grid gap-2">
            <h1>You’re invited to HorseGPT</h1>
            <p className="text-muted">Make your account to start asking about horses, looking up pedigrees and finding farms and riders.</p>
          </div>
          {process.env.PHONE_SIGNUP === "on" ? (
            <>
              <PhoneJoinForm code={code} />
              <details className="text-sm"><summary>Join with email instead</summary><div className="pt-4"><JoinForm code={code} /></div></details>
            </>
          ) : (
            <JoinForm code={code} />
          )}
          <p className="text-sm text-muted">Read how we handle your data on the <Link href="/privacy">privacy page</Link>.</p>
        </>
      ) : (
        <>
          <h1>This invite can’t be used</h1>
          <p role="alert" className="error-box">{MESSAGES[String(status)] ?? MESSAGES.unknown}</p>
          <p>Already a member? <Link href="/sign-in">Sign in</Link>.</p>
        </>
      )}
    </PublicPage>
  );
}
