import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER } from "./flows/member";
import { sql } from "./helpers";

// The Imports screen tells the truth about each job: when it last ran, or that it never has.
test("an admin sees when an import last ran and which ones never have", async ({ page }, info) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  const slug = `quiet_${info.project.name}`;
  try {
    await sql("select horsegpt.svc_rule_page_read(url, 200, 'same', 'words') from horsegpt.rulebook_watch_pages limit 1");
    await sql("insert into horsegpt.ingest_scrapers (slug, label) values ($1, $1) on conflict do nothing", [slug]);
    await page.goto("/admin/ingestion");
    await expect(page.getByRole("listitem").filter({ hasText: "Rulebook watch pages" })).toContainText(/Last ran .+ · worked/);
    await expect(page.getByRole("listitem").filter({ hasText: slug })).toContainText("Has never run");
  } finally {
    await sql("delete from horsegpt.ingest_scrapers where slug = $1", [slug]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
