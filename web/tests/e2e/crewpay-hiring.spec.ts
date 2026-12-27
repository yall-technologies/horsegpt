import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { another, look, newBarn, newMember, newWorker, openBox, unfold } from "./crewpay-helpers";

// CrewPay: hiring, papers, housing and working students. Runs against a local Supabase with every migration.

test("hire somebody without an account: interview, reference, offer, on the crew", async ({ page }) => {
  const me = await newMember(page, "crewhire");
  await page.goto("/crew/hiring");
  await expect(page.getByRole("heading", { name: "Nobody has asked for a job yet" })).toBeVisible();
  await look(page, "crew-hiring-empty");
  const add = await unfold(page, "Add somebody");
  await add.getByLabel("Name").fill("Sample Dana Groom");
  await add.getByLabel("Job they want").fill("Barn hand");
  await add.getByLabel("Phone").fill("555-0134");
  await add.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "Sample Dana Groom" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Dana Groom" })).toBeVisible();

  const meet = await unfold(page, "Set an interview");
  await meet.getByLabel("Day").fill("2030-05-06");
  await meet.getByLabel("Time").fill("14:30");
  await meet.getByLabel("Where").fill("Main barn office");
  await meet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Mon, May 6.* at 2:30/)).toBeVisible();

  const cancel = await unfold(page, "Move or cancel it");
  await cancel.getByLabel("Time").fill("");
  await cancel.getByRole("button", { name: "Save" }).click();
  await expect(cancel.getByRole("alert")).toHaveText("Pick the day and the time.");

  const move = await unfold(page, "Move them along");
  await move.getByLabel("Stage").selectOption("references");
  await move.getByRole("button", { name: "Move" }).click();
  await expect(page.locator("main").getByText("Checking references", { exact: true }).first()).toBeVisible();

  const ref = await unfold(page, "Add a reference");
  await ref.getByLabel("Who to call").fill("Sample Old Boss");
  await ref.getByLabel("Phone").fill("555-0177");
  await ref.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Not called yet")).toBeVisible();
  const call = await unfold(page, "Change, or write down the call");
  await call.getByLabel("Day you called").fill("2026-12-20");
  await call.getByLabel("Would they hire them again?").selectOption("yes");
  await call.getByLabel("What they said").fill("On time every day.");
  await call.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Would hire them again: yes")).toBeVisible();

  const offer = await unfold(page, "Write an offer");
  await expect(offer.getByLabel("Job", { exact: true })).toHaveValue("Barn hand");
  await offer.getByLabel("Pay ($)").fill("18.50");
  await offer.getByLabel("Hours a week").fill("30");
  await offer.getByRole("button", { name: "Save the offer" }).click();
  await expect(page.getByText("They have no account here.")).toBeVisible();
  await page.getByRole("button", { name: "I made them this offer" }).click();
  await look(page, "crew-hiring-person");
  await page.getByRole("button", { name: "They said yes" }).click();
  await page.getByRole("button", { name: "Put them on your crew" }).click();
  await expect(page).toHaveURL(/\/crew\/people\//);
  await expect(page.getByRole("heading", { level: 1, name: "Sample Dana Groom" })).toBeVisible();
  const [w] = await sql<{ worker_type: string; pay_by: string; rate_cents: string }>(`select worker_type, pay_by, rate_cents from horsegpt.money_crew where created_by = $1`, [me]);
  expect([w.worker_type, w.pay_by, Number(w.rate_cents)]).toEqual(["employee", "hour", 1850]);
  await page.goto("/crew/hiring");
  await expect((await unfold(page, "Hired")).getByRole("link", { name: "Sample Dana Groom" })).toBeVisible();
});

