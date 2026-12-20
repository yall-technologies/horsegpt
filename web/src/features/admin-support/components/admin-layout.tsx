import type { ReactNode } from "react";
import { headers } from "next/headers";
import { ADMIN_HOST } from "@core/hosts";
import { requestHost } from "@core/supabase/cookie-options";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isStudioRequest } from "@features/admin-studio/server";
import { StudioTabs } from "@features/admin-studio";
import { signOut } from "@features/accounts-signin";
import { requireAdmin } from "../server/admin";
import { AdminTabs } from "./admin-tabs";
import { ReasonMinProvider } from "./reason-min";

// Every admin page: admin check on the server (a member who isn't an admin gets "page not found"),
// then the admin section tabs. Each page and action checks again; the database checks a third time.
// admin.horsegpt.com shows Admin Studio tabs. horsegpt.com/admin keeps the product admin tabs.
export async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  const studio = await isStudioRequest();
  const adminHost = requestHost((await headers()).get("host")) === ADMIN_HOST;
  let reasonMin: number;
  try {
    reasonMin = await readAuditReasonMin();
  } catch {
    return <p className="error-box">The audit reason minimum setting isn&rsquo;t switched on yet.</p>;
  }
  return (
    <ReasonMinProvider value={reasonMin}>
      <div className={adminHost ? "mx-auto w-full max-w-5xl px-4 py-6 md:px-8" : undefined}>
        {adminHost && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="font-semibold">Admin Studio</p>
            <form action={signOut}><button type="submit" className="inline-flex min-h-12 items-center font-semibold">Sign out</button></form>
          </div>
        )}
        {studio ? <StudioTabs /> : <AdminTabs />}
        {adminHost ? <main id="main">{children}</main> : children}
      </div>
    </ReasonMinProvider>
  );
}
