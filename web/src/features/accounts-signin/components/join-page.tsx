import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { TrackOnView } from "@features/admin-support";
import { getInvitePreview } from "@features/invites-affiliates/server";
import { SetupFrame } from "./setup-frame";
import { JoinForm } from "./join-form";
import { JoinPhoneForm, ResumeJoinForm } from "./join-phone-form";
import { enabledProviders } from "../domain/providers";
import { phoneCountries } from "@core/phone/live";
import { resolveSmartLink } from "../services/resolve-smart-link";
import { smartLinkHint } from "../services/smart-link-hint";
import { turnstileSiteKey } from "../services/turnstile-site-key";
import { phoneSignInOn } from "../actions/phone-sign-in-on";

const BARE_40 = 40;
const MESSAGES: Record<string, string> = {
  used: "This invite link has already been used. Each link works once. Ask the person who invited you for a new one.",
  expired: "This invite link has expired. Ask the person who invited you for a new one.",
  revoked: "This invite link was turned off. Ask the person who invited you for a new one.",
  unknown: "We can't find this invite link. Check that you copied the whole link.",
};

export async function JoinPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ method?: string }> }) {
  const { code } = await params;
  const { method } = await searchParams;
  const safe = decodeURIComponent(code).slice(0, BARE_40);
  const usernameJoin = safe.startsWith("@");
  const countries = await phoneCountries();
  const sb = await supabaseServer();
  const opened = await sb.rpc("invite_open", { p_code: safe });
  const smart = opened.data === "ok" ? null : await resolveSmartLink(safe);
  // A claim link isn't an invite, so nobody could finish joining with it.
  if (smart?.status === "ok" && smart.targetEntityUuid) redirect(`/claim/${encodeURIComponent(safe)}`);
  const status = opened.data === "ok" || smart?.status === "ok" ? "ok" : opened.data;
  const error = opened.error;
  const preview = status === "ok" ? await getInvitePreview(safe) : { from: null, emailHint: null, phoneHint: null };
  if (smart?.status === "ok") {
    preview.phoneHint = await smartLinkHint(safe, safe, "phone");
    preview.emailHint = await smartLinkHint(safe, safe, "email");
  }
  // Admin switch phone_signin on: a cell number is the main ID. An invite sent to an email still opens the email form.
  const phoneOn = await phoneSignInOn();
  const siteKey = turnstileSiteKey();
  const phone = phoneOn && method !== "email" && !preview.emailHint;
  const footer = (
    <p className="mt-8 max-w-[692px] text-[14.5px] text-muted">
      HorseGPT is invite-only. Lost your invite? Ask the person who sent it for a new one. By joining you agree to the <Link className="tap-link" href="/legal/terms">Terms of Service</Link> and <Link className="tap-link" href="/legal/privacy">Privacy Policy</Link>.
    </p>
  );
  return (
    <SetupFrame step={1} footer={status === "ok" && !error ? footer : undefined}>
      <TrackOnView event="invite_opened" props={{ outcome: error ? "failed" : MESSAGES[String(status)] || status === "ok" ? String(status) : "unknown" }} />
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
              {usernameJoin
                ? <>Join with {safe}. Pick a locked username of your own after this step.</>
                : preview.from ? <><span className="font-semibold text-ink long-text">{preview.from}</span> sent you an invite.</> : "A member sent you an invite."} Make your account to finish.
            </p>
          </div>
          {phone ? (
            <>
              <JoinPhoneForm code={safe} phoneHint={preview.phoneHint} countries={countries} siteKey={siteKey} />
              <p><Link href={`/join/${safe}?method=email`} className="inline-flex min-h-12 items-center font-semibold">Join with email instead</Link></p>
            </>
          ) : (
            <>
              <JoinForm code={safe} emailHint={preview.emailHint} providers={enabledProviders()} />
              {phoneOn && !preview.emailHint && (
                <p><Link href={`/join/${safe}`} className="inline-flex min-h-12 items-center font-semibold">Join with your cell number instead</Link></p>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          <h1>This invite can&rsquo;t be used</h1>
          <p role="alert" className="error-box">{MESSAGES[String(status)] ?? MESSAGES.unknown}</p>
          {status === "used" && phoneOn && <ResumeJoinForm code={safe} countries={countries} siteKey={siteKey} />}
          <p>Already a member? <Link className="tap-link" href="/sign-in">Sign in</Link>.</p>
        </div>
      )}
    </SetupFrame>
  );
}
