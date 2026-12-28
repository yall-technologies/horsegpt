import { expect, test, type Locator, type Page } from "@playwright/test";
import { looksRight, newMember, newPro, type Pro } from "./directory-seed";
import { photo } from "./horse-photo";

// A photo on a business page and one on a review, each opened by a member who added neither. The photo rule opens a file only for
// the kinds of record it lists, so a photo that shows for the one who added it can still be shut for everybody else.
test.describe.configure({ mode: "serial" });
type Member = Awaited<ReturnType<typeof newMember>>;
let pro: Pro, reviewer: Member, visitor: Member;
const WORDS = "Quick, kind and tidy.";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  pro = await newPro(browser, "photopro"); reviewer = await newMember(browser, "photoreviewer"); visitor = await newMember(browser, "photovisitor");
});

const onPage = (p: Page) => p.getByRole("list", { name: "Photos of their work" }).getByRole("img", { name: "Fresh set on a bay" });
const onReview = (p: Page) => p.getByRole("region", { name: /Reviews/ }).getByRole("listitem").filter({ hasText: WORDS }).getByRole("img", { name: "Photo 1 from this review" });
/** The picture itself arrived, not just its frame. */
async function showsPicture(img: Locator) {
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 1)).toBe(true);
}

test("a business puts a photo on its page, and a member puts one on a review", async () => {
  const p = pro.page, r = reviewer.page;
  await p.goto(`/directory/pro/${pro.pageId}/page`);
  const part = p.getByRole("region", { name: "Photos of your work" });
  await part.getByLabel("Photos", { exact: false }).setInputFiles(await photo(p, "teal"));
  await part.getByLabel("Say what it shows", { exact: false }).fill("Fresh set on a bay");
  await part.getByRole("button", { name: "Add photos" }).click();
  await showsPicture(part.getByRole("img", { name: "Fresh set on a bay" }));

  await r.goto(`/profiles/${pro.slug}`);
  const reviews = r.getByRole("region", { name: /Reviews/ });
  await reviews.getByText("Write a review", { exact: false }).first().click();
  await reviews.getByRole("group", { name: "Overall" }).getByText("5", { exact: true }).click();
  await reviews.getByLabel("How did it go", { exact: false }).fill(WORDS);
  await reviews.getByLabel("Photos", { exact: false }).setInputFiles(await photo(r, "tan"));
  await reviews.getByRole("button", { name: "Post my review" }).click();
  await showsPicture(onReview(r));
});

test("another member opens both photos", async () => {
  const p = visitor.page;
  await p.goto(`/profiles/${pro.slug}`);
  await showsPicture(onPage(p));
  await showsPicture(onReview(p));
  const link = await p.getByRole("list", { name: "Photos of their work" }).getByRole("link").first().getAttribute("href");
  expect((await p.request.get(String(link))).status()).toBe(200);
  await looksRight(p, "business-page-photos");
});

test("the business opens the review's photo, and once the review is taken down nobody else sees it", async () => {
  const p = pro.page, r = reviewer.page, v = visitor.page;
  await p.goto(`/profiles/${pro.slug}`);
  await showsPicture(onReview(p));
  await r.reload();
  const reviews = r.getByRole("region", { name: /Reviews/ });
  await reviews.getByText("Change my review", { exact: true }).click();
  await reviews.getByRole("button", { name: "Take my review down" }).click();
  await reviews.getByRole("button", { name: "Tap again to take it down" }).click();
  await expect(r.getByText(WORDS)).toHaveCount(0);
  await v.reload();
  await showsPicture(onPage(v));
  await expect(v.getByText(WORDS)).toHaveCount(0);
});
