// The site a page is on, as people say it: "example.com" for https://www.example.com/horse/1.
export function siteName(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "the web"; }
}
