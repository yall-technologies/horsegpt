import { expect, test } from "@playwright/test";
import { look, sendForm, shop } from "./business-seed";
import { pageAlert, sql } from "./helpers";
import { tag } from "./social-seed";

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
