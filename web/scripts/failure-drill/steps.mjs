// One step of the drill: open a screen while something is broken, and write down what a member would really see.
const HELP = /didn.t load|can.t be read|couldn.t|isn.t available|try again|went wrong|no signal|can.t reach|catching up/i;
const DRAWN_MS = 5000;
const SIGNED_OUT = /\/sign-in|\/invite-only/;

/** What is on the screen now, in one word a person can check: page, says-so, signed-out, blank or raw-error. */
export async function look(page) {
  const text = await page.locator("body").innerText().catch(() => "");
  const main = await page.locator("main").first().innerText({ timeout: 1000 }).catch(() => text);
  if (SIGNED_OUT.test(new URL(page.url()).pathname)) return "signed-out";
  if (/Application error|Internal Server Error|PGRST|XX000|TypeError|fetch failed/i.test(text)) return "raw-error";
  if (HELP.test(main)) return "says-so";
  return main.trim().length ? "page" : "blank";
}

export async function openScreen(page, url, maxMs) {
  const from = Date.now();
  const opened = await page.goto(url, { timeout: maxMs, waitUntil: "domcontentloaded" }).then((r) => r?.status() ?? 0, (e) => e);
  if (opened instanceof Error) return { sees: "never-opened", ms: Date.now() - from, status: null, text: opened.message.split("\n")[0] };
  // The page can stream: give the skeleton the rest of the time to turn into something.
  await page.waitForFunction(() => !document.querySelector("[aria-busy=true], .skeleton"), null, { timeout: Math.max(1, maxMs - (Date.now() - from)) }).catch(() => undefined);
  // An error screen is drawn by the phone, a moment after the page arrives.
  await page.waitForFunction(() => document.body.innerText.trim().length > 0, null, { timeout: DRAWN_MS }).catch(() => undefined);
  return { sees: await look(page), ms: Date.now() - from, status: opened, text: (await page.locator("main").first().innerText({ timeout: 1000 }).catch(() => page.locator("body").innerText())).slice(0, 160).replace(/\s+/g, " ") };
}
