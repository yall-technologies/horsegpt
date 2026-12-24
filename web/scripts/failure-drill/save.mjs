// Saves something while the database fails: the member must be told, keep every word, and save it on the next try.
const WORDS = "Typed in the barn with one hand";

export async function saveWhileBroken({ page, url, db, only, note, waitMs }) {
  for (const fault of ["errors", "down", "stuck"]) {
    await page.goto(url);
    const box = page.getByLabel("Write a comment");
    const send = box.locator("xpath=ancestor::form").getByRole("button", { name: "Send" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    const words = `${WORDS} ${fault} ${Date.now()}`;
    await box.fill(words);
    db.set(fault, only);
    const from = Date.now();
    await send.click();
    const told = page.locator("form [role=alert]");
    const said = await told.waitFor({ timeout: waitMs }).then(() => told.innerText(), () => null);
    const ms = Date.now() - from;
    const kept = (await box.inputValue({ timeout: 1000 }).catch(() => "")) === words;
    db.set("ok");
    const saved = kept && await send.click().then(() => page.getByText(words).first().waitFor({ timeout: waitMs })).then(() => true, () => false);
    const sees = said === null ? "never-told" : !kept ? "words-lost" : saved ? "says-so" : "never-saved";
    note(`save ${fault}`, "a comment", { sees, ms, text: said ?? "" });
  }
}
