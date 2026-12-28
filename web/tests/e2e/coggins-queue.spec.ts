import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A Coggins that waited in the reading queue: the member checks what was read, and the horse shows it paper by paper.
// The reading itself is put in with the queue's own database doors, so no AI is needed here.
const lines = (l: { date: string | null; result: string | null; until: string | null }) => [
  { grp: "dates", field: "care.test_date", label: "Test date", value: l.date, unknown: !l.date },
  { grp: "care", field: "care.result", label: "Result", value: l.result, unknown: !l.result },
  { grp: "dates", field: "care.expires_on", label: "Good until (12 months after the test)", value: l.until, unknown: !l.until },
  { grp: "care", field: "care.lab", label: "Lab", value: "TEST Lab" },
];

/** One paper of this member's, read and waiting for the check. */
async function waitingPaper(email: string, name: string, read: ReturnType<typeof lines>) {
  const id = randomUUID();
  await sql(`insert into horsegpt.uploads (id, owner_id, file_path, mime_type, size_bytes, file_sha256, file_name, status)
    select $1::uuid, u.id, u.id || '/' || $1 || '.pdf', 'application/pdf', 1000, encode(sha256($1::text::bytea), 'hex'), $3, 'reading' from auth.users u where u.email = $2`, [id, email, name]);
  const [job] = await sql<{ id: string }>(`insert into horsegpt.extraction_jobs (upload_id, owner_id, status, attempts, started_at)
    select id, owner_id, 'running', 1, now() from horsegpt.uploads where id = $1 returning id`, [id]);
  await sql(`select horsegpt.extraction_complete($1, $2::jsonb)`,
    [job.id, JSON.stringify({ kind: "coggins", model: "test", ms: 1, fields: read })]);
  return id;
}

async function savePaper(page: Page, id: string, horse: string) {
  await page.goto(`/uploads/${id}`);
  await page.getByLabel("Which horse are these papers for?").selectOption({ label: horse });
  await page.getByRole("button", { name: /^Save \d+ lines$/ }).click();
}

