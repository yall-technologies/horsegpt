// How a page writes a whole number in words: 2 is "two", 45 is "forty five", 1500 is "one thousand five hundred".
const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const TEN = 10, HUNDRED = 100, THOUSAND = 1000, MILLION = 1_000_000;

export function numberInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= MILLION) return "";
  if (n < SMALL.length) return SMALL[n]!;
  const over = (size: number, word: string) => [numberInWords(Math.floor(n / size)), word, n % size ? numberInWords(n % size) : ""].filter(Boolean).join(" ");
  if (n >= THOUSAND) return over(THOUSAND, "thousand");
  if (n >= HUNDRED) return over(HUNDRED, "hundred");
  return [TENS[Math.floor(n / TEN)], n % TEN ? SMALL[n % TEN] : ""].filter(Boolean).join(" ");
}
