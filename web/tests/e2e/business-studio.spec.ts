import { expect, test, type Page, type Route } from "@playwright/test";
import { look, rpc, sendForm, shop, type Shop } from "./business-seed";
import { another, follow } from "./social-seed";
import { pageAlert, sql } from "./helpers";

// Each story walks several screens as two or three people.
test.setTimeout(120_000);

test("an offer goes from the studio to a member's phone to the counter, once", async ({ page, browser }) => {
  const me = await shop(page, "studio"), buyer = await another(browser, "buyer");
  await buyer.page.setViewportSize(page.viewportSize()!);
  await page.goto(`/business/studio/offers?page=${me.pageId}`);
  await look(page, "studio-offers-empty");
  await page.getByLabel("What it is").fill("Ten percent off a trim");
  await page.getByLabel("Percent off", { exact: true }).last().fill("10");
  await page.getByLabel("Code", { exact: true }).fill("TRIM10");
  await sendForm(page, "Start this offer", /Saved|Started|running/i);
  await look(page, "studio-offers");
  await buyer.page.goto(`/profiles/${me.slug}`);
  await sendForm(buyer.page, "Save this offer", "Show this when you pay");
  const [{ pass }] = await sql<{ pass: string }>("select pass from horsegpt.page_offer_uses where user_id = $1", [buyer.id]);
  await expect(buyer.page.getByText(pass).first()).toBeVisible();
  await look(buyer.page, "studio-page-offer");
  await page.goto(`/business/studio/counter?page=${me.pageId}`);
  await page.getByLabel("The six letters on their phone").fill(pass.toLowerCase());
  await sendForm(page, "Check and mark used", /Ten percent off a trim|used/i);
  await look(page, "studio-counter");
  await page.getByLabel("The six letters on their phone").fill(pass);
  await page.getByRole("button", { name: "Check and mark used" }).click();
  await expect(pageAlert(page).first()).toContainText("already been used");
  await buyer.close();
});

test("a member's question is answered, shown on the page, and a printed code opens it", async ({ page, browser }) => {
  const me = await shop(page, "answers"), asker = await another(browser, "asker");
  await asker.page.setViewportSize(page.viewportSize()!);
  await asker.page.goto(`/profiles/${me.slug}`);
  await asker.page.getByText(/^Ask .* a question$/).click();
  await asker.page.getByLabel("Your question").fill("Are you open on Sunday?");
  await sendForm(asker.page, "Send question", /Sent|Asked/i);
  await page.goto(`/business/studio/questions?page=${me.pageId}`);
  await page.getByRole("textbox").first().fill("Yes, from noon to five.");
  await page.getByLabel(/Show this on my page/).check();
  await sendForm(page, "Send answer", "Shown on your page");
  await look(page, "studio-questions");
  await asker.page.reload();
  await expect(asker.page.getByText("Yes, from noon to five.").first()).toBeVisible();
  await page.goto(`/business/studio/kits?page=${me.pageId}`);
  await page.getByLabel("Which kit").selectOption("circuit");
  await page.getByLabel("Big words").fill("Trims every Tuesday");
  await page.getByLabel("Small words").fill("Scan to see our page");
  await page.getByRole("button", { name: "Make this kit" }).click();
  await expect(page.getByRole("link", { name: "Open to print" })).toBeVisible();
  await look(page, "studio-kits");
  await page.getByRole("link", { name: "Open to print" }).click();
  await expect(page.getByText("Trims every Tuesday").first()).toBeVisible();
  await look(page, "studio-kit-print");
  const [{ code }] = await sql<{ code: string }>("select code from horsegpt.studio_promo_kits where business_id = $1", [me.pageId]);
  await asker.page.goto(`/q/${code}`);
  await expect(asker.page).toHaveURL(new RegExp(`/profiles/${me.slug}`));
  await page.goto("/business/studio");
  await expect(page.getByText("Code scans, all time")).toBeVisible();
  await look(page, "studio-home");
  await asker.close();
});

