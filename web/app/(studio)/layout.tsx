import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { StudioTabs } from "@features/admin-studio";
import { requireStudioAdmin } from "@features/admin-studio/server";
import { signOut } from "@features/accounts-signin";
import { ReasonMinProvider } from "@features/admin-support";

// Unified Founder OS shell on admin.horsegpt.com. Never loads the member HorseGPT shell.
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
      <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 md:px-8">
        <header className="mb-5 flex items-center justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="text-[16px] font-semibold text-ink">HorseGPT Founder OS</p>
            <p className="text-[12px] text-muted">admin.horsegpt.com · Unified Command &amp; Operations</p>
          </div>
          <form action={signOut}>
            <button type="submit" className="inline-flex min-h-12 items-center font-semibold text-ink">
              Sign out
            </button>
          </form>
        </header>
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <StudioTabs />
          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
    </ReasonMinProvider>
  );
}
