import { expect, test } from "@playwright/test";
import { looksRight, inDays, newMember, newPro, type Pro } from "./directory-seed";

// The whole life of a job: a business sets up its page, a member asks for a price, says yes, the job is done, written up and reviewed.
test.describe.configure({ mode: "serial" });
let pro: Pro, client: Awaited<ReturnType<typeof newMember>>;
test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000);
  [pro, client] = [await newPro(browser, "farrier"), await newMember(browser, "client")];
});

test("a business sets up its page: taking clients, contact, hours, prices, papers and a travel day", async () => {
  test.setTimeout(90_000);
  const p = pro.page;
  await p.goto("/directory/pro");
  await p.getByRole("link", { name: pro.name }).click();
  await expect(p.getByRole("heading", { name: pro.name })).toBeVisible();
  await looksRight(p, "pro-home");
  await p.getByRole("link", { name: "My page", exact: true }).click();
  await expect(p.getByRole("heading", { name: "About your business" })).toBeVisible();
  await looksRight(p, "pro-page");

  const basics = p.getByRole("region", { name: "About your business" });
  await basics.getByText("Taking clients", { exact: true }).click();
  await basics.getByLabel("In business since").fill("2009");
  await basics.getByRole("button", { name: "Save", exact: true }).click();
  await expect(basics.getByText("Saved. It's on your page now.")).toBeVisible();

  const contact = p.getByRole("region", { name: "How to reach you" });
  await contact.getByLabel("Phone", { exact: false }).first().fill("555-010-0199");
  await contact.getByLabel("I travel to my clients").check();
  await contact.getByRole("button", { name: "Save", exact: true }).click();
  await expect(contact.getByText("How many miles do you travel?")).toBeVisible();
  await contact.getByLabel("How far, in miles").fill("60");
  await contact.getByRole("button", { name: "Save", exact: true }).click();
  await expect(contact.getByText("Saved. It's on your page now.")).toBeVisible();

  const hours = p.getByRole("region", { name: "Hours" });
  await hours.getByLabel("Mon", { exact: true }).check();
  await hours.getByLabel("Tue", { exact: true }).check();
  await hours.getByRole("button", { name: "Save hours" }).click();
  await expect(hours.getByText("Hours saved.")).toBeVisible();

  const services = p.getByRole("region", { name: "Services and prices" });
  await services.getByLabel("Service", { exact: true }).fill("Trim");
  await services.getByLabel("Price ($)").fill("50");
  await services.getByLabel("Up to ($)").fill("65");
  await services.getByRole("button", { name: "Add it" }).click();
  await expect(services.getByText("$50 to $65")).toBeVisible();

  const travel = p.getByRole("region", { name: "Travel days" });
  await travel.getByLabel("Day", { exact: true }).fill(inDays(9));
  await travel.getByLabel("Where").fill("Otherton");
  await travel.getByRole("button", { name: "Add it" }).click();
  await expect(travel.getByText(/Otherton/).first()).toBeVisible();

  const answers = p.getByRole("region", { name: "Saved answers" });
  await answers.getByLabel("Answers").fill("I bring my own stand.");
  await answers.getByRole("button", { name: "Save answers" }).click();
  await expect(answers.getByText("They show under each new request.")).toBeVisible();
});

test("a member finds the business, sees its facts and asks for a price", async () => {
  test.setTimeout(60_000);
  const c = client.page;
  await c.goto(`/directory?q=${encodeURIComponent(pro.name)}`);
  await looksRight(c, "find");
  await c.getByRole("link", { name: pro.name }).first().click();
  await expect(c.getByText("Taking clients").first()).toBeVisible();
  await expect(c.getByText("$50 to $65")).toBeVisible();
  await expect(c.getByRole("link", { name: "Call", exact: true })).toHaveAttribute("href", /^tel:/);
  await looksRight(c, "business");
  await c.getByRole("button", { name: "Save to my pros" }).click();
  await expect(c.getByRole("link", { name: "In my pros" })).toBeVisible();
  await c.getByRole("link", { name: "Ask for a quote" }).click();
  await expect(c.getByRole("heading", { name: "Ask for quotes" })).toBeVisible();
  await expect(c.getByText(pro.name)).toBeVisible();
  await looksRight(c, "ask");
  await c.getByLabel("What do you need?").fill("Reset two horses");
  await c.getByLabel("Town", { exact: true }).fill("Sampleton");
  await c.getByLabel("State", { exact: true }).selectOption("UT");
  await c.getByText(client.horse, { exact: true }).click();
  await c.getByRole("button", { name: "Send my request" }).click();
  await expect(c).toHaveURL(/\/directory\/asks\/[0-9a-f-]{36}$/);
  await expect(c.getByText("Nobody has answered yet.", { exact: false })).toBeVisible();
});

