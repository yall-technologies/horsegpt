"use client";
import Link from "next/link";
import { useActionState } from "react";
import { sendLegalRequest, type LegalFormState } from "../actions/send-legal-request";
import { CORRECTION_TYPES, PRIVACY_TYPES, RELATIONS, type RequestKind } from "../domain/legal-requests";
import { Button } from "@/components/ui";

const SENT: Record<RequestKind, string> = {
  privacy: "We got your request. We'll email you to confirm it's you, then tell you what we did. If you asked us to hide or delete, we start hiding your name while we check.",
  copyright: "We got your copyright notice. We'll review it and email you what we did.",
  correction: "We got your correction. The record will show it's being checked, and we'll email you the outcome. You can appeal once within 10 days.",
  parent: "We got your request. We'll email you to confirm, then send you the steps to set up your child's account. Nothing about your child is saved until you finish.",
};

// One form for the public legal requests. No account needed. Each kind shows only the fields it needs.
export function LegalRequestForm({ kind, defaultType }: { kind: RequestKind; defaultType?: string }) {
  const [s, action, pending] = useActionState<LegalFormState, FormData>(sendLegalRequest, {});
  const v = (f: string) => s.fields?.[f];
  const bad = (f: string) => s.field === f || undefined;
  if (s.sent) return <p role="status" className="notice">{SENT[kind]}</p>;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="kind" value={kind} />
      <div aria-hidden="true" className="hidden"><label>Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {s.error && (
        <div role="alert" className="error-box grid gap-2">
          <p>{s.error}</p>
          {s.fallback && <p><a href={s.fallback}>Send it by email</a></p>}
        </div>
      )}

      {kind === "privacy" && (
        <fieldset className="field grid gap-2">
          <legend className="font-semibold">What would you like us to do?</legend>
          {PRIVACY_TYPES.map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-3">
              <input type="radio" name="type" value={k} defaultChecked={(v("type") ?? defaultType) === k} />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {kind === "correction" && (
        <div className="field">
          <label htmlFor="type">What&rsquo;s wrong?</label>
          <select id="type" name="type" className="input" defaultValue={v("type") ?? ""} aria-invalid={bad("type")}>
            <option value="" disabled>Pick one</option>
            {CORRECTION_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="name">{kind === "parent" ? "Your full name (parent or guardian)" : "Your full name"}</label>
          <input id="name" name="name" className="input" autoComplete="name" maxLength={120} defaultValue={v("name")} aria-invalid={bad("name")} />
        </div>
        <div className="field">
          <label htmlFor="email">Your email</label>
          <input id="email" name="email" type="email" className="input" autoComplete="email" maxLength={200} defaultValue={v("email")} aria-invalid={bad("email")} />
        </div>
      </div>

      {kind === "parent" && (
        <>
          <div className="field">
            <label htmlFor="child_first_name">Your child&rsquo;s first name</label>
            <input id="child_first_name" name="child_first_name" className="input" maxLength={60} defaultValue={v("child_first_name")} aria-invalid={bad("child_first_name")} />
            <span className="hint">First name only. We don&rsquo;t ask for anything else about your child yet.</span>
          </div>
          <label className="flex items-start gap-3"><input type="checkbox" name="under_13" className="mt-1.5" aria-invalid={bad("under_13")} />My child is under 13.</label>
          <label className="flex items-start gap-3"><input type="checkbox" name="guardian" className="mt-1.5" aria-invalid={bad("guardian")} />I am this child&rsquo;s parent or legal guardian.</label>
          <label className="flex items-start gap-3"><input type="checkbox" name="consent" className="mt-1.5" aria-invalid={bad("consent")} />
            <span>I have read the <Link href="/legal/age-and-parents">Age and Parental Consent</Link> page and the <Link href="/legal/privacy">Privacy Policy</Link>. I agree that HorseGPT may set up a parent-managed account for my child, and I understand I can see, change or delete it at any time.</span>
          </label>
        </>
      )}

      {kind !== "parent" && (
        <div className="field">
          <label htmlFor="page">{kind === "copyright" ? "Link to the copy on HorseGPT" : kind === "correction" ? "Link to the record" : "Link to the page (if there is one)"}</label>
          <input id="page" name="page" className="input" inputMode="url" maxLength={500} defaultValue={v("page")} aria-invalid={bad("page")} />
        </div>
      )}

      {kind === "privacy" && (
        <div className="field">
          <label htmlFor="relation">Who is this about?</label>
          <select id="relation" name="relation" className="input" defaultValue={v("relation") ?? "self"}>
            {RELATIONS.filter(([k]) => k !== "owner").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      )}
      {kind === "correction" && (
        <>
          <div className="field">
            <label htmlFor="proof">Link to proof (optional)</label>
            <input id="proof" name="proof" className="input" inputMode="url" maxLength={500} defaultValue={v("proof")} aria-invalid={bad("proof")} />
            <span className="hint">An association or producer results page, or a link to a photo of the paper. Records with proof are checked first.</span>
          </div>
          <div className="field">
            <label htmlFor="relation">How are you connected?</label>
            <select id="relation" name="relation" className="input" defaultValue={v("relation") ?? ""}>
              <option value="">Not connected</option>
              {RELATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </>
      )}
      {(kind === "privacy" || kind === "correction") && (
        <div className="field">
          <label htmlFor="details">{kind === "correction" ? "What's wrong, and what should it say?" : "Details"}</label>
          <textarea id="details" name="details" className="input" rows={4} maxLength={2000} defaultValue={v("details")} aria-invalid={bad("details")} />
        </div>
      )}

      {kind === "copyright" && (
        <>
          <div className="field">
            <label htmlFor="work">The work you say was copied</label>
            <textarea id="work" name="work" className="input" rows={3} maxLength={2000} defaultValue={v("work")} aria-invalid={bad("work")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor="address">Your mailing address</label>
              <input id="address" name="address" className="input" autoComplete="street-address" maxLength={300} defaultValue={v("address")} aria-invalid={bad("address")} />
            </div>
            <div className="field">
              <label htmlFor="phone">Your phone</label>
              <input id="phone" name="phone" type="tel" className="input" autoComplete="tel" maxLength={40} defaultValue={v("phone")} aria-invalid={bad("phone")} />
            </div>
          </div>
          <label className="flex items-start gap-3"><input type="checkbox" name="good_faith" className="mt-1.5" aria-invalid={bad("good_faith")} />
            I believe in good faith that this use is not authorized by the copyright owner, its agent, or the law.</label>
          <label className="flex items-start gap-3"><input type="checkbox" name="accurate" className="mt-1.5" aria-invalid={bad("accurate")} />
            The information in this notice is accurate, and under penalty of perjury, I am the owner or am allowed to act for the owner.</label>
          <div className="field">
            <label htmlFor="signature">Signature: type your full name</label>
            <input id="signature" name="signature" className="input" maxLength={120} defaultValue={v("signature")} aria-invalid={bad("signature")} />
          </div>
        </>
      )}

      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending…" : "Send"}
      </Button>
    </form>
  );
}
