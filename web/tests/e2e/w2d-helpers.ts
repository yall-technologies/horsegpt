import { test, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Wave 2 group d (vet practice tools, barn invoices and online payments). These flows need several people and a Stripe look-alike,
// so they run against the dev stand-in scripts/mock-w2d.mjs: E2E_MOCK_SUPABASE=http://localhost:55800 (the app is started with
// STRIPE_API_BASE=$E2E_MOCK_SUPABASE/__stripe, STRIPE_SECRET_KEY=sk_test_x, STRIPE_MODE=test, STRIPE_WEBHOOK_SECRET=whsec_mock, and the mock
// with MOCK_APP_URL and the same STRIPE_WEBHOOK_SECRET). Row-level security for the same flows is in supabase/test/rls_w2d.mjs.
export const MOCK = process.env.E2E_MOCK_SUPABASE;
export const PEPPER = "11111111-1111-4111-8111-000000000003";
export const TUFF = "11111111-1111-4111-8111-000000000004";

export async function signedInAs(page: Page, as: "vet" | "owner" | "barn" | "client", mode = "normal") {
  await fetch(`${MOCK}/__w2d?as=${as}&mode=${mode}`);
  const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
  await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
}

export const recordVideos = (name: string) => {
  test.afterEach(async ({ page }, info: TestInfo) => {
    const dir = process.env.RECORD_DIR;
    if (!dir || info.project.name !== "laptop") return;
    const v = page.video();
    if (!v) return;
    mkdirSync(dir, { recursive: true });
    await page.close();
    await v.saveAs(`${dir}/${name}-${info.title.split(":")[0].trim().replace(/\W+/g, "-")}.webm`);
  });
  if (process.env.RECORD_DIR) test.use({ video: { mode: "on", size: { width: 1366, height: 900 } } });
};
