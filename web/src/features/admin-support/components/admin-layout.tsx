import type { ReactNode } from "react";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireAdmin } from "../server/admin";
import { AdminTabs } from "./admin-tabs";
import { ReasonMinProvider } from "./reason-min";

// Product admin on the member site. Admin Studio lives in the separate (studio) tree.
export async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  let reasonMin: number;
  try {
    reasonMin = await readAuditReasonMin();
  } catch {
    return <p className="error-box">The audit reason minimum setting isn&rsquo;t switched on yet.</p>;
  }
  return (
    <ReasonMinProvider value={reasonMin}>
      <div>
        <AdminTabs />
        {children}
      </div>
    </ReasonMinProvider>
  );
}
