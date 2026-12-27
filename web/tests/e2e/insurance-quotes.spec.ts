import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { another, look, newHorse, newPolicy, openUntil, setSwitch, sheet, userId, type One } from "./insurance-helpers";

// StableCover: quote requests, and the agent on a policy. Runs against a local Supabase with every migration.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

test("quote requests: only ticked facts go to the agent, who answers once", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "coverask")), horse = await newHorse(me);
  const office = await another(browser), agent = await office.newPage();
  const agentId = await userId(await signUpMember(agent, "coveragent"));
  const name = `Sample Agency ${agentId.slice(0, 6)}`;
  await sql("insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', 'sample-agency-' || gen_random_uuid()::text, $1, $2, 'insurance', 'members', 'claimed')", [name, agentId]);
  await setSwitch("insurance_quotes", true);
  try {
    await openUntil(page, "/insurance/quotes", () => expect(page.getByRole("button", { name: "Ask for a quote" })).toBeVisible({ timeout: 2_000 }));
    await look(page, "insurance-quotes-empty");
    await page.getByRole("button", { name: "Ask for a quote" }).click();
    const ask = sheet(page, "Ask for a quote");
    await ask.getByLabel("Agent").selectOption({ label: name });
    await ask.getByLabel("Horse", { exact: true }).selectOption(horse);
    await ask.getByLabel("Cover you want ($)").fill("20000");
    await ask.getByLabel("Breed").check();
    await ask.getByLabel("How they can reach you").fill("555-010-3000");
    await look(page, "insurance-ask");
    await ask.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Waiting")).toBeVisible();
    expect(await sql("select facts from horsegpt.stablecover_quotes where owner_id = $1", [me])).toEqual([{ facts: { breed: "Quarter Horse" } }]);

    await openUntil(agent, "/insurance/quotes", () => expect(agent.getByRole("button", { name: "Answer" })).toBeVisible({ timeout: 2_000 }));
    await expect(agent.getByText("555-010-3000")).toBeVisible();
    await expect(agent.getByText("Sample Dusty Rose")).toHaveCount(0);
    await agent.getByRole("button", { name: "Answer" }).click();
    const answer = sheet(agent, "Answer this request");
    await answer.getByLabel("Premium for a year ($)").fill("640");
    await answer.getByLabel("Your answer").fill("Yes, with a vet check.");
    await look(agent, "insurance-answer");
    await answer.getByRole("button", { name: "Send answer" }).click();
    await expect(agent.getByText("Answered")).toBeVisible();
    await expect(agent.getByRole("button", { name: "Answer", exact: true })).toHaveCount(0);

    await page.goto("/insurance/quotes", { waitUntil: "networkidle" });
    await expect(page.getByText("Yes, with a vet check.")).toBeVisible();
    await expect(page.getByText("$640.00")).toBeVisible();
    await look(page, "insurance-quotes");
    await page.getByRole("button", { name: /^I'm done with this/ }).click();
    await page.getByRole("button", { name: /^Tap again to close it/ }).click();
    await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  } finally { await setSwitch("insurance_quotes", false); await office.close(); }
});

test("an agent whose page closed stays on the policy, and a co-owner can ask about their horse", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "covershare")), policy = await newPolicy(me, null, "farm");
  const office = await another(browser), other = await office.newPage(), otherId = await userId(await signUpMember(other, "coverpartner"));
  await office.close();
  const agency = (name: string, seen: string) => sql<One>("insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', 'sample-agency-' || gen_random_uuid()::text, $1, $2, 'insurance', $3, 'claimed') returning id", [`${name} ${otherId.slice(0, 6)}`, otherId, seen]).then((r) => r[0].id);
  const closed = await agency("Sample Closed Agency", "private");
  await agency("Sample Open Agency", "members");
  await sql("update horsegpt.stablecover_policies set agent_page_id = $2 where id = $1", [policy, closed]);
  await page.goto(`/insurance/${policy}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Change ?: Sample Mutual/ }).click();
  const change = sheet(page, "Change this policy");
  await change.getByLabel("Deductible ($)").fill("500");
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  expect(await sql("select deductible_cents::int, agent_page_id from horsegpt.stablecover_policies where id = $1", [policy])).toEqual([{ deductible_cents: 50_000, agent_page_id: closed }]);

  const shared = await newHorse(otherId);
  await sql("insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps) values ($1, $2, 5000)", [shared, me]);
  await setSwitch("insurance_quotes", true);
  try {
    await openUntil(page, "/insurance/quotes", () => expect(page.getByRole("button", { name: "Ask for a quote" })).toBeVisible({ timeout: 2_000 }));
    await page.getByRole("button", { name: "Ask for a quote" }).click();
    const ask = sheet(page, "Ask for a quote");
    await ask.getByLabel("Agent").selectOption({ label: `Sample Open Agency ${otherId.slice(0, 6)}` });
    await ask.getByLabel("Horse", { exact: true }).selectOption(shared);
    await ask.getByLabel("Breed").check();
    await ask.getByLabel("How they can reach you").fill("555-010-3000");
    await ask.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Waiting")).toBeVisible();
    expect(await sql("select facts from horsegpt.stablecover_quotes where owner_id = $1", [me])).toEqual([{ facts: { breed: "Quarter Horse" } }]);
  } finally { await setSwitch("insurance_quotes", false); }
});
