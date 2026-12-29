// Shorthand: telling the app a finished thing about one's own horse or money is asking for it to be written down.
// Anything that reads like a question, a worry, a wish or a plan is left to the chat.
import { BARE_TAGS, TAG } from "./specs/stock-bits.ts";

const WISH = /\b(?:think(?:ing|in)?|might|maybe|wants? to|wanted to|wanna|gonna|going to|need(?:s|ed)? (?:to|a)|should|will|would|could|plan(?:ning)? (?:to|on)|hop(?:e|ing|efully)|wish|if|about to|supposed|due|tomorrow|next)\b/;
const WORRY = /\b(?:swollen|swelling|lame|limp(?:s|ing)?|off (?:her|his) feed|won't eat|wont eat|not eating|colic\w*|pawing|sore|bleeding|hurt(?:s|ing)?|worried|help|what do|hot leg|fever|sick)\b/;
// Talk about how it was: ask first, never save on that alone.
const CHATTY = /\b(?:fun|funny|cute|scared|nervous|hate[sd]?|love[sd]?|expensive|pricey)\b/;
// Care that was put off or fell through did not happen.
export const FELL_THROUGH = /\b(?:almost|nearly|tried|cancell?ed|resched\w*|miss(?:ed)?|skip(?:ped)?|forgot|refused|postponed|couldn'?t|wouldn'?t|no.?show(?:ed)?)\b/;
// Riding told as the member's own: "rode", "i had a lesson", not "kay rode".
const I_DID = /(?:^|[.,;!]\s*|\b(?:i|we|and|just|finally|also|today|yesterday|morning|night|tonight) )(?:rode|had|worked|loped|trotted|galloped|cantered|hacked|legged up)\b/;
// Who else did it: then it may be chat about them.
const SOMEBODY = /^(?:(?:my|a|the) )?(?:friend|buddy|neighbou?r|cousin|brother|sister|kid|daughter|son)\b/;

const CARE_DONE = /\b(?:got|gave|given|had|came|done|wormed|dewormed|trimmed|floated|shod|reset|vaccinated|threw|lost|changed|switched|pulled|drew|drawn|saw)\b/;
const RODE = /\b(?:rode|loped|trotted|galloped|cantered|hacked|legged up)\b|^(?:trail ride|lesson)\b|\bhad (?:a )?(?:[a-z]+ )?(?:lesson|ride)\b|\bworked (?:[a-z]+ )?(?:on )?(?:the )?(?:pattern|barrels)\b/;
const READING = /\b(?:temp|temperature|pulse|resp|respiration|weighs|weighed|weight|bcs|body score)\b[^.;]{0,12}\d|\b(?:is|was|at) (?:at )?\d[\d,.]* ?(?:lbs?|pounds)\b/;
// The money is the member's own: "spent", "i paid", "cost me", "wade charged". "Kay paid" is not.
const PAID = /(?:(?:^|[.,;!]\s*)|\b(?:i|we|and|just|finally|also|today|yesterday) )(?:spent|paid|bought|(?:wrote|cut) (?:[a-z]+ )?a check)\b|\bcost(?: me| us)?\b|\bcharged\b/;
const AMOUNT = /\$\s?\d|\d(?:[\d,]*)(?:\.\d+)? ?(?:dollars|bucks)\b|\b(?:spent|paid(?: (?:the )?(?:farrier|vet|dentist|trainer))?|cost(?: me)?|charged) (?:\$ ?)?\d[\d,.]*(?![\d,.]| ?(?:hours?|hrs?|minutes?|mins?|days?|weeks?|am|pm)\b)|(?:\ba check|\bbought)\b.*\b\d[\d,.]*[.!\s]*$/;

/** Is there enough of a finished event here for this action? `horse`: one of the member's horses is pointed to. */
const DONE: Record<string, (low: string, horse: boolean) => boolean> = {
  log_care: (low, horse) => horse && CARE_DONE.test(low) && !FELL_THROUGH.test(low),
  log_vitals: (low, horse) => horse && READING.test(low),
  log_ride: (low, horse) => RODE.test(low) && (I_DID.test(low) || /^(?:trail ride|lesson)\b/.test(low)) && (horse || /\b(?:min(?:ute)?s?|hour|lesson|trail|barrels|arena)\b/.test(low)),
  add_expense: (low) => PAID.test(low) && AMOUNT.test(low),
  log_stock_use: (low) => (/\b(?:ran|used)\b|\d runs?\b/.test(low) && TAG.test(low)) || BARE_TAGS.test(low),
};

export const worries = (low: string): boolean => WORRY.test(low);
export const chatter = (low: string): boolean => WISH.test(low) || WORRY.test(low);
export const reports = (key: string, low: string, horse: boolean): boolean => !chatter(low) && !CHATTY.test(low) && !SOMEBODY.test(low) && !!DONE[key]?.(low, horse);
