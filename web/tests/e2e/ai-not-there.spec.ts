import { randomUUID } from "node:crypto";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { SEED_MEMBER, checkA11y, signInAsMember } from "./flows/member";
import { signUpMember, sql } from "./helpers";

// Cloud AI starts off (change file 20261226155500). The test AI counts as our own computer, so marking it as a cloud
// account leaves no AI allowed: what a member reads then, and that everything works again when an AI is back.
const PHOTO = path.join(__dirname, "../fixtures/horse-photo.jpg");
const NOT_NOW = "HorseGPT's AI isn't available right now.";
const runsOn = (place: "own" | "cloud") => sql("update horsegpt.ai_accounts set runs_on = $1 where label = 'Test AI (CI only)'", [place]);
test.afterEach(() => runsOn("own"));

test("with no AI allowed, chat says so, and a paper waits with its tries left until an AI is back", async ({ page }) => {
  test.setTimeout(90_000); // two waits for the reader, and a sign-up
  const email = await signUpMember(page, "noai");
  await runsOn("cloud");
  await page.goto("/chat");
  await page.getByLabel("Your question").fill("How do I cool out a barrel horse?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(`${NOT_NOW} Your question is saved in this chat, and the rest of HorseGPT still works.`)).toBeVisible();
  // Nobody was there to answer, so the question isn't counted.
  await expect.poll(async () => (await sql<{ n: number }>("select count(*)::int n from horsegpt_lockbox.question_log q join horsegpt_lockbox.links l on l.link_id = q.link_id join auth.users a on a.id = l.user_id where a.email = $1", [email]))[0].n).toBe(0);

  await page.goto("/chat?attach=1");
  await page.getByTestId("attach-files").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: "Saved, waiting to be read" })).toBeVisible({ timeout: 30_000 });
  await checkA11y(page, "an upload that waits");
  await page.getByRole("link", { name: "See your uploads" }).click();
  await expect(page.getByText("Waiting to be read")).toBeVisible();
  await page.getByRole("link", { name: /horse-photo/ }).click();
  await expect(page.getByText(/will be read by themselves when the AI is back/)).toBeVisible();

  const job = () => sql<{ status: string; attempts: number; error: string | null }>(
    "select j.status, j.attempts, j.error from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id join auth.users a on a.id = u.owner_id where a.email = $1", [email]);
  await expect.poll(async () => (await job())[0]).toEqual({ status: "queued", attempts: 0, error: "Waiting for an AI" });

  // A paper that failed before goes back in line on "Read again", so "it will be read by itself" is true.
  await sql("with j as (update horsegpt.extraction_jobs j set status = 'failed' from horsegpt.uploads u join auth.users a on a.id = u.owner_id where u.id = j.upload_id and a.email = $1 returning j.upload_id) update horsegpt.uploads u set status = 'failed' from j where u.id = j.upload_id", [email]);
  await page.reload();
  await page.getByRole("button", { name: /read again/i }).click();
  await expect(page.getByText(/will be read by itself when the AI is back/)).toBeVisible({ timeout: 30_000 });
  const newest = async () => (await sql<{ status: string; attempts: number; error: string | null }>("select j.status, j.attempts, j.error from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id join auth.users a on a.id = u.owner_id where a.email = $1 order by j.created_at desc limit 1", [email]))[0];
  // The reader that runs just after the answer has to finish first, or it puts the paper back to waiting once the AI is on.
  await expect.poll(newest).toEqual({ status: "queued", attempts: 0, error: "Waiting for an AI" });

  await runsOn("own");
  await sql("update horsegpt.extraction_jobs j set run_after = now() from horsegpt.uploads u join auth.users a on a.id = u.owner_id where u.id = j.upload_id and j.status = 'queued' and a.email = $1", [email]);
  await page.goto("/uploads"); // opening the list reads what waits
  await expect.poll(async () => (await newest()).status, { timeout: 30_000 }).toMatch(/done|needs_review/);
  expect((await newest()).attempts).toBe(1);
  await page.reload();
  await expect(page.getByRole("link", { name: /horse-photo/ })).toBeVisible();
  await expect(page.getByText("Waiting to be read")).toHaveCount(0);
});

test("an admin picks the AI for a job and says where an account runs, and both are logged", async ({ page }) => {
  const reason = `Trying the AI choice ${randomUUID().slice(0, 8)}`; // phone and laptop share one seeded member
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  await sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'", [user.id]);
  try {
    await page.goto("/admin/ai-accounts");
    const account = page.locator("form", { has: page.getByRole("button", { name: "Save Test AI (CI only)" }) });
    await expect(account.getByLabel("Runs on")).toHaveValue("own");
    await expect(page.getByText("No AI can do these jobs right now:")).toHaveCount(0);
    await runsOn("cloud");
    await page.reload();
    await expect(page.getByText("No AI can do these jobs right now:")).toBeVisible();
    await checkA11y(page, "AI accounts");
    // Our own computer has to be one Admin named; a cloud address is refused.
    await account.getByLabel("Address (https only)").fill("https://ollama.com./v1");
    await account.getByLabel("Runs on").selectOption("own");
    await account.getByRole("textbox", { name: /^Reason/ }).fill(reason);
    await account.getByRole("button", { name: "Save Test AI (CI only)" }).click();
    await expect(account.getByText(/can't be marked as our own computer/)).toBeVisible();
    await runsOn("own");
    await page.reload();
    await page.getByRole("link", { name: "Settings, AI jobs" }).click();
    await expect(page).toHaveURL(/settings#ai-jobs$/);
    const group = page.locator("details", { has: page.getByRole("heading", { name: "AI jobs", exact: true }) });
    if (!(await group.getByLabel("Ad writer").isVisible())) await group.locator("summary").click();
    await group.getByLabel("Ad writer").selectOption({ label: "Our own computers only" });
    const row = group.getByRole("listitem").filter({ has: page.getByLabel("Ad writer") });
    await row.getByRole("textbox", { name: /^Reason/ }).fill(reason);
    await row.getByRole("button", { name: "Save" }).click();
    await expect(group.getByRole("status")).toBeVisible();
    await checkA11y(page, "AI jobs settings");
    const [saved] = await sql<{ value: string }>("select value from horsegpt.system_settings where key = 'ai_use_ads'");
    expect(saved.value).toBe("own");
    const [log] = await sql<{ n: number }>("select count(*)::int n from horsegpt.audit_log where actor = $1 and reason = $2", [user.id, reason]);
    expect(log.n).toBe(1);
  } finally {
    await sql(`update horsegpt.system_settings set value = '"own_first"'::jsonb where key = 'ai_use_ads'`);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
