import type { Metadata } from "next";
import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getInvitePreview } from "@/lib/data/invites";
import { SetupFrame } from "@/components/setup/setup-frame";
import { JoinForm } from "./form";
import { JoinPhoneForm, ResumeJoinForm } from "./phone-form";
import { enabledProviders } from "@/lib/auth/providers";

export const metadata: Metadata = { title: "Join" };

const MESSAGES: Record<string, string> = {
  used: "This invite link has already been used. Each link works once. Ask the person who invited you for a new one.",
  expired: "This invite link has expired. Ask the person who invited you for a new one.",
  revoked: "This invite link was turned off. Ask the person who invited you for a new one.",
  unknown: "We can't find this invite link. Check that you copied the whole link.",
};

export default async function JoinPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ method?: string }> }) {
  const { code } = await params;
  const { method } = await searchParams;
  const safe = code.slice(0, 40);
  const sb = await supabaseServer();
  const { data: status, error } = await sb.rpc("invite_open", { p_code: safe });
  const preview = status === "ok" ? await getInvitePreview(safe) : { from: null, emailHint: null, phoneHint: null };
  // PHONE_SIGNIN=1: a cell number is the main ID. An invite sent to an email still opens the email form.
  const phone = process.env.PHONE_SIGNIN === "1" && method !== "email" && !preview.emailHint;
  const footer = (
    <p className="mt-8 max-w-[692px] text-[14.5px] text-muted">
      HorseGPT is invite-only. Lost your invite? Ask the person who sent it for a new one. By joining you agree to the <Link href="/legal/terms">Terms of Service</Link> and <Link href="/legal/privacy">Privacy Policy</Link>. Everything in HorseGPT is free; you pay only if you want more AI. What you upload and add helps improve HorseGPT&rsquo;s AI, with private details removed first. You can turn that off any time in your profile under Privacy. For riders 13 to 17 we use only horse and riding information, with names and other identifying details removed. We never use information from a child under 13 for this. <Link href="/legal/privacy#s4">How it works</Link>
    </p>
  );
  return (
    <SetupFrame step={1} footer={status === "ok" && !error ? footer : undefined}>
      {error ? (
        <div className="grid gap-4">
          <h1>We couldn&rsquo;t check this invite</h1>
          <p role="alert" className="error-box">It may be a weak signal or a problem on our side. Wait a minute and reload the page.</p>
        </div>
      ) : status === "ok" ? (
        <div className="grid gap-6">
          <div className="grid gap-2">
            <h1 className="text-[32px] leading-[1.1] md:text-[34px]">You&rsquo;ve been invited to HorseGPT</h1>
            <p className="text-[17px] text-muted">
              {preview.from ? <><span className="font-semibold text-ink long-text">{preview.from}</span> sent you an invite.</> : "A member sent you an invite."} Make your account to finish.
            </p>
          </div>
          {phone ? (
            <>
              <JoinPhoneForm code={safe} phoneHint={preview.phoneHint} />
              <p><Link href={`/join/${safe}?method=email`} className="inline-flex min-h-12 items-center font-semibold">Join with email instead</Link></p>
            </>
          ) : (
            <>
              <JoinForm code={safe} emailHint={preview.emailHint} providers={enabledProviders()} />
              {process.env.PHONE_SIGNIN === "1" && !preview.emailHint && (
                <p><Link href={`/join/${safe}`} className="inline-flex min-h-12 items-center font-semibold">Join with your cell number instead</Link></p>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          <h1>This invite can&rsquo;t be used</h1>
          <p role="alert" className="error-box">{MESSAGES[String(status)] ?? MESSAGES.unknown}</p>
          {status === "used" && process.env.PHONE_SIGNIN === "1" && <ResumeJoinForm code={safe} />}
          <p>Already a member? <Link href="/sign-in">Sign in</Link>.</p>
        </div>
      )}
    </SetupFrame>
  );
}
