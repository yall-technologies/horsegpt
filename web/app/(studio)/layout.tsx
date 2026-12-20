import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { StudioTabs } from "@features/admin-studio";
import { requireStudioAdmin } from "@features/admin-studio/server";
import { signOut } from "@features/accounts-signin";
import { ReasonMinProvider } from "@features/admin-support";

// Build manager only. This tree never loads the member HorseGPT shell.
export default async function StudioLayout({ children }: { children: ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/admin");
  await requireStudioAdmin();
  let reasonMin: number;
  try {
    reasonMin = await readAuditReasonMin();
  } catch {
    return <p className="error-box">The audit reason minimum setting isn&rsquo;t switched on yet.</p>;
  }
  return (
    <ReasonMinProvider value={reasonMin}>
      <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-6 md:px-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="font-semibold">Admin Studio</p>
          <form action={signOut}><button type="submit" className="inline-flex min-h-12 items-center font-semibold">Sign out</button></form>
        </div>
        <StudioTabs />
        <main id="main">{children}</main>
      </div>
    </ReasonMinProvider>
  );
}
