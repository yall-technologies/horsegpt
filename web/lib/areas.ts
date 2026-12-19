// The 21 management areas of barn and horse care. Copied from design-reset/directions/management-areas.json
// (generated 2026-12-15; feature counts come from keyword tags in the Index v3 sweep of 596 products, so treat them as rough).
// exampleQuestions are the helper questions as written for the sample barn (sample call names Dash, Rio, Pepper,
// Tuff, Blue, Lacey; sample barn Cedar Draw). The live helper uses lib/helper-questions.ts, which asks the same
// things about the member's own horses.

export type AreaSlug =
  | "horses" | "health" | "vaccines" | "farrier" | "dental" | "feed" | "barn" | "breeding" | "pedigree" | "training" | "lessons" | "entries" | "results" | "travel" | "staff" | "clients" | "money" | "sales" | "documents" | "providers" | "calendar";

export type AreaFeature = { feature: string; products: number; apps: number; sites: number };

export type Area = {
  slug: AreaSlug;
  name: string;
  /** One word shown on tags and calendar items, next to the icon and color. */
  short: string;
  color: string;
  covers: string;
  features: AreaFeature[];
  goesOnCalendar: string[];
  helperName: string;
  /** Button label: "Ask the feed helper". */
  askLabel: string;
  exampleQuestions: string[];
  sampleQuestion: string;
};

