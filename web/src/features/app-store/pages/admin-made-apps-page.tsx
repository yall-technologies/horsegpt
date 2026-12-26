import type { ReactNode } from "react";
import type { Loaded } from "@core/data/safe";
import { requireStudioAdmin } from "@features/admin-studio/server";
import { ButtonLink, EmptyState, ErrorState, PageHeader, type IconName } from "@core/ui";
import { AdminMadeLive } from "../components/admin-made-live";
import { AdminMadeWaiting } from "../components/admin-made-waiting";
import { AdminReport } from "../components/admin-report";
import { AdminSaid } from "../components/admin-said";
import { readAdminMade } from "../services/admin-read-made";
import { readAdminReports } from "../services/admin-read-reports";

function Part<T>({ title, read, icon, empty, failed, item }: {
  title: string; read: Loaded<T>; icon: IconName; empty: string; failed: string; item: (row: T) => ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="mb-3">{title}</h2>
      {read.state !== "ok" ? <ErrorState title={failed} body="Reload the page to try again." />
        : read.rows.length === 0 ? <EmptyState icon={icon} title={empty} />
          : <ul className="grid max-w-[720px] grid-cols-1 gap-4">{read.rows.map(item)}</ul>}
    </section>
  );
}

export async function AdminMadeAppsPage() {
  await requireStudioAdmin();
  const [waiting, live, reports] = await Promise.all([readAdminMade("waiting"), readAdminMade("live"), readAdminReports()]);
  return (
    <AdminSaid>
      <ButtonLink href="/admin/apps" variant="ghost" size="sm" icon="chevronLeft">All apps</ButtonLink>
      <PageHeader title="Member-made apps" sub="Check what members made, look after shared apps and settle reports." />
      <Part title="Waiting to be checked" read={waiting} icon="check" empty="Nothing is waiting" failed="The waiting apps didn&rsquo;t load"
        item={(app) => <AdminMadeWaiting key={app.version_id} app={app} />} />
      <Part title="Shared now" read={live} icon="appsGrid" empty="No member-made app is shared" failed="The shared apps didn&rsquo;t load"
        item={(app) => <AdminMadeLive key={app.id} app={app} />} />
      <Part title="Reports" read={reports} icon="flag" empty="No open reports" failed="The reports didn&rsquo;t load"
        item={(report) => <AdminReport key={report.id} report={report} />} />
    </AdminSaid>
  );
}
