// The amount of a check written out: 123405 cents -> "One thousand two hundred thirty-four and 05/100".
const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const PARTS = 100;
const THOUSAND = 1_000;
const SCALES: [number, string][] = [[THOUSAND ** 2 * THOUSAND, "billion"], [THOUSAND ** 2, "million"], [THOUSAND, "thousand"], [PARTS, "hundred"]];
const TEN = 10;
const TEENS_END = 20;

function words(n: number): string {
  for (const [size, name] of SCALES) {
    if (n >= size) return [words(Math.floor(n / size)), name, words(n % size)].filter(Boolean).join(" ");
  }
  if (n < TEENS_END) return ONES[n] ?? "";
  const tail = ONES[n % TEN];
  return `${TENS[Math.floor(n / TEN)]}${tail ? `-${tail}` : ""}`;
}

export function amountInWords(cents: number): string {
  const whole = Math.floor(Math.abs(cents) / PARTS);
  const text = whole ? words(whole) : "zero";
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} and ${String(Math.abs(cents) % PARTS).padStart(2, "0")}/100`;
}
