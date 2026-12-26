import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { iconNamed } from "../config/looks";
import { madeState, makerName } from "../domain/made-words";
import { madeHref } from "../domain/resolve-apps";
import type { MadeAppRow } from "../domain/types";
import { AppIcon } from "./app-icon";

export function MadeLine({ app }: { app: MadeAppRow }) {
  const state = madeState(app);
  return (
    <li>
      <Link href={madeHref(app.id)} className="flex min-h-14 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft hover:text-ink">
        <AppIcon icon={iconNamed(app.icon)} tone={app.tone} />
        <span className="long-text grid min-w-0 flex-1 gap-0.5">
          <span className="font-semibold">{app.name}</span>
          <span className="text-[14px] text-muted">{app.tagline}</span>
          {app.mine ? <span><Badge tone={state.tone}>{state.words}</Badge></span> : <span className="text-[14px] text-muted"><span>Made by</span> <span>{makerName(app.maker)}</span></span>}
        </span>
      </Link>
    </li>
  );
}
