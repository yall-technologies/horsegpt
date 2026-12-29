/** How a head of stock is named: "tag 14", "#14", "steer 14". */
export const TAG = /(?:\btag ?#?|#|\b(?:steer|heifer|calf|cow|goat|bull) #?)([a-z0-9-]*\d[a-z0-9-]*)/;
const COUNT = "(?:once|twice|thrice|(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?: (?:times?|runs?|trips?))?)";
/** Heads said by bare number, each with its count: "ran cattle. 14 went 3 times, 31 twice". */
export const BARE_TAGS = new RegExp(`\\b(?:cattle|steers|heifers|calves|cows|goats|stock)\\b.*?\\b(\\d+) (?:went |ran |got |made )?${COUNT}\\b`);
export const BARE_PAIR = new RegExp(`(?<![\\d$.])\\b(\\d+) (?:went |ran |got |made )?(?=${COUNT}(?=\\s*(?:[.,;&!]|and\\b|n\\b|$|today\\b|tonight\\b|yesterday\\b)))`, "g");
