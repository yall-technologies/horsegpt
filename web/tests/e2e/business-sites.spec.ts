import { expect, test, type Page } from "@playwright/test";
import { readHtml } from "../../src/features/yallsify/domain/read-html";
import { look, sendForm, shop } from "./business-seed";
import { pageAlert, sql } from "./helpers";
import { another, tag } from "./social-seed";

// Each story walks several screens as two or three people.
test.setTimeout(120_000);

test("a ranch website is started, filled in, opened, and a visitor without an account writes to it", async ({ page, browser }) => {
  const me = await shop(page, "ranch"), slug = `oak-${tag()}`;
  await page.goto("/sites");
  await look(page, "sites-start");
  await page.getByLabel("Address").fill("No Spaces Please");
  await page.getByRole("button", { name: "Start my website" }).click();
  await expect(pageAlert(page).first()).toContainText("Check the address");
  await page.getByLabel("Address").fill(slug);
  await page.getByRole("button", { name: "Start my website" }).click();
  await expect(page).toHaveURL(new RegExp(`/sites/${slug}/edit`));
  await page.getByLabel("One line under the name").fill("Boarding and lessons for all ages");
  await page.getByRole("button", { name: "Add a part" }).click();
  await page.getByLabel("Heading of part 1").fill("About us");
  await page.getByLabel("Words of part 1").fill("We board horses and teach beginners.");
  await sendForm(page, "Save my website", "Saved.");
  await look(page, "sites-edit");
  const visitor = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await visitor.goto(`/sites/${slug}`);
  await expect(visitor.getByText("We board horses")).toHaveCount(0);
  await page.getByRole("button", { name: "Open my website" }).click();
  await expect(page.getByRole("heading", { name: "Open to everybody" })).toBeVisible();
  await page.goto(`/sites/${slug}/news`);
  await page.getByLabel("Headline").first().fill("Two stalls open");
  await page.getByLabel("The news").first().fill("Call us to look around.");
  await sendForm(page, "Post it", /Saved\. It shows/);
  await look(page, "sites-news");

  await visitor.goto(`/sites/${slug}`);
  await expect(visitor.getByRole("heading", { level: 1, name: me.name })).toBeVisible();
  await expect(visitor.getByText("We board horses and teach beginners.")).toBeVisible();
  await expect(visitor.getByText("Two stalls open")).toBeVisible();
  // At a ranch's own web address "/" is the ranch's website, so this link names HorseGPT in full.
  await expect(visitor.getByRole("link", { name: "Made with HorseGPT" })).toHaveAttribute("href", "https://horsegpt.com");
  await visitor.getByLabel("Your name").fill("Sample Visitor");
  await visitor.getByRole("textbox", { name: "Message" }).fill("Is a stall open in June?");
  await visitor.getByRole("button", { name: "Send message" }).click();
  await expect(pageAlert(visitor).first()).toContainText("Add a phone number or an email");
  await visitor.getByLabel("Phone").fill("555 010 0100");
  await sendForm(visitor, "Send message", "Sent. They'll get back to you.");
  await look(visitor, "sites-public");

  await page.goto(`/sites/${slug}/messages`);
  await expect(page.getByText("Is a stall open in June?")).toBeVisible();
  await look(page, "sites-messages");
  await sendForm(page, "Keep", "Open the contact list");
  await page.goto(`/crm?page=${me.pageId}`);
  await expect(page.getByText("Sample Visitor")).toBeVisible();
  await page.goto(`/sites/${slug}/numbers`);
  await look(page, "sites-numbers");
  await page.goto(`/sites/${slug}/edit`);
  await page.getByRole("button", { name: "Take it down" }).click();
  await expect(page.getByRole("heading", { name: "Not open to visitors" })).toBeVisible();
  await visitor.goto(`/sites/${slug}`);
  await expect(visitor.getByText("We board horses")).toHaveCount(0);
  await visitor.context().close();
});

test("an old website inside a private network is refused, and the own address box follows its switch", async ({ page }) => {
  const me = await shop(page, "import"), slug = `old-${tag()}`;
  await sql("insert into horsegpt.yallsify_sites (owner_id, page_id, slug, title) values ($1, $2, $3, 'Sample Ranch')", [me.id, me.pageId, slug]);
  await page.goto(`/sites/${slug}/edit`);
  await expect(page.getByRole("heading", { name: "Your own web address" })).toHaveCount(0);
  await page.getByText("Bring in my old website").click();
  await page.getByLabel("Address of your old website").fill("https://127.0.0.1/secret");
  await page.getByLabel("This is my website and I may use its words").check();
  await page.getByRole("button", { name: "Read this page" }).click();
  await expect(pageAlert(page).filter({ hasText: "private network" })).toBeVisible();
  await look(page, "sites-import-refused");
});

