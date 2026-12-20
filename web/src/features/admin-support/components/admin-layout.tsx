import type { ReactNode } from "react";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isStudioRequest } from "@features/admin-studio/server";
import { StudioTabs } from "@features/admin-studio";
import { requireAdmin } from "../server/admin";
import { AdminTabs } from "./admin-tabs";
import { ReasonMinProvider } from "./reason-min";

// Every admin page: admin check on the server (a member who isn't an admin gets "page not found"),
// then the admin section tabs. Each page and action checks again; the database checks a third time.
// admin.horsegpt.com shows Admin Studio tabs. horsegpt.com/admin keeps the product admin tabs.
export async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  const studio = await isStudioRequest();
  let reasonMin: number;
  try {
    reasonMin = await readAuditReasonMin();
  } catch {
    return <p className="error-box">The audit reason minimum setting isn&rsquo;t switched on yet.</p>;
  }
  return (
    <ReasonMinProvider value={reasonMin}>
      <div>
        {studio ? <StudioTabs /> : <AdminTabs />}
        {children}
      </div>
    </ReasonMinProvider>
  );
}
