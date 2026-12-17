import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { myClosedAccount } from "@/lib/data/parent";
import { signOut } from "@/app/sign-in/actions";
import { Card, PageHeader } from "@/components/ui";
import { ReactivateForm } from "./form";

export const metadata: Metadata = { title: "Your account is closed" };
const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Where a signed-in member with a closed account lands. Within the window (90 days) they get everything back,
// including their spot under the person who invited them.
export default async function Reactivate() {
  const acc = await myClosedAccount();
  if (!acc) redirect("/");
  const open = acc.reactivateUntil && new Date(acc.reactivateUntil) > new Date();
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <PageHeader title="Your account is closed" />
      <Card className="grid gap-4">
        {open ? (
          <>
            <p>Hi {acc.firstName}. You can reactivate until <strong>{day(acc.reactivateUntil!)}</strong> and get everything back: your horses, pages, chats and your spot with the people who invited you and the people you invited.</p>
            <p className="text-[15px] text-muted">After that date your account and its data are removed for good.</p>
            <ReactivateForm />
          </>
        ) : (
          <p>The window to reactivate has ended, and your account is being removed. Questions? Email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
        )}
        <form action={signOut}><button className="inline-flex min-h-11 items-center font-semibold underline">Sign out</button></form>
      </Card>
    </main>
  );
}