export const AREAS: Area[] = [
  {
    slug: "horses", name: "Horse profiles", short: "Profile", color: "#095751",
    covers: "One page per horse: call name and registered name, breed, color, year, sex, markings, photos and videos, microchip, where the horse lives, and who owns it.",
    features: [{"feature": "Horse profile", "products": 88, "apps": 75, "sites": 13}, {"feature": "Photo upload", "products": 152, "apps": 121, "sites": 31}, {"feature": "Video upload", "products": 155, "apps": 118, "sites": 37}, {"feature": "Microchip and ID scan", "products": 13, "apps": 12, "sites": 1}],
    goesOnCalendar: ["Birthdays (foaling dates)", "Photo and video reminders (for example, a new sale photo every spring)"],
    helperName: "Horse profile helper", askLabel: "Ask the profile helper",
    exampleQuestions: ["What do you call SAMPLE BRISK ARROW around the barn?", "Is Dash a mare, a gelding or a stallion?", "Where does Dash live right now: at Cedar Draw, with a trainer, or somewhere else?", "Who owns Dash? Just you, or a partner or client too?", "Want to add a photo of Dash? A side view works best.", "Does Dash have a microchip number you want to keep on file?", "What does Dash do: barrels, breakaway, ranch riding, retired, something else?"],
    sampleQuestion: "What do you call SAMPLE BRISK ARROW around the barn?",
  },
  {
    slug: "health", name: "Health and vet records", short: "Health", color: "#B4412F",
    covers: "Vet visits, illness and injury logs, lameness checks, medications and how long to give them, X-rays and images, therapy (chiro, massage, laser), weight and body condition, and outbreak alerts near you.",
    features: [{"feature": "Health and medical record log", "products": 83, "apps": 74, "sites": 9}, {"feature": "Vet visit log", "products": 60, "apps": 57, "sites": 3}, {"feature": "Medication schedules", "products": 55, "apps": 45, "sites": 10}, {"feature": "Injury and lameness log", "products": 35, "apps": 30, "sites": 5}, {"feature": "Weight and body condition", "products": 30, "apps": 28, "sites": 2}, {"feature": "Therapy log (chiro, massage, laser)", "products": 20, "apps": 13, "sites": 7}, {"feature": "X-ray and imaging storage", "products": 15, "apps": 12, "sites": 3}, {"feature": "First aid and vet reference", "products": 6, "apps": 6, "sites": 0}, {"feature": "Disease outbreak alerts", "products": 4, "apps": 3, "sites": 1}, {"feature": "AI gait and lameness check from video", "products": 6, "apps": 6, "sites": 0}, {"feature": "Laminitis risk tools", "products": 5, "apps": 5, "sites": 0}, {"feature": "Vet practice records (exams, treatments, billing)", "products": 3, "apps": 3, "sites": 0}],
    goesOnCalendar: ["Vet visits and rechecks", "Each medication dose until the last day", "Stall rest and hand-walk days", "Therapy sessions", "Weigh-in or body score checks"],
    helperName: "Health helper", askLabel: "Ask the health helper",
    exampleQuestions: ["Who is Dash's regular vet?", "Is Dash on any medication right now?", "How many more days of stall rest did the vet say for Rio?", "Want a reminder for Rio's evening dose?", "Any allergies or bad reactions I should keep on Dash's record?", "When did the vet last see Dash, and what for?", "Want me to add the vet's recheck to the calendar?", "Can you snap a photo of the vet's notes? I'll file it under Dash."],
    sampleQuestion: "Is Dash on any medication right now?",
  },
  {
    slug: "vaccines", name: "Vaccines and deworming", short: "Vaccines", color: "#6A4C93",
    covers: "Shot records with dates, products and lot numbers, when the next one is due, deworming and fecal egg counts, and a reminder before each due date.",
    features: [{"feature": "Vaccination records and due dates", "products": 89, "apps": 83, "sites": 6}, {"feature": "Deworming and fecal counts", "products": 51, "apps": 49, "sites": 2}],
    goesOnCalendar: ["Each vaccine due date (West Nile, rabies, flu/rhino, tetanus, strangles and others the vet gives)", "Deworming days", "Fecal egg count sample days"],
    helperName: "Vaccine and deworming helper", askLabel: "Ask the vaccine helper",
    exampleQuestions: ["When was Dash's last West Nile shot?", "Want a reminder 2 weeks before it's due?", "Does your vet give the spring shots, or do you give some yourself?", "Do you deworm on a schedule, or after a fecal egg count?", "When was the last fecal egg count for the barn?", "Should I put all six horses on the same spring vaccine day?", "Can you take a photo of the vaccine record? I'll read the dates in for you."],
    sampleQuestion: "When was Dash's last West Nile shot?",
  },
  {
    slug: "farrier", name: "Farrier and hoof care", short: "Farrier", color: "#5B6770",
    covers: "Shoeing and trim schedule, what was done each visit (reset, new shoes, pads), hoof notes and photos, and the farrier's contact and bill.",
    features: [{"feature": "Farrier and shoeing schedule", "products": 122, "apps": 109, "sites": 13}, {"feature": "Hoof and saddle-fit scanning", "products": 6, "apps": 6, "sites": 0}],
    goesOnCalendar: ["Farrier visits", "Next trim or reset (every few weeks, your choice)", "Lost-shoe follow-ups"],
    helperName: "Farrier helper", askLabel: "Ask the farrier helper",
    exampleQuestions: ["How many weeks between Dash's resets?", "Is Dash shod all the way around, fronts only, or barefoot?", "Who is your farrier, and how do they like to be booked: text or call?", "Want me to text the farrier the list for today's visit?", "Did Rio keep both front shoes after this weekend?", "Any hoof notes from today: pads, a crack, a sore spot?"],
    sampleQuestion: "How many weeks between Dash's resets?",
  },
  {
    slug: "dental", name: "Dental", short: "Dental", color: "#3D7A8A",
    covers: "Floats and dental exams, who did them, what they found, and when the next one is due.",
    features: [{"feature": "Dental records", "products": 33, "apps": 29, "sites": 4}],
    goesOnCalendar: ["Dental exam or float due"],
    helperName: "Dental helper", askLabel: "Ask the dental helper",
    exampleQuestions: ["When were Dash's teeth last floated?", "Who does your dental work: your vet or an equine dentist?", "Is anyone dropping feed or slow to eat?", "Want a yearly reminder for dental checks on all horses?", "Any notes from the last float, like a wolf tooth or a sharp point?"],
    sampleQuestion: "When were Dash's teeth last floated?",
  },
  {
    slug: "feed", name: "Feed and supplements", short: "Feed", color: "#8A6415",
    covers: "What each horse eats at each feeding (hay, grain, supplements, amounts), feed changes over several days, the feed room stock, and when to reorder.",
    features: [{"feature": "Feeding plans", "products": 59, "apps": 52, "sites": 7}, {"feature": "Supplement tracking", "products": 36, "apps": 30, "sites": 6}, {"feature": "Feed and supply inventory", "products": 30, "apps": 24, "sites": 6}, {"feature": "Feed ration calculator", "products": 2, "apps": 2, "sites": 0}],
    goesOnCalendar: ["Feed change steps (day 1 to day 10, your plan)", "Reorder hay, grain or supplements", "Supplement start and stop dates"],
    helperName: "Feed helper", askLabel: "Ask the feed helper",
    exampleQuestions: ["What does Dash get in the morning: hay, grain, supplements?", "How much hay does each horse get, roughly?", "Is Blue eating all of the new hay?", "Want me to write out a 10-day switch for the new feed?", "How many bags of grain are left in the feed room?", "Want a reminder when you're down to a week of hay?", "Any horse that needs soaked hay or no sugar?"],
    sampleQuestion: "Is Blue eating all of the new hay?",
  },
  {
    slug: "barn", name: "Barn, stalls and daily care", short: "Barn", color: "#6B5B3E",
    covers: "Stall and pasture assignments, turnout groups, the daily care checklist (feed, water, stalls, blankets), the arena schedule, tack, and barn upkeep.",
    features: [{"feature": "Boarding barn management", "products": 48, "apps": 39, "sites": 9}, {"feature": "Daily care checklist", "products": 36, "apps": 30, "sites": 6}, {"feature": "Turnout schedule", "products": 38, "apps": 27, "sites": 11}, {"feature": "Facility and stall map", "products": 5, "apps": 4, "sites": 1}, {"feature": "Arena booking", "products": 8, "apps": 8, "sites": 0}, {"feature": "Blanket advice by weather", "products": 6, "apps": 6, "sites": 0}, {"feature": "Tack inventory", "products": 1, "apps": 1, "sites": 0}, {"feature": "Barn cameras", "products": 1, "apps": 1, "sites": 0}],
    goesOnCalendar: ["Daily chores (morning and evening)", "Turnout groups by day", "Arena bookings", "Barn upkeep (fly system, water heaters, fence checks)"],
    helperName: "Barn helper", askLabel: "Ask the barn helper",
    exampleQuestions: ["How many stalls and pastures does Cedar Draw have?", "Who turns out with who?", "It's going down to 25 tonight. Blankets on for anyone?", "Who checks water in the evening?", "Want a daily checklist for morning and night chores?", "Is the arena drag on a set day?"],
    sampleQuestion: "It's going down to 25 tonight. Blankets on for anyone?",
  },
  {
    slug: "breeding", name: "Breeding and foaling", short: "Breeding", color: "#A0466E",
    covers: "Mare cycles and breeding dates, stallion bookings and semen orders, pregnancy checks, due dates, foaling records, and foal care (first shots, registration).",
    features: [{"feature": "Breeding records", "products": 77, "apps": 49, "sites": 28}, {"feature": "Foaling records and due dates", "products": 54, "apps": 33, "sites": 21}, {"feature": "Mare management", "products": 29, "apps": 26, "sites": 3}, {"feature": "Stallion management", "products": 40, "apps": 23, "sites": 17}, {"feature": "Stallion directory", "products": 9, "apps": 2, "sites": 7}, {"feature": "Order semen and check semen quality", "products": 3, "apps": 3, "sites": 0}],
    goesOnCalendar: ["Breeding dates", "Pregnancy checks (14, 30, 60 days, or your vet's plan)", "Pre-foaling vaccines", "Foaling due date", "Foal checks and first shots"],
    helperName: "Breeding helper", askLabel: "Ask the breeding helper",
    exampleQuestions: ["Which mares are you breeding this year?", "Who is Lacey bred to, and on what date?", "Was it live cover, fresh or frozen semen?", "When is Lacey's next pregnancy check?", "Lacey is about 60 days out. Want foal-watch reminders?", "Do you register foals with AQHA, APHA or someone else?"],
    sampleQuestion: "Lacey is about 60 days out. Want foal-watch reminders?",
  },
  {
    slug: "pedigree", name: "Pedigree and bloodlines", short: "Pedigree", color: "#2F6B4F",
    covers: "Sire and dam lines for each horse, a family tree, bloodline notes, and finding the right horse by name.",
    features: [{"feature": "Pedigree", "products": 66, "apps": 45, "sites": 21}, {"feature": "Registry name check and naming", "products": 1, "apps": 1, "sites": 0}],
    goesOnCalendar: ["Nothing on its own (registration deadlines go under Documents)"],
    helperName: "Pedigree helper", askLabel: "Ask the pedigree helper",
    exampleQuestions: ["Is this the right horse: SAMPLE BRISK ARROW, sorrel, foaled 2010?", "Want to see Dash's pedigree back three generations?", "Which bloodlines are you breeding for?", "Should I keep an eye out for horses with Sample Quiet Blaze or Sample Noble Falcon lines for sale?", "Want a pedigree page you can share with a buyer?"],
    sampleQuestion: "Is this the right horse: SAMPLE BRISK ARROW, sorrel, foaled 2010?",
  },
  {
    slug: "training", name: "Training and riding logs", short: "Training", color: "#1F5F8B",
    covers: "Rides and workouts (what you did, how long, how it went), GPS trail rides, run times at home, patterns and drills, wearables, rider safety check-ins, and videos for your coach.",
    features: [{"feature": "Training and workout log", "products": 60, "apps": 57, "sites": 3}, {"feature": "GPS ride tracking", "products": 65, "apps": 52, "sites": 13}, {"feature": "Trail maps and ride routes", "products": 64, "apps": 45, "sites": 19}, {"feature": "Performance analytics", "products": 47, "apps": 39, "sites": 8}, {"feature": "Wearables and sensors", "products": 24, "apps": 23, "sites": 1}, {"feature": "Rider safety, live location, fall alert", "products": 35, "apps": 21, "sites": 14}, {"feature": "Course walk and stride calculator", "products": 19, "apps": 19, "sites": 0}, {"feature": "Show pattern library", "products": 6, "apps": 5, "sites": 1}, {"feature": "Dressage tests: learn, read out, practise", "products": 16, "apps": 16, "sites": 0}, {"feature": "Audio lessons and riding intercom", "products": 9, "apps": 8, "sites": 1}, {"feature": "Remote coaching on rider videos", "products": 4, "apps": 4, "sites": 0}, {"feature": "Run timer and stopwatch", "products": 4, "apps": 2, "sites": 2}, {"feature": "Rider fitness programs", "products": 2, "apps": 1, "sites": 1}, {"feature": "Online training courses", "products": 8, "apps": 8, "sites": 0}],
    goesOnCalendar: ["Riding plan by day (for example: Mon slow work, Wed pattern, Fri rest)", "Rest days", "Lessons and clinics"],
    helperName: "Training helper", askLabel: "Ask the training helper",
    exampleQuestions: ["What did you work on with Pepper today?", "How did Rio feel on the left lead?", "Want a weekly plan for Pepper before the Jan 9 race?", "Do you want to log a time from today's practice run?", "Can you upload today's run video for your trainer?", "Want a check-in text if you're not back from a trail ride by a set time?"],
    sampleQuestion: "What did you work on with Pepper today?",
  },
  {
    slug: "lessons", name: "Lessons and appointments", short: "Lessons", color: "#4E6A2E",
    covers: "Booking lessons, clinics and training rides, arena time, and visits from vets, farriers and other pros, with reminders to everyone involved.",
    features: [{"feature": "Lesson and appointment booking", "products": 76, "apps": 60, "sites": 16}, {"feature": "Arena booking", "products": 8, "apps": 8, "sites": 0}, {"feature": "Directory of vets, farriers, trainers", "products": 30, "apps": 9, "sites": 21}],
    goesOnCalendar: ["Lessons and clinics", "Appointments with vets, farriers, dentists, chiropractors", "Arena times"],
    helperName: "Lessons helper", askLabel: "Ask the lessons helper",
    exampleQuestions: ["Do you give lessons, take lessons, or both?", "Which days and times are open for lessons this week?", "Want me to send a reminder the day before each lesson?", "Should lesson riders be able to pick a time themselves?", "Who is coming out this week: vet, farrier, chiropractor?"],
    sampleQuestion: "Who is coming out this week: vet, farrier, chiropractor?",
  },
  {
    slug: "entries", name: "Competition entries and show days", short: "Entries", color: "#C25B12",
    covers: "Finding events, entering online, nominations for futurities and incentives, stall and RV spots, rulebooks and medication rules, and a show-day plan worked back from your run time.",
    features: [{"feature": "Online event entries", "products": 86, "apps": 48, "sites": 38}, {"feature": "Public event calendar", "products": 62, "apps": 42, "sites": 20}, {"feature": "Incentive, futurity and run nominations", "products": 48, "apps": 18, "sites": 30}, {"feature": "Stall and RV reservations", "products": 12, "apps": 5, "sites": 7}, {"feature": "Show-day planner", "products": 11, "apps": 8, "sites": 3}, {"feature": "Rulebooks in the app", "products": 18, "apps": 7, "sites": 11}, {"feature": "Medication rules for competing", "products": 12, "apps": 9, "sites": 3}, {"feature": "Done-for-you entry service", "products": 6, "apps": 3, "sites": 3}, {"feature": "Event flyer import", "products": 3, "apps": 1, "sites": 2}, {"feature": "Events map", "products": 2, "apps": 0, "sites": 2}, {"feature": "Nominate a run for a bigger payout", "products": 6, "apps": 3, "sites": 3}, {"feature": "Health papers check at the show gate", "products": 2, "apps": 2, "sites": 0}],
    goesOnCalendar: ["Entry closing dates", "Event days and your run or draw times", "Nomination and futurity payment deadlines", "Stall and RV check-in"],
    helperName: "Entries helper", askLabel: "Ask the entries helper",
    exampleQuestions: ["Which events are you looking at for January?", "Entries for the Jan 9 race close Wednesday. Enter Pepper?", "Which division: 1D, 2D, 3D or 4D?", "Need a stall or an RV spot?", "Is Pepper nominated for any futurity or incentive?", "Want a show-day plan from your run time: feed, tack up, warm up?"],
    sampleQuestion: "Entries for the Jan 9 race close Wednesday. Enter Pepper?",
  },
  {
    slug: "results", name: "Results, earnings and standings", short: "Results", color: "#9A7B1C",
    covers: "Run times and placings for each horse and rider, money won, points and standings, and live results from the show.",
    features: [{"feature": "Results, placings and run times", "products": 185, "apps": 116, "sites": 69}, {"feature": "Earnings tracking", "products": 36, "apps": 19, "sites": 17}, {"feature": "Standings, rankings, leaderboards", "products": 29, "apps": 7, "sites": 22}, {"feature": "Live scores, start lists, follow a rider", "products": 23, "apps": 19, "sites": 4}, {"feature": "Payout and prize calculators", "products": 7, "apps": 4, "sites": 3}],
    goesOnCalendar: ["Results posted (follow-up after each event)", "Standings cut-off dates"],
    helperName: "Results helper", askLabel: "Ask the results helper",
    exampleQuestions: ["How did Pepper run this weekend? Time and placing?", "Did you win money? I'll add it to Pepper's total.", "Want me to pull your results from the event's results page?", "Which standings do you care about: NBHA district, WPRA, a local series?", "Want a heads-up when results are posted?"],
    sampleQuestion: "How did Pepper run this weekend? Time and placing?",
  },
  {
    slug: "travel", name: "Travel and hauling", short: "Travel", color: "#3E5C76",
    covers: "Coggins and health papers for each trip, a packing and hauling checklist, trailer upkeep, finding a hauler with room, overnight stops and stalls on the road, and roadside help.",
    features: [{"feature": "Travel and hauling checklists", "products": 24, "apps": 16, "sites": 8}, {"feature": "Coggins and health certificates", "products": 30, "apps": 24, "sites": 6}, {"feature": "Hauling load board", "products": 9, "apps": 5, "sites": 4}, {"feature": "Roadside help for trailers", "products": 3, "apps": 1, "sites": 2}, {"feature": "Horse-friendly travel stops", "products": 1, "apps": 1, "sites": 0}, {"feature": "Stall and RV reservations", "products": 12, "apps": 5, "sites": 7}, {"feature": "Health papers check at the show gate", "products": 2, "apps": 2, "sites": 0}],
    goesOnCalendar: ["Trips (leave and return)", "Coggins expiry dates", "Health certificate (CVI) dates before crossing state lines", "Trailer service (tires, brakes, floor)"],
    helperName: "Travel helper", askLabel: "Ask the travel helper",
    exampleQuestions: ["Dash's Coggins expires in 12 days. Book the vet?", "Is the Jan 9 race in Texas or out of state?", "Do you need a health certificate for this trip?", "Want my packing list for a 2-night haul?", "When were the trailer tires and floor last checked?", "Want me to find an overnight stop with stalls on the way?"],
    sampleQuestion: "Dash's Coggins expires in 12 days. Book the vet?",
  },
  {
    slug: "staff", name: "Staff and tasks", short: "Staff", color: "#55606E",
    covers: "Who does what and when: chore lists, task assignments, staff schedules and hours, who can see or change what, and barn messages.",
    features: [{"feature": "Task and chore assignment", "products": 60, "apps": 54, "sites": 6}, {"feature": "Staff schedules and payroll", "products": 15, "apps": 13, "sites": 2}, {"feature": "Roles and permissions", "products": 35, "apps": 27, "sites": 8}, {"feature": "Team or barn accounts", "products": 33, "apps": 30, "sites": 3}, {"feature": "Messaging", "products": 79, "apps": 60, "sites": 19}],
    goesOnCalendar: ["Staff shifts", "Assigned chores with due times", "Days off"],
    helperName: "Barn team helper", askLabel: "Ask the barn team helper",
    exampleQuestions: ["Who helps at the barn, and what does each person do?", "Who feeds on weekends?", "Want to send today's task list to the barn team?", "Should helpers see horse health notes, or just chores?", "Want a weekly hours summary for each helper?"],
    sampleQuestion: "Who feeds on weekends?",
  },
  {
    slug: "clients", name: "Boarders and clients", short: "Clients", color: "#2E6F73",
    covers: "Boarder and client horse owners, their horses, contracts and waivers, an owner view where they see their horse's updates, and messages to them.",
    features: [{"feature": "Owner or client portal", "products": 17, "apps": 14, "sites": 3}, {"feature": "Contracts, waivers, e-signatures", "products": 37, "apps": 18, "sites": 19}, {"feature": "Horse sales leads and CRM", "products": 5, "apps": 3, "sites": 2}],
    goesOnCalendar: ["Contract renewals", "Owner update days (for example, a photo and note every Friday)", "Client visits"],
    helperName: "Client helper", askLabel: "Ask the client helper",
    exampleQuestions: ["Do you board or train horses for other people?", "Who owns Tuff, and who pays his bills?", "Want owners to see their horse's vet and farrier visits?", "Should I send Tuff's owner a photo and an update on Fridays?", "Does each boarder have a signed boarding contract on file?"],
    sampleQuestion: "Should I send Tuff's owner a photo and an update on Fridays?",
  },
  {
    slug: "money", name: "Money: expenses, invoices and billing", short: "Money", color: "#2D6A2E",
    covers: "Expenses per horse (vet, farrier, feed, entries, fuel), invoices to owners and clients, monthly board billing, online payments, overdue reminders, reports, and a link to QuickBooks or Xero.",
    features: [{"feature": "Expense tracking", "products": 46, "apps": 44, "sites": 2}, {"feature": "Invoicing clients", "products": 66, "apps": 51, "sites": 15}, {"feature": "Online payments", "products": 40, "apps": 21, "sites": 19}, {"feature": "Recurring board billing", "products": 14, "apps": 12, "sites": 2}, {"feature": "Financial reports", "products": 32, "apps": 13, "sites": 19}, {"feature": "Accounting link (QuickBooks, Xero)", "products": 17, "apps": 11, "sites": 6}, {"feature": "Earnings tracking", "products": 36, "apps": 19, "sites": 17}],
    goesOnCalendar: ["Invoice due dates", "Monthly board billing day", "Overdue reminders", "Bills to pay (feed store, vet, farrier)"],
    helperName: "Money helper", askLabel: "Ask the money helper",
    exampleQuestions: ["Want to split today's farrier bill between Dash and Rio?", "Tuff's December board is 12 days overdue. Send a reminder?", "Which day of the month do you bill board?", "Should I add today's vet charge to the owner's next invoice?", "Do you use QuickBooks, Xero or neither?", "Want a monthly cost-per-horse report?"],
    sampleQuestion: "Tuff's December board is 12 days overdue. Send a reminder?",
  },
  {
    slug: "sales", name: "Sales and marketplace", short: "Sales", color: "#7A4E2D",
    covers: "Listing horses for sale or lease, sale photos and videos, buyer questions and leads, auctions and sale catalogs, and trailers, tack or property for sale.",
    features: [{"feature": "Classifieds and horses for sale", "products": 52, "apps": 24, "sites": 28}, {"feature": "Online auctions with bidding", "products": 33, "apps": 16, "sites": 17}, {"feature": "Sale catalogs with buyer notes", "products": 9, "apps": 4, "sites": 5}, {"feature": "Horse-to-buyer matching", "products": 5, "apps": 3, "sites": 2}, {"feature": "Price and prospect scoring", "products": 2, "apps": 2, "sites": 0}, {"feature": "Horse property listings", "products": 10, "apps": 5, "sites": 5}, {"feature": "Trailer listings", "products": 3, "apps": 1, "sites": 2}, {"feature": "Tack and supply shop", "products": 5, "apps": 4, "sites": 1}],
    goesOnCalendar: ["Buyer visits and test rides", "Pre-purchase exams", "Auction and sale dates", "Listing renewals"],
    helperName: "Sales helper", askLabel: "Ask the sales helper",
    exampleQuestions: ["Are any horses for sale or lease right now?", "Want me to write a sale ad for Blue from his record?", "Which price should I show, or 'call for price'?", "A buyer asked about Blue's vet records. Share them?", "Want a reminder to take new sale photos when his winter coat is out?"],
    sampleQuestion: "Want me to write a sale ad for Blue from his record?",
  },
  {
    slug: "documents", name: "Documents and registrations", short: "Documents", color: "#45504E",
    covers: "Registration papers, transfers, Coggins and health papers, membership cards, insurance papers, contracts, bills of sale, and any photo of a paper you want to keep and find again.",
    features: [{"feature": "Document storage", "products": 96, "apps": 81, "sites": 15}, {"feature": "Membership and horse ID cards", "products": 31, "apps": 11, "sites": 20}, {"feature": "Coggins and health certificates", "products": 30, "apps": 24, "sites": 6}, {"feature": "Contracts, waivers, e-signatures", "products": 37, "apps": 18, "sites": 19}, {"feature": "Registry name check and naming", "products": 1, "apps": 1, "sites": 0}],
    goesOnCalendar: ["Membership renewals (NBHA, WPRA, AQHA and others)", "Registration and transfer deadlines", "Document expiry dates"],
    helperName: "Documents helper", askLabel: "Ask the documents helper",
    exampleQuestions: ["Can you snap a photo of Dash's registration papers?", "Has Dash been transferred into your name?", "Which memberships do you need to renew this year?", "Want a reminder 30 days before each membership runs out?", "Do you have insurance on any horse? I can keep the papers here."],
    sampleQuestion: "Can you snap a photo of Dash's registration papers?",
  },
  {
    slug: "providers", name: "Vets, farriers and other pros", short: "Pros", color: "#5E4B8B",
    covers: "Your own list of vets, farriers, dentists, trainers, haulers and feed stores, with phone numbers, who serves which horse, and finding someone new near you.",
    features: [{"feature": "Directory of vets, farriers, trainers", "products": 30, "apps": 9, "sites": 21}, {"feature": "Messaging", "products": 79, "apps": 60, "sites": 19}],
    goesOnCalendar: ["Their visits show up under each area"],
    helperName: "Contacts helper", askLabel: "Ask the contacts helper",
    exampleQuestions: ["Who do you call for an emergency after hours?", "Is the same farrier used for every horse?", "Want me to find an equine dentist near Weatherford?", "Which feed store do you buy from?", "Want to save your hauler's number?"],
    sampleQuestion: "Who do you call for an emergency after hours?",
  },
  {
    slug: "calendar", name: "Calendar and reminders (all areas)", short: "Calendar", color: "#095751",
    covers: "One shared calendar for every horse and every area, a due-soon list, reminders by app, text or email, and sharing with your barn team, owners and family.",
    features: [{"feature": "Shared barn calendar", "products": 130, "apps": 96, "sites": 34}, {"feature": "Reminders and notifications", "products": 187, "apps": 162, "sites": 25}, {"feature": "Due-soon overview", "products": 41, "apps": 39, "sites": 2}, {"feature": "Public event calendar", "products": 62, "apps": 42, "sites": 20}],
    goesOnCalendar: ["Everything from the other areas, filtered by horse and area"],
    helperName: "Calendar helper", askLabel: "Ask the calendar helper",
    exampleQuestions: ["How early do you want reminders: the day before, a week before, or both?", "Text, email or app notifications?", "Who else should see the barn calendar?", "Want your Google or Apple calendar to show these too?", "Want a short list of what's due every morning?"],
    sampleQuestion: "How early do you want reminders: the day before, a week before, or both?",
  },
];

export const AREA_BY_SLUG = Object.fromEntries(AREAS.map((a) => [a.slug, a])) as Record<AreaSlug, Area>;
export const isAreaSlug = (s: string): s is AreaSlug => s in AREA_BY_SLUG;
export const areaOf = (s: string | null | undefined): Area | null => (s && isAreaSlug(s) ? AREA_BY_SLUG[s] : null);

/** How helpers work, in the words of the area list. */
export const HOW_HELPERS_WORK = "Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.";