test("a waiting Coggins: a positive warns, saving makes the record and reminder, and two years never mix", async ({ page }) => {
  const email = await signUpMember(page, "cogqueue");
  const name = "TEST Queue Bay";
  const [horse] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'mare' from auth.users where email = $1 returning id`, [email, name]);
  // This year's paper goes on first, last year's after it.
  const now = await waitingPaper(email, "this-year.pdf", lines({ date: "2026-11-02", result: null, until: "2027-11-02" }));
  const old = await waitingPaper(email, "last-year.pdf", lines({ date: "2025-11-02", result: "negative", until: "2026-11-02" }));

  await page.goto(`/uploads/${now}`);
  await expect(page.getByRole("heading", { name: "Check what I read" })).toBeVisible();
  await expect(page.getByLabel("Test date")).toHaveValue("2026-11-02");
  await expect(page.getByLabel("Good until (12 months after the test)")).toHaveValue("2027-11-02");
  const result = page.getByLabel("Result", { exact: true });
  await expect(page.getByText("Couldn't read it")).toBeVisible();
  const warning = page.getByText(/reads POSITIVE\. Call your vet now/);
  await expect(async () => { await result.fill("Positive"); await expect(warning).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 15_000 });
  await checkA11y(page, "reading queue");
  await result.fill("");
  await expect(warning).toHaveCount(0);

  await savePaper(page, now, name);
  await expect(page).toHaveURL(new RegExp(`/horses/a-${horse.id}`), { timeout: 20_000 });
  await savePaper(page, old, name);
  await expect(page).toHaveURL(new RegExp(`/horses/a-${horse.id}`), { timeout: 20_000 });
  const papers = page.locator("#from-papers > ul").first().locator("> li");
  await expect(papers).toHaveCount(2, { timeout: 20_000 });
  await expect(papers.nth(0)).toContainText("Coggins tested 2026-11-02");
  await expect(papers.nth(0)).toContainText("The result couldn't be read on this paper");
  await expect(papers.nth(0)).not.toContainText("negative");
  await expect(papers.nth(1)).toContainText("Coggins tested 2025-11-02");
  await expect(papers.nth(1)).toContainText("negative");
  await expect(page.getByText("No Coggins record or reminder")).toHaveCount(0);
  await checkA11y(page, "a horse's papers");

  const care = await sql(`select occurred_on::text as tested, expires_on::text as until, next_due_on::text as due from horsegpt.care_records where animal_id = $1 and kind = 'coggins' order by 1`, [horse.id]);
  expect(care).toEqual([{ tested: "2025-11-02", until: "2026-11-02", due: "2026-11-02" }, { tested: "2026-11-02", until: "2027-11-02", due: "2027-11-02" }]);
});

test("a Coggins with no test date is saved, and the member is told that no reminder was made", async ({ page }) => {
  const email = await signUpMember(page, "cognodate");
  await sql(`insert into horsegpt.animals (owner_id, name, sex) select id, 'TEST No Date', 'mare' from auth.users where email = $1`, [email]);
  const id = await waitingPaper(email, "no-date.pdf", lines({ date: null, result: "negative", until: null }));
  await savePaper(page, id, "TEST No Date");
  const paper = page.locator("#from-papers > ul").first();
  await expect(paper).toContainText("Coggins, test date not read", { timeout: 20_000 });
  await expect(paper).toContainText("No Coggins record or reminder goes with this paper yet");
  await expect(paper.getByRole("link", { name: "Scan a Coggins" })).toHaveAttribute("href", /\/health\/coggins\?horse=/);
});

test("two papers of one test day: a better photo fills the result in, and one that disagrees is left to the member", async ({ page }) => {
  const email = await signUpMember(page, "cogsameday");
  const name = "TEST Same Day";
  const [horse] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'mare' from auth.users where email = $1 returning id`, [email, name]);
  const paper = (file: string, result: string | null) => waitingPaper(email, file, lines({ date: "2026-11-02", result, until: "2027-11-02" }));
  const save = async (file: string, result: string | null) => {
    await savePaper(page, await paper(file, result), name);
    await expect(page).toHaveURL(new RegExp(`/horses/a-${horse.id}`), { timeout: 20_000 });
  };
  const kept = () => sql(`select details->>'result' as result, details->>'lab' as lab from horsegpt.care_records where animal_id = $1 and kind = 'coggins'`, [horse.id]);
  await save("blurry.pdf", null);
  expect(await kept()).toEqual([{ result: null, lab: "TEST Lab" }]);
  await save("clear.pdf", "Non reactive");
  expect(await kept()).toEqual([{ result: "negative", lab: "TEST Lab" }]);
  await save("other.pdf", "Positive");
  expect(await kept()).toEqual([{ result: "negative", lab: "TEST Lab" }]);

  const other = page.locator("#from-papers > ul").first().locator("> li").filter({ hasText: "other.pdf" });
  await expect(other).toContainText("Your Coggins record for this day says negative", { timeout: 20_000 });
  const use = page.getByRole("button", { name: "Use this paper's result" });
  await expect(use).toHaveCount(1);
  await checkA11y(page, "papers that disagree");
  await use.click();
  await expect(other).not.toContainText("Your Coggins record for this day says", { timeout: 20_000 });
  expect(await kept()).toEqual([{ result: "positive", lab: "TEST Lab" }]);
  await expect(page.getByText("Your Coggins record for this day says POSITIVE")).toBeVisible();
});

test("a doubtful result is never saved as negative: the member sees the paper's words, and typing them is no result either", async ({ page }) => {
  const email = await signUpMember(page, "cogdoubt");
  const name = "TEST Doubt";
  const [horse] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'mare' from auth.users where email = $1 returning id`, [email, name]);
  const read = lines({ date: "2026-11-02", result: null, until: "2027-11-02" }).map((l) => (l.field === "care.result" ? { ...l, quote: "Preliminary negative" } : l));
  const id = await waitingPaper(email, "doubt.pdf", read);
  await page.goto(`/uploads/${id}`);
  await expect(page.getByText("Preliminary negative")).toBeVisible();
  const result = page.getByLabel("Result", { exact: true });
  const hint = page.getByText("That isn't a plain negative or positive");
  await expect(async () => { await result.fill("Unconfirmed negative"); await expect(hint).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 15_000 });
  await checkA11y(page, "a doubtful result");
  await page.getByLabel("Which horse are these papers for?").selectOption({ label: name });
  await page.getByRole("button", { name: /^Save \d+ lines$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/horses/a-${horse.id}`), { timeout: 20_000 });
  expect(await sql(`select details->>'result' as result from horsegpt.care_records where animal_id = $1 and kind = 'coggins'`, [horse.id])).toEqual([{ result: null }]);
});