test("the contact list: add, note, bring in a file, join two, and message followers", async ({ page, browser }) => {
  const me = await shop(page, "crm"), fan = await another(browser, "fan");
  await follow(fan.id, me.pageId, "profile");
  await page.goto(`/crm?page=${me.pageId}`);
  await look(page, "crm-empty");
  await page.goto(`/crm/new?page=${me.pageId}`);
  await page.getByLabel("Name").fill("Sam Sample");
  await page.getByLabel("Phone").fill("555 010 0100");
  await page.getByLabel("Tags").fill("boarding, lessons");
  await look(page, "crm-new");
  await page.getByRole("button", { name: "Add to my list" }).click();
  await expect(page).toHaveURL(/\/crm\/person\//);
  const person = page.url();
  await page.getByLabel("What it was").selectOption("call");
  await page.getByLabel("What happened").fill("Wants a stall in June.");
  await sendForm(page, "Add note", /Saved|Added|noted/i);
  await expect(page.getByText("Wants a stall in June.").first()).toBeVisible();
  await page.goto(`/crm/import?page=${me.pageId}`);
  await page.getByLabel("Or paste your rows here").fill("name,phone,email\nSample Two,555 010 0102,two@example.test\nSam S,,sam@example.test");
  await expect(page.getByText(/Rows found: 2/)).toBeVisible();
  await look(page, "crm-import");
  await sendForm(page, "Bring them in", /2/);
  await page.goto(person);
  await page.getByText("Same person twice?").click();
  await page.getByLabel("The other one").selectOption({ label: "Sam S, sam@example.test" });
  await page.getByRole("button", { name: "Make them one" }).click();
  await expect(page.getByText("sam@example.test").first()).toBeVisible();
  await look(page, "crm-person");
  await page.getByText("Take off the list", { exact: true }).click();
  await page.getByRole("button", { name: "Take them off" }).click();
  await expect(page).toHaveURL(/\/crm\?page=/);
  await page.getByRole("link", { name: "Taken off the list" }).click();
  await expect(page.getByRole("heading", { name: "Sam Sample" })).toBeVisible();
  await look(page, "crm-taken-off");
  await page.goto(person);
  await look(page, "crm-person-off");
  await sendForm(page, "Put them back", "Their details");
  await page.goto(`/crm/message?page=${me.pageId}`);
  await page.getByLabel("Title").fill("Open barn on Saturday");
  await page.getByLabel("Your message").fill("Come see the new stalls from noon.");
  await sendForm(page, "Send to my followers", /Sent/i);
  await look(page, "crm-message");
  await expect.poll(async () => (await sql("select 1 from horsegpt.notifications where user_id = $1 and title like '%Open barn on Saturday'", [fan.id])).length).toBe(1);
  await page.goto(`/crm?page=${me.pageId}`);
  await look(page, "crm-home");
  const file = await page.request.get(`/crm/file?page=${me.pageId}`);
  expect(await file.text()).toContain("Sample Two");
  expect((await fan.page.request.get(`/crm/file?page=${me.pageId}`)).status()).not.toBe(200);
  await fan.close();
});

/** Starts an offer the way the studio does. */
const offerOf = (me: Shop, p: object) => rpc(me.id, `horsegpt.offer_save('${me.pageId}', null, $1)`, [JSON.stringify(p)]);
/** A page with one printed kit, and its open change box. */
async function kitBox(page: Page, me: Shop, offer: string | null) {
  const kit = await rpc(me.id, `horsegpt.kit_save('${me.pageId}', null, 'circuit', 'Trims every Tuesday', null, $1)`, [offer]);
  if (offer) await rpc(me.id, "horsegpt.offer_status($1, 'paused')", [offer]);
  await page.goto(`/business/studio/kits?page=${me.pageId}`);
  await page.getByText("Change it", { exact: true }).click();
  const box = page.locator("details").filter({ hasText: "Change it" });
  await box.getByLabel("Big words").fill("Trims every Friday");
  return { box, row: async () => (await sql<{ headline: string; offer_id: string | null }>("select headline, offer_id from horsegpt.studio_promo_kits where id = $1", [kit]))[0] };
}

test("changing a kit's words leaves its paused offer on it", async ({ page }) => {
  const me = await shop(page, "kitkeep"), offer = await offerOf(me, { title: "Free first look", kind: "free", code: "LOOK1" }), { box, row } = await kitBox(page, me, offer);
  await box.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await row())?.headline).toBe("Trims every Friday");
  expect((await row())?.offer_id).toBe(offer);
});

test("a form sent with no signal says so and keeps the words typed", async ({ page }) => {
  const me = await shop(page, "kitlost"), { box, row } = await kitBox(page, me, null);
  const stop = (r: Route) => (r.request().method() === "POST" ? r.abort() : r.continue());
  await page.route("**/*", stop);
  await box.getByRole("button", { name: "Save changes" }).click();
  await expect(pageAlert(page).first()).toContainText(/try again/i);
  await expect(box.getByLabel("Big words")).toHaveValue("Trims every Friday");
  await page.unroute("**/*", stop);
  await box.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await row())?.headline).toBe("Trims every Friday");
});

test("an offer each person may use twice can be saved again after the first use", async ({ page, browser }) => {
  const me = await shop(page, "twice"), fan = await another(browser, "twicefan"), offer = await offerOf(me, { title: "Two free baths", kind: "free", code: "BATH2", per_person: 2 });
  await fan.page.goto(`/profiles/${me.slug}`);
  await sendForm(fan.page, "Save this offer", "Show this when you pay");
  await sql("update horsegpt.page_offer_uses set used_at = now() where offer_id = $1", [offer]);
  await fan.page.reload();
  await fan.page.getByRole("button", { name: "Save it again" }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.page_offer_uses where offer_id = $1", [offer])).length).toBe(2);
  await fan.close();
});
