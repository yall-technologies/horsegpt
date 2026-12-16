import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/data/admin";
import { AdminTabs } from "@/components/admin/admin-tabs";

// Every admin page: admin check on the server (a member who isn't an admin gets "page not found"),
// then the admin section tabs. Each page and action checks again; the database checks a third time.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <div>
      <p className="mb-1 mt-1 text-[14px] font-semibold uppercase tracking-[.06em] text-muted">Admin</p>
      <AdminTabs />
      {children}
    </div>
  );
}
