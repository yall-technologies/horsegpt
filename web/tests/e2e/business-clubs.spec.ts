import { expect, test, type Browser } from "@playwright/test";
import { look, rpc, sendForm } from "./business-seed";
import { sql } from "./helpers";
import { another, signUp, tag, type Someone } from "./social-seed";

// Each story walks several screens as two or three people.
test.setTimeout(120_000);
const KID_YEARS = 9;
const born = () => `${new Date().getFullYear() - KID_YEARS}-01-15`;
/** A club with an adult leader, a parent with a child on the rider list, and another family. */
async function club(leader: Someone, browser: Browser) {
  const [g] = await sql<{ id: string }>(`with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', '${leader.id}', 'role', 'authenticated')::text, true)) select g.id from who, horsegpt.group_create('Sample riders ${tag()}', 'club', null, 'open') g`);
  const parent = await another(browser, "clubparent"), other = await another(browser, "otherfamily");
  await rpc(leader.id, `horsegpt.club_office_save('${g.id}', 'fourh', 'Sample Extension', 'Sample', current_date - 100, current_date + 200)`);
  for (const p of [parent, other]) await rpc(p.id, `horsegpt.group_join('${g.id}')`);
  await sql(`with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', '${parent.id}', 'role', 'authenticated')::text, true)) select c.* from who, horsegpt.guardian_add_child('Jamie', 'Sample', '${born()}'::date, 'v1') c`);
  return { id: g.id, parent, other };
}

test("a parent adds their child, a leader says yes, and only they open the health form", async ({ page, browser }) => {
  const lead = await signUp(page, "leader"), { id, parent, other } = await club(lead, browser);
  for (const p of [parent, other]) await p.page.setViewportSize(page.viewportSize()!);
  await parent.page.goto(`/clubs/${id}/riders`);
  await parent.page.getByLabel("Who is riding").selectOption({ label: "Jamie" });
  await sendForm(parent.page, "Ask to join", /A leader says yes/);
  await look(parent.page, "club-riders-parent");
  await page.goto(`/clubs/${id}/riders`);
  await page.getByRole("button", { name: "Yes, add them" }).click();
  await expect(page.getByRole("button", { name: "Yes, add them" })).toHaveCount(0);
  await look(page, "club-riders-leader");
  const [r] = await sql<{ id: string }>("select id from horsegpt.club_riders where group_id = $1", [id]);
  await parent.page.goto(`/clubs/${id}/health/${r.id}`);
  await parent.page.getByLabel("Allergies").fill("Bee stings");
  await parent.page.getByLabel("Who to call first").fill("Sample Parent 555 010 0100");
  await sendForm(parent.page, "Save the health form", "Health form saved.");
  await look(parent.page, "club-health-parent");
  await page.goto(`/clubs/${id}/health/${r.id}`);
  await expect(page.getByText("Bee stings")).toBeVisible();
  await look(page, "club-health-leader");
  for (const path of [`/clubs/${id}/health/${r.id}`, `/clubs/${id}/rider/${r.id}`, `/clubs/${id}/riders`]) {
    await other.page.goto(path);
    await expect(other.page.getByText("Bee stings")).toHaveCount(0);
    await expect(other.page.getByText("Jamie")).toHaveCount(0);
  }
  expect((await other.page.request.get(`/clubs/${id}/file`)).status()).not.toBe(200);
  await parent.close(); await other.close();
});

