import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, goAdmin, HELPER, idOf, ON_ADMIN_SITE, openAdminAs, openAs, RIDER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const LABEL = "saddle";
const RULE = "Saddle words";
const REPLY = "Saddle fit help";
const REPLY_WORDS = "Thanks for writing. Please send a side picture of the saddle on the horse.";
const NOTE = "Called the shop first, waiting on them";

test("a ticket is sorted by a rule, answered with a ready-made reply, closed and rated", async ({ browser }) => {
  await idOf(RIDER);
  const staff = await openAdminAs(browser, HELPER, "/admin/support");
  try {
    await staff.getByRole("link", { name: "Ticket sorting", exact: true }).click();
    await expect(staff.getByRole("heading", { level: 1 })).toHaveText("Ticket sorting");
    await staff.getByText("Add a rule", { exact: true }).click();
    const add = formWith(staff, "Add rule");
    await add.getByLabel("Name of the rule").fill(RULE);
    await add.getByLabel(/^Words to look for/).fill("saddle, cinch");
    await add.getByLabel("Then mark it").selectOption("high");
    await add.getByLabel(/^Add this label/).fill(LABEL);
    await add.getByLabel("Give it to").selectOption({ label: "Harper Helper (helper)" });
    await checkA11y(staff, "ticket sorting");
    await fits(staff);
    await decide(add, "Add rule");
    await expect(staff.getByRole("heading", { name: RULE })).toBeVisible();
    await expect(staff.getByText(/mark it high, add the label saddle, give it to Harper Helper/)).toBeVisible();

    await goAdmin(staff, "/admin/support-replies");
    await staff.getByText("Add a reply", { exact: true }).click();
    const reply = formWith(staff, "Add reply");
    await reply.getByLabel("Title").fill(REPLY);
    await reply.getByLabel("Reply", { exact: true }).fill(REPLY_WORDS);
    await decide(reply, "Add reply");
    await expect(staff.getByRole("heading", { name: REPLY })).toBeVisible();

    const member = await openAs(browser, RIDER, "/support/new");
    await member.getByText("Something else", { exact: true }).click();
    await member.getByLabel("Your message").fill("The saddle page shows the wrong tree size for my gelding.");
    await member.getByRole("button", { name: "Send to support" }).click();
    await member.getByRole("link", { name: "Open your message" }).click();
    await expect(member).toHaveURL(/\/support\/[0-9a-f-]{36}/);
    const id = new URL(member.url()).pathname.split("/").at(-1);

    await goAdmin(staff, "/admin/support?who=me");
    const card = staff.locator(`a[href="/admin/support/${id}"]`);
    await expect(card).toContainText("High");
    await expect(card).toContainText(`Label: ${LABEL}`);
    await expect(card).toContainText("Given to Harper Helper");
    await checkA11y(staff, "the support desk");
    await fits(staff);
    await card.click();
    await expect(staff.getByRole("heading", { name: "Who has it" })).toBeVisible();
    await staff.getByLabel("How urgent").selectOption("urgent");
    await formWith(staff, "Save").first().getByRole("button", { name: "Save", exact: true }).click();
    await expect(staff.getByText("Saved.", { exact: true })).toBeVisible();
    await staff.getByLabel("Note for staff only").fill(NOTE);
    await staff.getByRole("button", { name: "Save note" }).click();
    await expect(staff.getByText("Note saved. Only staff can see it.")).toBeVisible();
    await staff.getByLabel(/^Start from a ready-made reply/).selectOption({ label: REPLY });
    await expect(staff.getByLabel("Your reply")).toHaveValue(REPLY_WORDS);
    await staff.getByRole("button", { name: "Send reply" }).click();
    await expect(staff.getByText("Reply sent. The member sees it in the app and by email.")).toBeVisible();
    await expect(staff.getByText(NOTE)).toBeVisible();
    await checkA11y(staff, "one ticket at the desk");
    await fits(staff);

    await member.reload();
    await expect(member.getByText(REPLY_WORDS)).toBeVisible();
    await expect(member.getByText(NOTE)).toHaveCount(0);
    await staff.getByRole("button", { name: "Close ticket" }).click();
    // Reopen already shows once staff have answered, so the closed ticket is known by its Close button being gone.
    await expect(staff.getByRole("button", { name: "Close ticket" })).toHaveCount(0);
    await member.reload();
    await member.getByText("Good", { exact: true }).click();
    await checkA11y(member, "rating the help");
    await fits(member);
    await member.getByRole("button", { name: "Send my answer" }).click();
    await expect(member.getByText("Your answer:")).toBeVisible();
    await staff.reload();
    await expect(staff.getByText("The member rated the help: Good")).toBeVisible();
  } finally {
    await sql("delete from horsegpt.support_sort_rules where name = $1", [RULE]);
    await sql("delete from horsegpt.support_replies where title = $1", [REPLY]);
  }
});

test("a sorting rule can be turned off, and a ready-made reply taken away", async ({ browser }) => {
  const staff = await openAdminAs(browser, HELPER, "/admin/support-sorting");
  try {
    await staff.getByText("Add a rule", { exact: true }).click();
    const add = formWith(staff, "Add rule");
    await add.getByLabel("Name of the rule").fill(RULE);
    await add.getByLabel(/^Add this label/).fill(LABEL);
    await decide(add, "Add rule");
    const card = staff.getByRole("listitem").filter({ has: staff.getByRole("heading", { name: RULE }) });
    await card.getByText("Change this rule").click();
    await decide(card, "Turn off");
    await expect(card.getByText("Off", { exact: true })).toBeVisible();

    await goAdmin(staff, "/admin/support-replies");
    await staff.getByText("Add a reply", { exact: true }).click();
    const reply = formWith(staff, "Add reply");
    await reply.getByLabel("Title").fill(REPLY);
    await reply.getByLabel("Reply", { exact: true }).fill(REPLY_WORDS);
    await decide(reply, "Add reply");
    const mine = staff.getByRole("listitem").filter({ has: staff.getByRole("heading", { name: REPLY }) });
    await mine.getByText("Edit or remove").click();
    await decide(mine, "Remove", "Tap again to remove");
    await expect(staff.getByRole("heading", { name: REPLY })).toHaveCount(0);
  } finally {
    await sql("delete from horsegpt.support_sort_rules where name = $1", [RULE]);
    await sql("delete from horsegpt.support_replies where title = $1", [REPLY]);
  }
});
