import type { Page } from "@playwright/test";

/** A real photo made in the page, so the shrink and upload run as they do on a phone. */
export async function photo(page: Page, color: string) {
  const url = await page.evaluate((c) => {
    const k = document.createElement("canvas"); k.width = 900; k.height = 700;
    const x = k.getContext("2d")!; x.fillStyle = c; x.fillRect(0, 0, 900, 700);
    return k.toDataURL("image/jpeg");
  }, color);
  return { name: `${color}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(url.split(",")[1], "base64") };
}
