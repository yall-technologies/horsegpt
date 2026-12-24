// The phone and laptop each browser's click-through run stands in for. The project names stay "phone" and "laptop",
// so a test that asks which one it is on works the same in every browser.
type Seat = { phone: string; laptop: string };

const SEATS: Record<string, Seat> = {
  chromium: { phone: "Pixel 7", laptop: "Desktop Chrome" },
  webkit: { phone: "iPhone 15", laptop: "Desktop Safari" },
  // Playwright can't act as a phone in Firefox, so CI runs it on the laptop size only.
  firefox: { phone: "Desktop Firefox", laptop: "Desktop Firefox" },
};

/** An unknown name stops the run: a typing mistake must not quietly test Chrome again. */
export function devicesFor(browser = "chromium"): Seat {
  const seat = SEATS[browser];
  if (!seat) throw new Error(`PW_BROWSER is "${browser}": use ${Object.keys(SEATS).join(", ")}`);
  return seat;
}
