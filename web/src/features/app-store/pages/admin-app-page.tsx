import { notFound } from "next/navigation";
import { requireStudioAdmin } from "@features/admin-studio/server";
import { ButtonLink, ErrorState, PageHeader } from "@core/ui";
import { AdminAppForms } from "../components/admin-app-forms";
import { AdminSaid } from "../components/admin-said";
import { readAdminApps } from "../services/admin-read-apps";

export async function AdminAppPage({ appKey }: { appKey: string }) {
  await requireStudioAdmin();
  const apps = await readAdminApps();
  const app = apps.rows.find((a) => a.app_key === appKey);
  if (apps.state === "ok" && !app) notFound();
  return (
    <AdminSaid>
      <ButtonLink href="/admin/apps" variant="ghost" size="sm" icon="chevronLeft">All apps</ButtonLink>
      <PageHeader title={app?.name ?? "Edit an app"} sub={app?.audience === "admins" ? "Only staff can see this app." : undefined} />
      {app ? <AdminAppForms app={app} /> : <ErrorState title="This app didn&rsquo;t load" body="Reload the page to try again." />}
    </AdminSaid>
  );
}