test("under 18, a ranch website asks for a parent instead of taking the question or the message", async ({ page, browser }) => {
  const me = await shop(page, "young"), teen = await another(browser, "youngrider"), slug = `stud-${tag()}`;
  await teen.page.setViewportSize(page.viewportSize()!);
  await sql(`begin; set local session_replication_role = replica; update horsegpt.accounts set adult_on = (current_date + interval '3 years')::date, is_18_plus = false, age_group = '13_17' where user_id = '${teen.id}'; commit`);
  const [site] = await sql<{ id: string }>("insert into horsegpt.yallsify_sites (owner_id, page_id, slug, title, published, stallion_uuid) values ($1, $2, $3, 'Sample Ranch', true, gen_random_uuid()) returning id", [me.id, me.pageId, slug]);
  const t = teen.page;
  await t.goto(`/sites/${slug}`);
  await t.getByLabel("Your question").fill("What is the stud fee?");
  await t.getByRole("button", { name: "Send question" }).click();
  await expect(pageAlert(t).first()).toContainText("Ask your parent to send this question for you.");
  await t.getByLabel("Your name").fill("Sample Rider");
  await t.getByLabel("Phone").fill("555 010 0100");
  await t.getByRole("textbox", { name: "Message" }).fill("Can I come and see him?");
  await t.getByRole("button", { name: "Send message" }).click();
  await expect(t.getByText("Ask your parent to write this message for you.")).toBeVisible();
  await look(t, "sites-under-18");
  expect(await sql("select 1 from horsegpt.yallsify_questions where site_id = $1 union all select 1 from horsegpt.site_leads where site_id = $1", [site.id])).toHaveLength(0);
  // A grown member's question still goes through.
  await page.goto(`/sites/${slug}`);
  await expect(page.getByText("If you’re under 18, ask your parent").first()).toBeVisible();
  await page.getByLabel("Your question").fill("Does he ship?");
  await sendForm(page, "Send question", "Your question was sent to the ranch.");
  await teen.close();
});

const OLD_PAGE = `<html><body><h1>Sample Oak Farm</h1><p>Boarding since 1998.</p><h2>Lessons</h2><p>Beginners welcome.</p>
<footer><a data-href="tel:9990000000" href='tel:555%20010%200100'>Call</a><a href="mailto:barn@example.com?subject=Hi">Write</a></footer></body></html>`;
/** The tests can't reach the internet, so the box is handed what the reader makes of a made-up page. Everything after that is real. */
async function oldPageAnswers(page: Page) {
  const found = JSON.stringify({ ok: true, from: "old.example.com", page: readHtml(OLD_PAGE, 12) });
  await page.route("**/sites/*/edit*", async (route) => {
    if (route.request().method() !== "POST" || !route.request().postData()?.includes("127.0.0.1")) return route.continue();
    const reply = await route.fetch(), body = await reply.text();
    await route.fulfill({ response: reply, body: body.replace(/\{"ok":false,"message":"[^"]*private network[^"]*"\}/, () => found) });
  });
}

test("words, phone and email of an old website come in only with their own tick", async ({ page }) => {
  const me = await shop(page, "bring"), slug = `bring-${tag()}`;
  await sql("insert into horsegpt.yallsify_sites (owner_id, page_id, slug, title) values ($1, $2, $3, 'Sample Ranch')", [me.id, me.pageId, slug]);
  const row = async () => (await sql<{ phone: string | null; email: string | null; titles: string[] }>("select phone, email, array(select b ->> 'title' from jsonb_array_elements(blocks) b) as titles from horsegpt.yallsify_sites where slug = $1", [slug]))[0];
  await oldPageAnswers(page);
  const read = async () => {
    await page.goto(`/sites/${slug}/edit`);
    await page.getByText("Bring in my old website").click();
    await page.getByLabel("Address of your old website").fill("https://127.0.0.1/");
    await page.getByLabel("This is my website and I may use its words").check();
    await page.getByRole("button", { name: "Read this page" }).click();
    await expect(page.getByText("2 parts found on old.example.com")).toBeVisible();
  };
  await read();
  const phone = page.getByLabel("Show this phone number on my website: 555 010 0100"), email = page.getByLabel("Show this email on my website: barn@example.com");
  await expect(phone).not.toBeChecked();
  await expect(email).not.toBeChecked();
  await look(page, "sites-import-found");
  await page.getByRole("checkbox", { name: "Lessons" }).uncheck();
  await page.getByRole("button", { name: "Add the ticked parts" }).click();
  await expect(page).toHaveURL(/brought=/);
  await expect.poll(async () => (await row()).titles).toEqual(["Sample Oak Farm"]);
  expect(await row()).toMatchObject({ phone: null, email: null });
  await read();
  await phone.check();
  await page.getByRole("checkbox", { name: "Sample Oak Farm" }).uncheck();
  await page.getByRole("button", { name: "Add the ticked parts" }).click();
  await expect(page).toHaveURL(/brought=/);
  await expect.poll(async () => (await row()).titles).toEqual(["Sample Oak Farm", "Lessons"]);
  expect(await row()).toMatchObject({ phone: "555 010 0100", email: null });
});
