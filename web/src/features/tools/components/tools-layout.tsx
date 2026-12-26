import type { ReactNode } from "react";
import { EmptyState } from "@core/ui/empty-state";
import { toolsOn } from "../data/app-switch";
import { loadToolsRules } from "../services/load-tools-rules";
import { ToolsRulesProvider } from "./tools-rules";

/** Around every Tools screen: the app's on/off switch, and the live numbers the calculators use. */
export async function ToolsLayout({ children }: { children: ReactNode }) {
  const [on, rules] = await Promise.all([toolsOn(), loadToolsRules()]);
  if (!on) return <EmptyState className="mt-4" icon="settings" title="Tools are switched off right now" body="Nothing you saved is lost. They'll be back here when they're turned on again." action={{ label: "Go to Today", href: "/today" }} />;
  return <ToolsRulesProvider rules={rules}>{children}</ToolsRulesProvider>;
}
