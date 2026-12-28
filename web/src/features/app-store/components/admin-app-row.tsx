import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { iconNamed } from "../config/looks";
import type { AdminAppRow } from "../domain/admin-types";
import { NAME_STATUS } from "../domain/admin-words";
import { AppIcon } from "./app-icon";

const ALL = 100;

export function AdminAppLine({ app }: { app: AdminAppRow }) {
  return (
    <li>
      <Link href={`/admin/apps/${app.app_key}`} className="flex min-h-12 items-start gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft hover:text-ink">
        <AppIcon icon={iconNamed(app.icon)} tone={app.tone} />
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="long-text font-semibold">{app.name}</span>
          <span className="text-[15px] text-muted">{app.category}</span>
          <span className="flex flex-wrap gap-1.5">
            <Badge tone={app.enabled || app.always_on ? "ok" : "danger"}>{app.enabled || app.always_on ? "On" : "Off"}</Badge>
            {app.enabled && !app.always_on && app.rollout_pct < ALL && <Badge tone="warn"><span>Open to</span><span>{app.rollout_pct}%</span></Badge>}
            {app.enabled && !app.always_on && app.some_only && <Badge tone="warn">Only some members</Badge>}
            {!app.in_store && <Badge>Not in the list</Badge>}
            {app.audience === "admins" && <Badge>Staff only</Badge>}
            {app.default_pin !== null && <Badge tone="teal"><span>Starting pin</span><span>{app.default_pin}</span></Badge>}
            <Badge tone={app.approval === "approved" ? "ok" : "warn"}>{NAME_STATUS[app.approval]}</Badge>
          </span>
          <span className="flex flex-wrap gap-x-4 text-[14px] text-muted">
            <span><span>Pinned by</span> <span className="num">{app.pinned_by}</span></span>
            <span><span>Opened in 30 days by</span> <span className="num">{app.opened_30d}</span></span>
          </span>
        </span>
      </Link>
    </li>
  );
}
