import type { ReactNode } from "react";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireAdmin } from "../server/admin";
import { AdminTabs } from "./admin-tabs";
import { ReasonMinProvider } from "./reason-min";

// Unified Founder OS layout shared by product-admin screens on admin.horsegpt.com.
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
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <AdminTabs />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </ReasonMinProvider>
  );
}
