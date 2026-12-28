import type { Metadata } from "next";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card, PageHeader } from "@core/ui";
import { CONSENT_MAX, CONSENT_MIN } from "../domain/member-look-words";
import { requireAdmin } from "../server/admin";
import { lookMinutes } from "../server/member-look";
import { memberLookStartAction } from "../services/member-look-start-action";
import { Section } from "./bits";
import { OpenLookPanel } from "./member-look-open";
import { PastLooks } from "./member-look-past";
import { ReasonForm } from "./reason-form";

export const memberLookMetadata: Metadata = { title: "Look at an account" };

export async function MemberLook({ searchParams }: { searchParams: Promise<{ look?: string; member?: string }> }) {
  await requireAdmin();
  const { look, member = "" } = await searchParams;
  const [on, minutes] = await Promise.all([readLiveFlag("impersonation"), lookMinutes()]);
  return (
    <>
      <PageHeader title="Look at an account" sub="See what a member's screens hold, only after they say yes, for a short time." />
      <p className="notice mb-4">Messages and papers are never shown. Every look is logged with your name, and the member is told.</p>
      {!on ? <p className="notice">Looking at accounts is switched off. The Owner can turn it on in Rules &amp; Settings.</p>
        : look ? <OpenLookPanel session={look} />
        : (
          <Section id="start" title="Start a look"
            sub={minutes == null ? "We couldn't read how long a look lasts. Reload the page before you start." : `A look lasts up to ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`}>
            <Card>
              <ReasonForm action={memberLookStartAction} hidden={{}} idPrefix="look" minReason={CONSENT_MIN} maxReason={CONSENT_MAX}
                reasonLabel="What did they say yes to?" reasonHint="Say how and when they agreed. Example: On the phone today, to check why a horse is missing."
                buttons={[{ value: "start", label: "Start the look", variant: "primary" }]}>
                <div className="field">
                  <label htmlFor="look-no">Member number</label>
                  <input id="look-no" name="member_no" className="input min-h-11" inputMode="numeric" maxLength={13} required defaultValue={/^\d{1,12}$/.test(member) ? member : ""} />
                </div>
              </ReasonForm>
            </Card>
          </Section>
        )}
      <div className="mt-6"><PastLooks /></div>
    </>
  );
}