test("the business sends a quote with lines, and the member says yes", async () => {
  test.setTimeout(60_000);
  const p = pro.page, c = client.page;
  await p.goto(`/directory/pro/${pro.pageId}/asks`);
  await looksRight(p, "pro-asks");
  await p.getByRole("link", { name: "Reset two horses" }).click();
  await expect(p.getByText(client.horse)).toBeVisible();
  await p.getByRole("group", { name: "Add from your price list" }).getByRole("button", { name: "Trim" }).click();
  await p.getByLabel("How many").first().fill("2");
  await p.getByRole("button", { name: "Add a line" }).click();
  await p.getByRole("textbox", { name: "Line 2" }).fill("Drive out");
  await p.getByRole("button", { name: "Send this quote" }).click();
  await expect(p.getByText("Line 2 needs both", { exact: false })).toBeVisible();
  await p.getByLabel("Price each ($)").nth(1).fill("25");
  await expect(p.getByText("Total $125")).toBeVisible();
  await p.getByRole("button", { name: "I bring my own stand." }).click();
  await looksRight(p, "pro-quote");
  await p.getByRole("button", { name: "Send this quote" }).click();
  await expect(p.getByRole("heading", { name: "Your quote" })).toBeVisible();

  await c.reload();
  await expect(c.getByText("I bring my own stand.")).toBeVisible();
  await looksRight(c, "my-ask");
  await c.getByRole("button", { name: "Say yes to this one" }).click();
  await c.getByRole("button", { name: "Tap again to hire them" }).click();
  await expect(c.getByText(`You hired ${pro.name}.`)).toBeVisible();
});

test("the job gets a day, is done and paid, and the visit is written up and kept with the horse", async () => {
  test.setTimeout(90_000);
  const p = pro.page, c = client.page;
  await p.goto(`/directory/pro/${pro.pageId}/jobs`);
  await looksRight(p, "pro-jobs");
  await p.getByLabel("Day and time").fill(`${inDays(3)}T09:30`);
  await p.getByRole("button", { name: "Save the day" }).click();
  await expect(p.getByText(/9:30 AM/)).toBeVisible();
  await p.getByRole("button", { name: "Start the job" }).click();
  await p.getByRole("button", { name: "It's done" }).click();
  await p.getByRole("button", { name: "They paid me" }).click();
  await expect(p.getByText("Finished (1)")).toBeVisible();

  await p.goto(`/directory/pro/${pro.pageId}/clients`);
  await looksRight(p, "clients");
  await p.getByRole("list").getByRole("link", { name: /Casey/ }).first().click();
  const visit = p.getByRole("region", { name: "Write up a visit" });
  await visit.getByLabel("Horse", { exact: true }).selectOption({ label: client.horse });
  await visit.getByLabel("Front left").fill("Size 1, clipped");
  await visit.getByLabel(/^Share it with/).check();
  await looksRight(p, "client");
  await visit.getByRole("button", { name: "Save the visit" }).click();
  await expect(p.getByText("Saved and shared with your client.")).toBeVisible();

  await c.goto("/directory/asks/visits");
  await expect(c.getByText("Size 1, clipped")).toBeVisible();
  await looksRight(c, "my-visits");
  await c.getByRole("button", { name: "Add to my horse's records" }).click();
  await expect(c.getByText("In your horse’s records")).toBeVisible();
});

test("the member reviews the job, the business answers, and the review counts", async () => {
  test.setTimeout(60_000);
  const p = pro.page, c = client.page;
  await c.goto("/directory/asks/jobs");
  await looksRight(c, "my-jobs");
  await c.getByRole("link", { name: "Leave a review" }).click();
  const reviews = c.getByRole("region", { name: /Reviews/ });
  await reviews.getByText("Write a review", { exact: false }).first().click();
  await reviews.getByRole("group", { name: "Overall" }).getByText("5", { exact: true }).click();
  await reviews.getByLabel("How did it go", { exact: false }).fill("On time, and my horse stood still for once.");
  await reviews.getByRole("button", { name: "Post my review" }).click();
  await expect(c.getByText("On time, and my horse stood still for once.").first()).toBeVisible();
  await p.goto(`/profiles/${pro.slug}`);
  await expect(p.getByText("On time, and my horse stood still for once.")).toBeVisible();
  await expect(p.getByText("1 review by members").first()).toBeVisible();
  await p.goto(`/directory/pro/${pro.pageId}`);
  await expect(p.getByText("Opened your page")).toBeVisible();
});
