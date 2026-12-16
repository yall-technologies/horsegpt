// Our own short first-aid guide for horse owners. Written in our words for HorseGPT, not copied from anywhere.
// It is a guide for the first minutes while you wait for your vet, never a replacement for one. Every page links to
// the sources a vet or extension office would point you to. (Pure data, so the screens and tests share it.)

export type Source = { label: string; href: string };
export type FirstAidTopic = {
  slug: string; title: string; short: string; icon: "alert" | "heart" | "sun" | "help" | "shield";
  callNow: string[]; steps: string[]; dont: string[]; watch?: string[]; sources: Source[];
};

const AAEP: Source = { label: "American Association of Equine Practitioners (AAEP): horse owners", href: "https://aaep.org/horse-owners/" };
const UMN: Source = { label: "University of Minnesota Extension: horse health", href: "https://extension.umn.edu/horse-health" };
const EXT: Source = { label: "eXtension Horses: care and health", href: "https://horses.extension.org/" };

export const FIRST_AID_NOTE = "This is a guide for the first few minutes while help is on the way. It does not replace your vet. If you are unsure, call.";

export const FIRST_AID: FirstAidTopic[] = [
  {
    slug: "when-to-call-the-vet", title: "When to call the vet", short: "Which problems can wait for office hours and which can't.", icon: "help",
    callNow: [
      "Colic signs that last more than a few minutes: pawing, rolling, looking at the belly, sweating, no manure.",
      "Choke: feed or drool coming from the nose and a horse that is stretching its neck.",
      "A horse that will not put weight on a leg, or a leg that is bent the wrong way.",
      "A wound that spurts blood, goes deep, is near a joint, tendon, eye or the belly, or shows something that should be inside.",
      "Eye pain: the eye is shut, tearing hard, cloudy or swollen.",
      "A temperature of 103 °F (39.4 °C) or more, or a pulse over about 60 at rest.",
      "A horse that is down and will not get up, has a seizure, or staggers.",
      "Sore feet with a pounding pulse at the ankle (laminitis can get worse in hours).",
      "A mare in labor that is not moving along, or a foal that is not up and nursing within a few hours of birth.",
    ],
    steps: [
      "Take a few quick numbers if it is safe: temperature, pulse and breathing (see Vital signs).",
      "Call your vet and say what you see first, then the numbers. Short and clear works best.",
      "Write down the time you first noticed it and anything your horse ate or did before.",
      "Keep your horse calm, in a safe place, away from other horses, until help comes.",
      "Keep your phone on and near, and your vet's number and your barn's address where anyone can find them.",
    ],
    dont: ["Do not wait to see if it goes away when the signs are on the list above.", "Do not give pain medicine, such as a bute or banamine shot, before you talk to your vet: it can hide signs your vet needs to see."],
    watch: ["A horse that is just a bit off: eating less, quieter, a small swelling, or a mild cough. Call your vet's office the same day and ask what they want you to watch for."],
    sources: [AAEP, UMN, EXT],
  },
  {
    slug: "colic", title: "Colic signs", short: "Belly pain can turn serious fast. Know the signs and what to do first.", icon: "alert",
    callNow: [
      "Any colic signs that don't pass in about 15 minutes, or are strong at the start.",
      "Rolling, throwing itself down, or a belly that is getting bigger.",
      "Pulse above about 60 at rest, or pale or dark gums.",
      "No manure for hours, or no gut sounds on either side.",
      "A horse that was treated for colic before: call right away.",
    ],
    steps: [
      "Look for the signs: pawing, looking or biting at the sides, curling the lip, stretching out, lying down and getting up again, sweating, kicking at the belly, not eating, fewer or no manure piles.",
      "Call your vet now. Early calls help. Say what you see and give the numbers.",
      "Take feed and hay away. Leave water.",
      "Take the temperature, count the pulse and breaths, and write the numbers down with the time.",
      "Listen to the belly: put your ear to the flank, both sides. Quiet is worse than loud. Tell your vet what you hear.",
      "Keep your horse safe: if it wants to roll, a quiet walk on a lead can help, but stop if it is tired and let it rest if it settles. Do not wear yourself out or put yourself between the horse and a wall.",
    ],
    dont: ["Don't give medicine or drench with oil unless your vet says to.", "Don't walk the horse for hours: it does not cure colic and it tires your horse.", "Don't feed to see if it eats."],
    watch: ["After a mild case, your vet may say to feed small amounts and watch manure. Follow that plan."],
    sources: [AAEP, UMN, EXT],
  },
  {
    slug: "choke", title: "Choke", short: "Feed stuck in the throat. It is not like human choking: the horse can still breathe.", icon: "alert",
    callNow: ["Call your vet at the first sign. Most choke needs a vet's help, even if it seems to clear.", "Call again if your horse coughs after it, has a fever, or has a runny nose a day later: food can get into the lungs."],
    steps: [
      "Look for the signs: drooling, feed or green-tinged saliva from the nose or mouth, stretching and arching the neck, coughing, a lump along the left side of the neck, panic or standing still and anxious.",
      "Take away all feed, hay and water, and remove bedding that it could eat.",
      "Keep your horse calm and its head low. A quiet stall is better than a busy aisle.",
      "Call your vet and say when the horse last ate and what it was eating.",
      "Watch and note the time. Many cases clear by themselves in a few minutes, but still call.",
    ],
    dont: ["Don't try to push anything down the throat or pour water in.", "Don't give feed or water until your vet says it is safe.", "Don't let the head stay high."],
    watch: ["Soaked feed, slower eating (large smooth stones or a slow feeder in the bucket), and a dental check can lower the chance of another episode."],
    sources: [AAEP, UMN],
  },
  {
    slug: "wounds", title: "Wounds and bleeding", short: "How to stop bleeding, clean a small cut, and tell which ones need stitches.", icon: "shield",
    callNow: [
      "Blood that spurts or does not slow after about 10 minutes of firm pressure.",
      "A cut that goes deep, is longer than your thumb, or gapes open.",
      "Any wound near a joint, tendon sheath, eye, or on the belly or chest. A puncture, even if it looks small, especially on a leg.",
      "Heat, swelling, pus, a bad smell, or a horse that is lame on the leg after a wound.",
      "Anything stuck in the wound.",
      "Your horse has not had a tetanus shot in the last year: ask your vet.",
    ],
    steps: [
      "Stay safe: a hurt horse can kick or bolt. Have a calm helper hold your horse.",
      "Press a clean pad or cloth on the wound with firm, steady pressure. Keep pressing, don't peek. Add more cloth on top if it soaks through.",
      "For a leg, wrap the pad in place with a bandage, snug but not tight, and call your vet.",
      "Once the bleeding has stopped, rinse the wound with a lot of clean running water or sterile saline until it is clean.",
      "Take a photo with a coin or ruler next to it, so your vet can see the size.",
      "Keep the wound clean and dry, and check it every day for heat, swelling or pus.",
      "Ask your vet about a tetanus booster.",
    ],
    dont: ["Don't pull out anything stuck in the wound.", "Don't use strong chemicals or peroxide in a deep wound.", "Don't wrap a leg tightly or leave a wrap on for more than a day without checking.", "Don't pack a wound with creams or powder before the vet sees it."],
    sources: [AAEP, UMN, EXT],
  },
  {
    slug: "heat-stress", title: "Heat stress", short: "Hot, humid days and hard work can overheat a horse. Cool it down early.", icon: "sun",
    callNow: [
      "Temperature at or above 103 °F (39.4 °C) after resting 10 to 15 minutes, or still climbing.",
      "Stops sweating, or sweats a lot and seems dazed.",
      "Pulse that stays high after rest, or breathing that is fast and deep and doesn't slow.",
      "Stumbling, weakness, muscle tremors, dark urine, or going down.",
    ],
    steps: [
      "Stop work and get your horse into shade or a breeze right away.",
      "Hose or sponge cool water over the neck, chest, belly and legs, again and again. Scrape the water off and keep going: the scraped water carries the heat with it.",
      "Offer small sips of water often, and let it drink what it wants.",
      "Take the temperature every 10 minutes. Stop cooling when it is back around 101 to 102 °F.",
      "Put a fan on your horse if you have one.",
      "Call your vet for any horse that was well over normal, even if it seems to bounce back.",
    ],
    dont: ["Don't cover a hot horse with a blanket.", "Don't stop cooling just because the horse looks better: check the number.", "Don't ride on days when heat plus humidity add up to about 150 or more: add the air temperature in °F to the humidity percent."],
    watch: ["Salt, shade, fresh water, and fitness for the weather. Some horses (older, heavy, or with Cushing's disease) overheat more easily."],
    sources: [AAEP, UMN, EXT],
  },
];

export const topicBySlug = (slug: string) => FIRST_AID.find((t) => t.slug === slug) ?? null;
