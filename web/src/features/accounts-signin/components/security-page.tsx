import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { FaceIdSection } from "./face-id-section";
import { SignInDevices } from "./sign-in-devices";
import { SignInEmail } from "./sign-in-email";

export const securityMetadata: Metadata = { title: "Sign-in and security" };

/** How a member gets into their account, and who else is in it. */
export function SecurityPage() {
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/settings" className="inline-flex min-h-12 items-center">Back to settings</Link></p>
      <PageHeader title="Sign-in and security" sub="Your sign-in email, your password, and the devices you're signed in on." />
      <div className="grid gap-6">
        <SignInEmail />
        <section aria-labelledby="h-pw" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6">
          <h2 id="h-pw">Password and cell number</h2>
          <p className="flex flex-wrap gap-x-6"><Link href="/reset-password" className="inline-flex min-h-12 items-center font-semibold">Change my password</Link>
            <Link href="/account#cell" className="inline-flex min-h-12 items-center font-semibold">Change my cell number</Link></p>
        </section>
        <SignInDevices />
        <FaceIdSection />
      </div>
    </div>
  );
}
