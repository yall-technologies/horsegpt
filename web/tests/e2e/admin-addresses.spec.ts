import { expect, test } from "@playwright/test";
import { ADMIN_HOST, PRODUCT_ADMIN_PATHS } from "../../src/core/hosts";
import { signInAsMember, SEED_MEMBER } from "./flows/member";
import { sql } from "./helpers";

// Every admin screen opens under the real admin name, stays there, and is a real page: no jump to another address.
const executablePath = process.env.PW_EXECUTABLE_PATH || process.env.CHROME || undefined;
test.use({ launchOptions: { args: [`--host-resolver-rules=MAP ${ADMIN_HOST} 127.0.0.1`], executablePath } });
const STUDIO = ["ai-chats", "audit", "ingestion", "settings", "slo", "switches", "roadmap", "moderation", "match"];
const EACH_MS = 20_000;

test("all admin screens open on the admin site with no jump to another address", async ({ page, baseURL }) => {
  const paths = ["/admin", ...PRODUCT_ADMIN_PATHS.map((p) => `/admin/${p}`), ...STUDIO.map((p) => `/admin/${p}`)];
  test.setTimeout(paths.length * EACH_MS);
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    const site = new URL("/", baseURL);
    const signedIn = await page.context().cookies(site.origin);
    site.hostname = ADMIN_HOST;
    await page.context().addCookies(signedIn.map(({ name, value }) => ({ name, value, url: site.origin })));
    const wrong: string[] = [];
    for (const path of paths) {
      const answer = await page.goto(new URL(path, site).href);
      const hops: string[] = [];
      for (let r = answer?.request().redirectedFrom(); r; r = r.redirectedFrom()) hops.push(r.url());
      const heading = await page.getByRole("heading", { level: 1 }).first().textContent({ timeout: EACH_MS }).catch(() => null);
      const at = new URL(page.url());
      if (answer?.status() !== 200 || hops.length || at.hostname !== ADMIN_HOST || at.pathname !== path || !heading?.trim() || /isn.t here|went wrong|not found/i.test(heading)) {
        wrong.push(`${path}: ${answer?.status()}, ${hops.length} jump(s), at ${at.hostname}${at.pathname}, heading "${heading?.trim()}"`);
      }
    }
    expect(wrong).toEqual([]);
    // The two data routes behind the live numbers and the chat list answer this admin, from the admin site itself.
    const answers = await page.evaluate(async () => Promise.all(["/api/studio/telemetry", "/api/studio/ai-chats"].map(async (u) => (await fetch(u)).status)));
    expect(answers).toEqual([200, 200]);
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
