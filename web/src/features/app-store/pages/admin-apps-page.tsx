import { requireStudioAdmin } from "@features/admin-studio/server";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { AdminAppList } from "../components/admin-app-list";
import { AdminSaid } from "../components/admin-said";
import { readAdminApps } from "../services/admin-read-apps";
import { readAdminMade } from "../services/admin-read-made";

export async function AdminAppsPage() {
  await requireStudioAdmin();
  const [apps, waiting] = await Promise.all([readAdminApps(), readAdminMade("waiting")]);
  return (
    <AdminSaid>
      <PageHeader title="Apps" sub="Rename, reorder, sort, switch on or off and set starting pins for every app.">
        <ButtonLink href="/admin/apps/made" className="mt-3 max-w-full">
          <span>Member-made apps</span>
          {waiting.state === "ok" && <span className="flex gap-1"><span className="num">{waiting.rows.length}</span><span>waiting</span></span>}
        </ButtonLink>
      </PageHeader>
      {apps.state !== "ok" ? <ErrorState title="The apps didn&rsquo;t load" body="Reload the page to try again." />
        : apps.rows.length === 0 ? <EmptyState icon="appsGrid" title="No apps yet" body="Apps show here once they are added." />
          : <AdminAppList apps={apps.rows} />}
    </AdminSaid>
  );
}