test("a season: meeting, dues, a record book signed, service hours and a camp place", async ({ page, browser }) => {
  const lead = await signUp(page, "season"), { id, parent, other } = await club(lead, browser);
  await parent.page.setViewportSize(page.viewportSize()!);
  const child = (await sql<{ child_id: string }>(`with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', '${parent.id}', 'role', 'authenticated')::text, true)) select c.child_id from who, horsegpt.my_children() c`))[0].child_id;
  const rider = await rpc(parent.id, `horsegpt.club_rider_join('${id}', '${child}')`);
  await rpc(lead.id, `horsegpt.club_rider_set('${rider}', 'in')`);
  await page.goto(`/clubs/${id}/meetings`);
  await page.getByLabel("What it is").fill("Monthly meeting");
  await page.getByLabel("Day", { exact: true }).fill("2027-06-05");
  await page.getByLabel("Starts").fill("19:00");
  await page.getByRole("button", { name: "Add meeting" }).click();
  await expect(page.getByText("7:00 PM").first()).toBeVisible();
  await look(page, "club-meetings");
  for (const path of ["", "/meetings", "/camps"]) {
    await other.page.goto(`/clubs/${id}${path}`);
    await expect(other.page.getByText(/open once a leader says yes/)).toBeVisible();
    await expect(other.page.getByText("Monthly meeting")).toHaveCount(0);
  }
  await look(other.page, "club-not-inside");
  await parent.page.goto(`/clubs/${id}/meetings`);
  await parent.page.getByRole("link", { name: /Monthly meeting/ }).first().click();
  await parent.page.getByRole("button", { name: "Going", exact: true }).click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.club_marks where rider_id = $1 and going = 'yes'", [rider])).length).toBe(1);
  await look(parent.page, "club-meeting-parent");
  await page.goto(`/clubs/${id}/dues`);
  await page.getByLabel("What it's for").fill("Season dues");
  await page.getByLabel("Dollars each").fill("40");
  await page.getByLabel("Due day").fill("2027-01-31");
  await page.getByRole("button", { name: "Add dues" }).click();
  await expect(page.getByText(/Season dues: Jamie/)).toBeVisible();
  await look(page, "club-dues");
  await parent.page.goto(`/clubs/${id}/rider/${rider}`);
  await expect(parent.page.getByText("$40").first()).toBeVisible();
  await look(parent.page, "club-rider-parent");
  const book = await rpc(parent.id, `horsegpt.club_project_save('${rider}', null, '{"kind":"horse","title":"My horse year"}')`);
  await parent.page.goto(`/clubs/${id}/books/${book}`);
  await parent.page.getByLabel("What happened").fill("Brushed and cleaned feet");
  await parent.page.getByLabel("Day", { exact: true }).fill("2026-12-20");
  await parent.page.getByRole("button", { name: "Add to the book" }).click();
  await expect(parent.page.getByText("Brushed and cleaned feet").first()).toBeVisible();
  await parent.page.getByRole("button", { name: "Hand it in" }).click();
  await expect(parent.page.getByText("Waiting for a leader").first()).toBeVisible();
  await look(parent.page, "club-book-parent");
  await page.goto(`/clubs/${id}/books/${book}`);
  await page.getByRole("button", { name: "Sign it" }).click();
  await expect(page.getByText("Signed").first()).toBeVisible();
  await look(page, "club-book-signed");
  await page.goto(`/print/club/book/${book}`);
  await look(page, "club-book-print");
  await parent.page.goto(`/clubs/${id}/service`);
  await look(parent.page, "club-service");
  await page.goto(`/clubs/${id}/camps`);
  await page.getByLabel("Name of the camp").fill("Summer riding camp");
  await page.getByLabel("First day").fill("2027-07-05");
  await page.getByLabel("Last day").fill("2027-07-07");
  await page.getByLabel("Places").fill("10");
  await page.getByRole("button", { name: "Add camp" }).click();
  await expect(page).toHaveURL(/\/camps\/[0-9a-f-]{36}$/);
  await look(page, "club-camp-new");
  await page.goto(`/clubs/${id}/camps`);
  await expect(page.getByRole("navigation", { name: "Club", exact: true }).getByRole("link", { name: "Camps" })).toBeInViewport({ ratio: 0.9 });
  await look(page, "club-camps");
  const [camp] = await sql<{ id: string }>("select id from horsegpt.club_camps where group_id = $1", [id]);
  await sql("update horsegpt.club_camps set status = 'open' where id = $1", [camp.id]);
  await parent.page.goto(`/clubs/${id}/camps/${camp.id}`);
  await expect(parent.page.getByRole("link", { name: "Fill in the health form first" })).toBeVisible();
  await rpc(parent.id, `horsegpt.club_health_save('${rider}', '{"call_first":"Sample Parent 555 010 0100"}')`);
  await parent.page.reload();
  await sendForm(parent.page, "Ask for a place", "Give up the place");
  await look(parent.page, "club-camp-parent");
  await page.goto(`/clubs/${id}/camps/${camp.id}`);
  await expect(page.getByText("Jamie S.").first()).toBeVisible();
  await look(page, "club-camp-leader");
  await page.goto(`/print/club/camp/${camp.id}`);
  await look(page, "club-camp-print");
  await other.page.goto(`/print/club/camp/${camp.id}`);
  await expect(other.page.getByText("Jamie")).toHaveCount(0);
  await page.goto(`/clubs/${id}`);
  await look(page, "club-home");
  await page.goto("/clubs");
  await look(page, "clubs-list");
  await parent.close(); await other.close();
});
