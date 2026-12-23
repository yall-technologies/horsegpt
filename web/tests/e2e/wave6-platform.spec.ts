import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { checkA11y, PASSWORD, signUpMember, sql } from "./helpers";

// Wave 6, app-wide: dark look, Spanish, works offline, install as an app, very small screens (watch).
// PROOF_DIR=/some/folder saves phone and laptop screenshots of the main screens there.
const PROOF = process.env.PROOF_DIR;
async function shot(page: Page, info: TestInfo, name: string) {
  if (!PROOF) return;
  mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: `${PROOF}/${name}-${info.project.name}.png`, fullPage: false });
}

async function addHorse(email: string, name: string) {
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color, foal_year)
     select id, $2, 'Gus', 'Quarter Horse', 'gelding', 'Sorrel', 2016 from auth.users where email = $1 returning id`, [email, name]);
  return row.id;
}

const look = (page: Page) => page.locator("html").getAttribute("data-look");
const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const DARK_BG = "rgb(17, 23, 22)";
const LIGHT_BG = "rgb(255, 255, 255)";

async function openMenuIfPhone(page: Page, info: TestInfo) {
  if (info.project.name === "phone") await page.getByRole("button", { name: /Open menu|Abrir menú/ }).click();
}

test("dark look: switch, saved to the account, no flash after reload, and comes back after signing in again", async ({ page, context }, info) => {
  const email = await signUpMember(page, "dark");
  await addHorse(email, "DARK MODE DUN");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Look and language" })).toBeVisible();
  await page.locator("label", { hasText: /^Dark$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(await look(page)).toBe("dark");

  await page.reload();
  expect(await look(page)).toBe("dark"); // set by the server on first paint
  expect(await pageBg(page)).toBe(DARK_BG);
  await checkA11y(page, "account dark");
  await shot(page, info, "dark-account");

  for (const [path, name] of [["/chat", "dark-chat"], ["/today", "dark-today"], ["/horses", "dark-horses"]] as const) {
    await page.goto(path);
    expect(await pageBg(page)).toBe(DARK_BG);
    if (path === "/horses") await expect(page.getByText("DARK MODE DUN").first()).toBeVisible();
    await checkA11y(page, name);
    await shot(page, info, name);
  }

  // The choice lives in the account, not just this browser: forget the cookies, sign in again.
  await context.clearCookies();
  await page.goto("/sign-in?method=email");
  expect(await look(page)).toBe("light");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/chat/);
  expect(await look(page)).toBe("dark");

  // Back to light.
  await page.goto("/account");
  await page.locator("label", { hasText: /^Light$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  expect(await look(page)).toBe("light");
  expect(await pageBg(page)).toBe(LIGHT_BG);
});

test("dark look: Match my phone follows the phone's setting", async ({ page }) => {
  await signUpMember(page, "system");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/account");
  await page.locator("label", { hasText: /^Match my phone$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  expect(await look(page)).toBe("system");
  expect(await pageBg(page)).toBe(DARK_BG);
  await page.emulateMedia({ colorScheme: "light" });
  expect(await pageBg(page)).toBe(LIGHT_BG);
});

test("Spanish: the menus, Today and sign-in change, and the chat answers in Spanish", async ({ page, context }, info) => {
  const email = await signUpMember(page, "espanol");
  await addHorse(email, "CABALLO DE PRUEBA");
  await page.goto("/account");
  await page.locator("label", { hasText: /^Español$/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("status").filter({ hasText: "Guardado." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Apariencia e idioma" })).toBeVisible();

  // Navigation: tab bar on phones, sidebar on laptops.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  if (info.project.name === "phone") {
    const tabs = page.getByRole("navigation", { name: "Principal" }).last();
    await expect(tabs.getByRole("link", { name: "Novedades" })).toBeVisible();
    await expect(tabs.getByRole("link", { name: "Caballos" })).toBeVisible();
    await expect(tabs.getByRole("button", { name: "Apps" })).toBeVisible();
  }
  await openMenuIfPhone(page, info);
  const side = (info.project.name === "phone" ? page.getByRole("dialog", { name: "Menú" }) : page.getByRole("complementary", { name: "Barra lateral" }))
    .getByRole("navigation", { name: "Principal" });
  // the menu groups fold up now; open them all (Spanish label) before checking every place name
  const showAll = side.getByRole("button", { name: "Mostrar todos los lugares" });
  if (await showAll.isVisible()) await showAll.click();
  for (const label of ["Hoy", "Caballos", "Calendario", "Monta y entrenamiento", "IA de video y foto", "Herramientas", "Viajes y transporte"])
    await expect(side.getByRole("link", { name: label, exact: true })).toBeVisible();
  if (info.project.name === "phone") await page.getByRole("button", { name: "Cerrar menú" }).click();

  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hoy/);
  await expect(page.getByRole("main").getByRole("heading", { name: "Caballos" })).toBeVisible();
  await checkA11y(page, "today es");
  await shot(page, info, "es-today");

  await page.goto("/chat");
  await expect(page.getByRole("heading", { name: "¿Qué quieres saber?" })).toBeVisible();
  await checkA11y(page, "chat es");
  await page.getByLabel("Tu pregunta").fill("Háblame de Sample Dusty Echo");
  await page.getByRole("button", { name: "Enviar mensaje" }).click();
  await expect(page.getByText("es un caballo Cuarto de Milla", { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "¿Quiénes son sus abuelos?" })).toBeVisible();
  await shot(page, info, "es-chat");

  // Signed out, the sign-in page stays in Spanish on this device, and can switch back.
  await context.clearCookies({ name: /^sb-/ });
  await page.goto("/sign-in?method=email");
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  await expect(page.getByLabel("Contraseña")).toBeVisible();
  await checkA11y(page, "sign-in es");
  await shot(page, info, "es-sign-in");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("works offline: the horses list and a horse's page open with no signal, and are forgotten on sign-out", async ({ page, context }, info) => {
  const email = await signUpMember(page, "offline");
  const id = await addHorse(email, "OFFLINE OLLIE");
  await page.goto("/horses");
  const registered = await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg?.active) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  });
  expect(registered, "The service worker only runs in a production build (next build + next start), as CI runs it.").toBe(true);

  // Visit the pages once with signal.
  await page.reload();
  await expect(page.getByText("OFFLINE OLLIE").locator("visible=true").first()).toBeVisible();
  await page.goto(`/horses/a-${id}`);
  await expect(page.getByText("OFFLINE OLLIE").locator("visible=true").first()).toBeVisible();
  await page.goto("/horses");
  await page.waitForTimeout(500); // let the worker finish saving

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("OFFLINE OLLIE").locator("visible=true").first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "No signal" })).toBeVisible();
  await shot(page, info, "offline-horses");
  await page.goto(`/horses/a-${id}`);
  await expect(page.getByText("OFFLINE OLLIE").locator("visible=true").first()).toBeVisible();
  // A page never opened shows the plain offline page.
  await page.goto("/feed");
  await expect(page.getByRole("heading", { name: "No signal right now" })).toBeVisible();
  await context.setOffline(false);

  // Sign out: the saved pages are dropped.
  await page.goto("/horses");
  await openMenuIfPhone(page, info);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.goto("/horses").catch(() => {});
  await expect(page.getByText("OFFLINE OLLIE")).toHaveCount(0);
  await context.setOffline(false);
});

test("install as an app: the manifest is complete and the install page explains iPhone and Android", async ({ page, request }, info) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = JSON.parse(await res.text());
  expect(m).toMatchObject({ name: "HorseGPT", short_name: "HorseGPT", start_url: "/today", display: "standalone", scope: "/" });
  expect(m.theme_color).toMatch(/^#[0-9A-F]{6}$/i);
  expect(m.background_color).toMatch(/^#[0-9A-F]{6}$/i);
  for (const size of ["192x192", "512x512"]) {
    expect(m.icons.some((i: { sizes: string; purpose: string }) => i.sizes === size && i.purpose === "any")).toBe(true);
    expect(m.icons.some((i: { sizes: string; purpose: string }) => i.sizes === size && i.purpose === "maskable")).toBe(true);
  }
  for (const i of m.icons) expect((await request.get(i.src)).ok()).toBe(true);

  await page.goto("/help/install");
  await expect(page.getByRole("heading", { name: "Install HorseGPT on your phone" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "iPhone or iPad (Safari)" })).toBeVisible();
  await expect(page.getByText("Add to Home Screen").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Android (Chrome)" })).toBeVisible();
  expect(await page.locator('link[rel="manifest"]').getAttribute("href")).toBe("/manifest.webmanifest");
  expect(await page.locator('link[rel="apple-touch-icon"]').count()).toBeGreaterThan(0);
  expect(await page.locator('meta[name="apple-mobile-web-app-capable"]').count()).toBeGreaterThan(0);
  await checkA11y(page, "install");
  await shot(page, info, "install");

  // Signed in, the account menu links to it.
  await signUpMember(page, "install");
  await openMenuIfPhone(page, info);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Install on your phone" }).click();
  await expect(page.getByRole("heading", { name: "Install HorseGPT on your phone" })).toBeVisible();
});

test("very small screens (smartwatch, 200 px): no sideways scrolling and the top bar fits", async ({ page }) => {
  await signUpMember(page, "watch");
  await page.setViewportSize({ width: 200, height: 420 });
  for (const path of ["/today", "/chat", "/horses", "/account"]) {
    await page.goto(path);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(wide, `${path} is ${wide}px wide`).toBeLessThanOrEqual(201);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeInViewport();
  }
});