test("hire a member who answered a job post: they read the offer and say yes", async ({ page, browser }) => {
  const me = await newMember(page, "crewpost"), barn = await newBarn(me, "Sample Offer Barn"), dee = await another(browser, "crewask");
  const [job] = await sql<{ id: string }>(`insert into horsegpt.job_posts (poster_id, title, kind, description) values ($1, 'Morning feeder', 'part_time', 'Feed and turn out every morning before eight.') returning id`, [me]);
  await sql(`insert into horsegpt.job_contacts (job_id, user_id) values ($1, $2)`, [job.id, dee.id]);
  await page.goto(`/crew/hiring?book=b-${barn}`);
  const from = await unfold(page, "Bring in people from your job post");
  await from.getByRole("button", { name: "Bring them in" }).click();
  await page.getByRole("link", { name: /Casey/ }).click();
  const offer = await unfold(page, "Write an offer");
  await offer.getByLabel("Pay ($)").fill("20");
  await offer.getByLabel("Anything else they should know").fill("Boots needed.");
  await offer.getByRole("button", { name: "Save the offer" }).click();
  await expect(page.getByRole("button", { name: "Send the offer" })).toBeVisible();
  await dee.page.goto("/crew/mine");
  await expect(dee.page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();
  await look(dee.page, "crew-mine-empty");
  await page.getByRole("button", { name: "Send the offer" }).click();
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  await expect(page.getByRole("button", { name: "They said yes" })).toHaveCount(0);
  await dee.page.reload();
  await expect(dee.page.getByText("Sample Offer Barn")).toBeVisible();
  await expect(dee.page.getByText("Boots needed.")).toBeVisible();
  await look(dee.page, "crew-mine-offer");
  await dee.page.getByLabel("Anything to say with your answer?").fill("Can start Monday.");
  await dee.page.getByRole("button", { name: "Say yes" }).click();
  await expect.poll(async () => (await sql<{ status: string }>(`select status from horsegpt.crew_offers where title = 'Morning feeder' and applicant_id in (select id from horsegpt.crew_applicants where user_id = $1)`, [dee.id]))[0].status).toBe("yes");
  await page.reload();
  await expect(page.getByText("Can start Monday.")).toBeVisible();
  await page.getByRole("button", { name: "Put them on your crew" }).click();
  await expect(page).toHaveURL(new RegExp(`/crew/people/.*book=b-${barn}`));
  await dee.page.goto(page.url());
  await expect(dee.page.getByText(/404|not found|isn.t here|can.t find/i).first()).toBeVisible();
  await dee.close();
});

test("papers, housing and a working student on one person's page", async ({ page, browser }) => {
  const me = await newMember(page, "crewfile"), barn = await newBarn(me, "Sample Student Barn"), sam = await another(browser, "crewstu");
  const id = await newWorker(me, { name: "Sample Sam Student", barn, user: sam.id }), at = `?book=b-${barn}`;
  await page.goto(`/crew/people/${id}${at}`);
  const terms = await unfold(page, "Start day, emergency contact and rules");
  await terms.getByLabel("First day of work").fill("2026-06-01");
  await terms.getByLabel("Emergency contact").fill("Sample Aunt Jo");
  await terms.getByLabel("Emergency phone").fill("555-0199");
  await terms.getByLabel("Working student").check();
  await terms.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Working student agreement" })).toBeVisible();
  await expect(page.getByText("Liability waiver")).toBeVisible();

  const w4 = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "W-4, tax withholding" }) });
  await openBox(w4.locator("details"));
  await w4.getByLabel("Where you keep it").fill("Office drawer");
  await w4.getByRole("button", { name: "Save" }).click();
  await expect(w4.getByText("On file", { exact: true })).toBeVisible();
  await expect(w4.getByText("Office drawer")).toBeVisible();

  const write = await unfold(page, "Write an agreement");
  await write.getByLabel("Hours of work a week").fill("20");
  await write.getByLabel("Lessons a week").fill("2");
  await write.getByLabel("What they do").fill("Muck six stalls.");
  await write.getByLabel("What they get").fill("Two lessons a week.");
  await write.getByRole("button", { name: "Save agreement" }).click();
  await page.getByRole("button", { name: "Send it to them" }).click();
  await expect(page.getByText("Waiting for their yes")).toBeVisible();
  await sam.page.goto("/crew/mine");
  await expect(sam.page.getByText("Muck six stalls.")).toBeVisible();
  await sam.page.getByLabel("Type your name to agree").fill("Sample Sam Student");
  await sam.page.getByRole("button", { name: "I agree" }).click();
  await expect(sam.page.getByText(/Signed by Sample Sam Student/)).toBeVisible();

  const young = await unfold(page, "Start day, emergency contact and rules");
  await young.getByLabel("Under 18").check();
  await young.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Proof of age" })).toBeVisible();

  const less = await unfold(page, "Add lessons");
  await less.getByLabel("How many lessons").fill("3");
  await less.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("3 lessons", { exact: true })).toBeVisible();
  await expect(page.getByText("Signed by Sample Sam Student")).toBeVisible();
  await look(page, "crew-person");

  await page.goto(`/crew/housing${at}`);
  const place = await unfold(page, "Add a place");
  await place.getByLabel(/^Name/).fill("Bunkhouse");
  await place.getByLabel(/sleeps/i).fill("2");
  await place.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/2 beds free/)).toBeVisible();
  const inn = await unfold(page, "Somebody moves in");
  await inn.getByRole("combobox").selectOption({ label: "Sample Sam Student" });
  await inn.getByLabel("They pay a month ($)").fill("150");
  await inn.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/1 bed free/)).toBeVisible();
  await expect(page.getByText(/\$150 a month/)).toBeVisible();
  await look(page, "crew-housing");
  await page.goto(`/crew/papers${at}`);
  await expect(page.getByRole("listitem").filter({ hasText: "I-9, allowed to work in the U.S." }).last()).toContainText("Not on file");
  await expect(page.getByText("W-4, tax withholding")).toHaveCount(0);
  await look(page, "crew-papers");
  await sam.page.reload();
  await expect(sam.page.getByText("Bunkhouse")).toBeVisible();
  await expect(sam.page.getByText("3 lessons left to take")).toBeVisible();
  await look(sam.page, "crew-mine-student");
  await sam.close();
});
