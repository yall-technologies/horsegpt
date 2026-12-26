import { appsOfPath, pathsOfApp } from "../../../core/switches/app-paths.ts";

// Which app each screen belongs to, for "Screens in this app" and for counting opens. The screens an app's switch closes are in
// @core/switches/app-paths. Here are only the ones no switch closes. tests/unit/app-store-screens.test.mjs fails when a signed-in
// page has no app.
const ALWAYS_OPEN: Readonly<Record<string, readonly string[]>> = {
  "my-horses": ["/claims", "/id", "/trust", "/h"],
  "uploads-documents": ["/connect"],
  "barn-manager": ["/waiver"],
  "today-reminders": ["/needs-you", "/notifications"],
  "results-standings": ["/person"],
  "events-entries": ["/e"],
  "directory-services": ["/p", "/book"],
  "social-feed": ["/fund"],
  "business-studio": ["/business"],
  "app-store": ["/apps", "/areas"],
  "accounts-signin": ["/account", "/settings", "/setup", "/members", "/u"],
  safety: ["/parent"],
  "trust-safety": ["/safety"],
  "plans-billing": ["/plans"],
  "admin-support": ["/support", "/audit", "/help", "/suggestions"],
  "admin-studio": ["/admin"],
};

const switchOf = (app: string) => `app_${app.replaceAll("-", "_")}`;
const appOf = (key: string) => key.replace(/^app_/, "").replaceAll("_", "-");

const BY_LENGTH = Object.entries(ALWAYS_OPEN)
  .flatMap(([app, paths]) => paths.map((path) => ({ app, path })))
  .sort((a, b) => b.path.length - a.path.length);

/** The apps a page is in, the closest first. Some are parts with a switch but no tile, such as the news. */
export function appsAt(path: string): string[] {
  const open = BY_LENGTH.find((s) => path === s.path || path.startsWith(`${s.path}/`));
  const switched = appsOfPath(path).map(appOf);
  return open ? [...switched, open.app] : switched;
}

/** The screens on an app's own page. */
export const screensOf = (app: string): readonly string[] => [...pathsOfApp(switchOf(app)), ...(ALWAYS_OPEN[app] ?? [])];
