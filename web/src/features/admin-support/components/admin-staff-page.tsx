import type { Metadata } from "next";
import { Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { memberNames, requireAdmin } from "../server/admin";
import { listStaff, usualRefundLimit } from "../server/staff";
import { staffPersonSaveAction } from "../services/staff-person-save-action";
import { NotOnYet, Section } from "./bits";
import { ReasonForm } from "./reason-form";
import { StaffFields } from "./staff-fields";
import { StaffPerson } from "./staff-row";

export const adminStaffMetadata: Metadata = { title: "Staff" };

export async function AdminStaff() {
  const me = await requireAdmin();
  const [staff, usual] = await Promise.all([listStaff(), usualRefundLimit()]);
  const members = await memberNames(staff.rows.map((p) => p.user_id));
  const isOwner = staff.rows.some((p) => p.user_id === me.userId && p.role === "owner");
  return (
    <>
      <PageHeader title="Staff" sub="Who can use these admin screens, what they may refund, and since when." />
      <Card tone="cream" className="mb-5 grid gap-2 text-[15px]">
        <h2 className="text-[17px]">What a helper can and can&rsquo;t do</h2>
        <p>A helper can use the admin screens: look up members, answer support, keep private notes, look at an account with the member&rsquo;s yes, and ask for a refund up to their limit.</p>
        <p>Only the Owner can change settings marked for the Owner or that touch money, refund more than a helper&rsquo;s limit, change this staff list, or export the history.</p>
      </Card>
      {staff.state === "error" ? <ErrorState title="The staff list didn't load" body="Reload the page to try again." />
        : staff.state === "missing" ? <NotOnYet what="The staff list" />
        : (
          <>
            {!isOwner && <p className="notice mb-4">Only the Owner can change the staff list.</p>}
            <Section id="people" title="On staff">
              {staff.rows.length === 0 ? <EmptyState icon="user" title="Nobody is listed" body="Staff show up here once the Owner adds them." />
                : (
                  <ul className="grid gap-3 md:grid-cols-2">
                    {staff.rows.map((p) => (
                      <li key={p.user_id}>
                        <StaffPerson p={p} usual={usual} memberNo={members.get(p.user_id)?.member_no ?? null} canChange={isOwner} isMe={p.user_id === me.userId} />
                      </li>
                    ))}
                  </ul>
                )}
            </Section>
            {isOwner && (
              <Section id="add" title="Add somebody" sub="They must be an active member, 18 or older.">
                <Card>
                  <ReasonForm action={staffPersonSaveAction} hidden={{}} idPrefix="staff-add"
                    buttons={[{ value: "add", label: "Add to staff", variant: "primary" }]}>
                    <div className="field">
                      <label htmlFor="staff-add-no">Their member number</label>
                      <input id="staff-add-no" name="member_no" className="input min-h-11" inputMode="numeric" maxLength={13} required />
                    </div>
                    <StaffFields id="staff-add" />
                  </ReasonForm>
                </Card>
              </Section>
            )}
          </>
        )}
    </>
  );
}
