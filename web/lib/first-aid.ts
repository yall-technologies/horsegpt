// Our own first-aid guide for horse owners, written in our words. It covers the first minutes while you wait for your
// vet and never replaces one. Each guide has: do now, don't, when to call the vet (red flags), what to tell the vet, and
// sources. The page for each guide says what we actually opened (SourceCheck) so nobody thinks a guide was checked when
// it was not. Pure data, so the screens and the tests share it.

export type Source = { label: string; href: string; checked?: string };
export type FirstAidTopic = {
  slug: string; title: string; short: string; icon: "alert" | "heart" | "sun" | "help" | "shield";
  /** The top line, for emergencies: do this first. */
  first?: string;
  doNow: string[];
  dont: string[];
  /** Red flags: call the vet now if any is true. */
  callVet: string[];
  tellVet: string[];
  /** Extra sections, for example wounds by body part. */
  parts?: { title: string; lines: string[] }[];
  afterward?: string[];
  sources: Source[];
  /** Plain words on how well the sources back this guide. */
  sourceNote: string;
};

const CHECKED = "checked 2026-12-16";
const UF: Source = { label: "University of Florida IFAS: first aid for horse owners (VM275)", href: "https://ask.ifas.ufl.edu/publication/VM275", checked: CHECKED };
const UMN: Source = { label: "University of Minnesota Extension: basic first aid for your horse and preparing for emergencies", href: "https://extension.umn.edu/horse-health/basic-first-aid-your-horse-and-preparing-emergencies", checked: CHECKED };
const PENN_COLIC: Source = { label: "Penn Vet New Bolton Center: colic, what you can do", href: "https://www.vet.upenn.edu/new-bolton-center/clinical-services/emergency-critical-care/colic-what-you-can-do/", checked: CHECKED };
const RUTGERS_ER: Source = { label: "Rutgers Cooperative Extension: exertional rhabdomyolysis (tying-up), FS1277", href: "https://esc.rutgers.edu/fact_sheet/5531/", checked: CHECKED };
const PURDUE_FOAL: Source = { label: "Purdue Extension: foaling (VA-26-W)", href: "https://www.extension.purdue.edu/extmedia/VA/VA-26-W.pdf", checked: CHECKED };
const OKSTATE_SNAKE: Source = { label: "Oklahoma State Extension: snake bites to people, pets and livestock", href: "https://extension.okstate.edu/programs/pest-and-hazard-management/snakes/snake-bites-to-people-pets-and-livestock.html", checked: CHECKED };
const AAEP: Source = { label: "American Association of Equine Practitioners (AAEP): horse owners", href: "https://aaep.org/horse-owners/", checked: "general index page only; the specific steps are not taken from it" };
const AAEP_VAX: Source = { label: "AAEP vaccination guidelines (tetanus is a core vaccine)", href: "https://aaep.org/resource/vaccination-guidelines/", checked: CHECKED };

export const FIRST_AID_NOTE = "This is a guide for the first few minutes while help is on the way. It does not replace your vet. If you are unsure, call.";
export const FIRST_AID_SOURCES_NOTE = "Every guide lists the sources we used. Where we could only confirm the basics, the guide says so.";

export const FIRST_AID: FirstAidTopic[] = [
  {
    slug: "when-to-call-the-vet", title: "When to call the vet", short: "Which problems can wait for office hours and which can't.", icon: "help",
    first: "If you are asking yourself whether to call, call.",
    doNow: [
      "Take the numbers if it is safe: temperature, pulse and breathing (see Vital signs on your horse's page).",
      "Call your vet and say what you see first, then the numbers. Short and clear works best.",
      "Write down the time you first noticed it and what your horse ate or did before.",
      "Keep your horse calm, in a safe place, away from other horses, until help comes.",
      "Keep your phone on and near. Keep your vet's number, an after-hours number and your barn's address where anyone can find them.",
    ],
    dont: ["Don't wait to see if it goes away when the signs below are on the list.", "Don't give pain medicine such as bute or banamine before you talk to your vet: it can hide signs your vet needs to see."],
    callVet: [
      "Colic signs that last more than 15 to 30 minutes, or that are strong at the start.",
      "Choke: feed or drool from the nose and a horse stretching its neck.",
      "A horse that will not put weight on a leg, or a leg bent the wrong way.",
      "A wound that bleeds heavily, goes deeper than the skin, is over a joint, on the back of a leg below the knee or hock, in the frog, or over the chest or belly. Any puncture.",
      "Anything wrong with an eye: squinting, tearing, cloudy, swollen, cut eyelid, or sudden blindness.",
      "A temperature of 103 °F (39.4 °C) or more, or a resting pulse over 60.",
      "A horse that is down and will not get up, has a seizure, or staggers.",
      "Sore feet with a pounding pulse at the ankle.",
      "A mare in labor that is not moving along, or a foal that is not nursing within 2 hours of birth.",
    ],
    tellVet: ["Your name, the barn address and a phone that will be answered.", "Which horse, its age and what it normally weighs.", "What you see, when it began, and the numbers: temperature, pulse, breathing, gum color.", "What your horse ate and when, and any medicine given."],
    sources: [UMN, UF, PENN_COLIC, AAEP],
    sourceNote: "The red flags come from the University of Minnesota, University of Florida and Penn Vet pages we opened.",
  },
  {
    slug: "colic", title: "Colic", short: "Belly pain can turn serious fast. Know the signs and what to do first.", icon: "alert",
    first: "Take away feed, keep water, and call your vet now.",
    doNow: [
      "Look for the signs: pawing, looking or biting at the sides, curling the lip, stretching out, lying down and getting up, sweating, kicking at the belly, not eating, fewer or no manure piles.",
      "Call your vet now. Early calls help.",
      "Take away all feed and hay. Leave water.",
      "Take the temperature, count the pulse and breathing, look at the gum color and listen to the gut on both sides. Write the numbers down with the time.",
      "Keep your horse safe. A short, quiet walk can help if it is safe for you, but stop if the horse is tired and let it rest if it settles. Ask your vet about walking.",
    ],
    dont: ["Don't give pain medicine or drench with oil unless your vet says to.", "Don't walk the horse for hours: it tires your horse and does not cure colic.", "Don't keep feeding to see if it eats.", "Don't stand where a rolling horse can crush you against a wall."],
    callVet: [
      "Signs last more than 15 to 30 minutes or are severe at the start.",
      "A pulse that stays over 60. A pulse over 60 with no gut sounds is an emergency.",
      "Gums that are dark, bright red, purple, pale or dry, or a capillary refill over 2 seconds.",
      "No gut sounds, or loud noisy gut sounds.",
      "Rolling, throwing itself down, or a belly that is getting bigger.",
      "No manure for hours.",
      "The horse had colic before, or signs seem better and then come back.",
    ],
    tellVet: ["How long the signs have lasted.", "When the last manure passed and what it looked like.", "When and what the horse last ate.", "Temperature, pulse, breathing, gum color, and what the gut sounds like.", "Any past colic, recent feed or weather change, or medicine given."],
    afterward: ["After a mild case, your vet may say to feed small amounts and watch manure. Follow that plan."],
    sources: [PENN_COLIC, UF, UMN],
    sourceNote: "The pulse over 60, gut sound, gum and what-to-tell-the-vet points come from Penn Vet; the feed and walking points are in the University of Florida and Minnesota pages.",
  },
  {
    slug: "choke", title: "Choke", short: "Feed stuck in the throat. The horse can still breathe, but it needs help.", icon: "alert",
    first: "Take away all feed and water and call your vet.",
    doNow: [
      "Look for drooling, feed or green-tinged saliva from the nose or mouth, stretching and arching the neck, coughing, and an anxious horse.",
      "Take away all feed, hay and water, and any bedding it could eat.",
      "Keep your horse calm with its head low. A quiet stall is better than a busy aisle.",
      "Call your vet and say when the horse last ate and what it ate.",
      "Note the time. Many cases clear by themselves, but still call.",
    ],
    dont: ["Don't push anything down the throat or pour water in.", "Don't offer feed or water until your vet says it is safe.", "Don't let the head stay high."],
    callVet: ["At the first sign. Most choke needs a vet even if it seems to clear.", "Coughing, a fever over 101.5 °F, a runny nose or poor appetite after it clears: feed can get into the lungs.", "Choke that lasts more than a few minutes, or a lump along the neck that stays."],
    tellVet: ["What and when the horse last ate (dry pellets, beet pulp, hay cubes?).", "How long it has lasted and whether any feed has come out.", "Temperature and breathing.", "When the horse last had its teeth done."],
    afterward: ["Soaked feed, slower eating (large smooth stones or a slow feeder) and a dental check can lower the chance of another episode."],
    sources: [UF, UMN],
    sourceNote: "University of Florida: remove all food and water, call the vet, watch for cough or fever above 101.5 °F afterward. University of Minnesota: remove food and water and keep the horse calm.",
  },
  {
    slug: "bleeding", title: "Heavy bleeding", short: "Direct pressure first. How much blood loss matters.", icon: "heart",
    first: "Press firmly on the bleeding with a thick pad and keep pressing. Call your vet.",
    doNow: [
      "Have a calm helper hold your horse. A hurt horse can kick or bolt.",
      "Press a thick, clean pad on the wound with firm, steady pressure. This is the most effective first step.",
      "Wrap a thick bandage around the pad if the wound is on a leg. Add more layers if blood soaks through. Don't take the pad off to look.",
      "Call your vet while you press.",
      "Look at the gums: pale or white gums can mean blood loss; gray, purple or dark blue can mean shock.",
    ],
    dont: ["Don't take off the bandage to clean the wound while it is bleeding.", "Don't use a tourniquet except as a last resort on a leg, and tell your vet the time you put it on.", "Don't give pain medicine before your vet says to."],
    callVet: ["Any heavy bleeding, or blood that spurts.", "Bleeding that does not slow after 10 minutes of firm pressure (our rule of thumb; the sources say to call right away for heavy bleeding).", "Pale, white, gray, purple or blue gums, weakness or collapse."],
    tellVet: ["Where the wound is and how big.", "How long it has bled and how much.", "Gum color, pulse and breathing.", "When the horse last had a tetanus shot."],
    sources: [UF, UMN],
    sourceNote: "University of Florida: direct pressure is the most effective first step, thick bandage, don't remove it to clean, tourniquet only as a last resort. University of Minnesota: gum colors. The 10-minute line is ours.",
  },
  {
    slug: "wounds", title: "Wounds, by where they are", short: "Cuts and scrapes: what you can handle, what needs stitches, and which spots are dangerous.", icon: "shield",
    first: "Control bleeding with pressure, then work out where the wound is.",
    doNow: [
      "Stay safe and have a calm helper hold your horse.",
      "Press a clean pad on the wound until bleeding stops.",
      "Once the bleeding has stopped, clip the hair if you can and rinse with a lot of clean tap water or sterile saline. Skip soaps.",
      "Take a photo with a coin or ruler beside it so your vet can see the size.",
      "Cover with a clean, dry bandage and check it every day for heat, swelling, pus or lameness.",
      "Ask your vet about a tetanus booster. Tetanus is a core vaccine.",
    ],
    dont: ["Don't pull out anything stuck in the wound.", "Don't spray, or put creams, ointment or powder on it before the vet sees it.", "Don't wrap a leg tightly or leave a wrap on more than a day without checking.", "Don't use peroxide in a deep wound."],
    callVet: [
      "Heavy bleeding, a deep wound, a flap of skin, or exposed bone.",
      "Any wound over a joint that bends.",
      "A wound on the back of a limb below the knee or hock, in the frog, or over the chest or belly.",
      "Any puncture, even a small one.",
      "Swelling, heat, pus, a bad smell, or lameness after a wound.",
      "Anything stuck in it, or no tetanus shot in the last year.",
    ],
    tellVet: ["Where it is, how big and how deep, with the photo.", "What caused it and how long ago.", "Whether the horse is lame and whether the wound bends with the joint.", "Date of the last tetanus shot."],
    parts: [
      { title: "Lower leg", lines: ["Little flesh covers tendons and joints here, so even a small cut can matter. Bandage after rinsing and have a vet look."] },
      { title: "Over a joint", lines: ["Always call. A cut into a joint can leak joint fluid (thin and sticky) and turns into infection fast. Don't probe it."] },
      { title: "Chest or belly", lines: ["Always call. Cover with a clean wet pad and keep your horse still. Do not push anything that is showing back in."] },
      { title: "Head and face", lines: ["Keep the horse's head still and away from walls. Anything near an eye needs a vet: see Eye injury."] },
      { title: "Body, shoulder, rump", lines: ["Superficial scrapes can often be rinsed and watched daily. Call if it gapes, is longer than your thumb, or swells."] },
    ],
    sources: [UF, UMN, AAEP_VAX],
    sourceNote: "University of Minnesota lists the call-the-vet spots (past the skin, heavy bleeding, over a joint, back of the limb below the knee or hock, frog, chest, belly). University of Florida: clean with saline or tap water, no soap, no sprays, creams or powders.",
  },
  {
    slug: "puncture", title: "Puncture to the sole or a joint", short: "Nails and stakes: small holes, big trouble. Leave the object in and call.", icon: "alert",
    first: "Do not pull out a nail or stake. Keep your horse still and call your vet.",
    doNow: [
      "Stop your horse from walking. Move it as little as you can.",
      "If a nail or object is stuck in a foot, leave it in. Mark the spot or take a photo of how deep and which way it sits.",
      "Call your vet and ask about pulling it. Your vet may want it left in for an X-ray.",
      "Keep the foot clean and dry. A clean padded boot or wrap is fine if your vet says so.",
      "Check the last tetanus date.",
    ],
    dont: ["Don't pull the object out until your vet says so.", "Don't make the horse walk on it.", "Don't poke or probe the hole.", "Don't wait to see if it is just a small hole."],
    callVet: ["Every puncture. Puncture wounds are the most dangerous and size doesn't matter.", "Lameness after a hole in the foot or a swelling near a joint.", "Thin, sticky, clear fluid from a wound near a joint."],
    tellVet: ["Where it is, how deep, what made it and how long ago.", "Whether the horse puts weight on the foot.", "Date of the last tetanus shot."],
    sources: [UMN, UF],
    sourceNote: "University of Minnesota: puncture wounds are the most dangerous and size doesn't matter; check with the vet before pulling out a nail; call for wounds in the frog or over a joint. The advice to leave a nail in for imaging is common vet practice and is stated as that.",
  },
  {
    slug: "eye-injury", title: "Eye injury", short: "Eyes go wrong fast. Don't wait.", icon: "alert",
    first: "Call your vet right away, then move your horse to a dark stall.",
    doNow: [
      "Call your vet now. Eye problems can get worse in hours.",
      "Move your horse to a dark, quiet stall so the eye is not hurt by light.",
      "If something is in the eye, you may flush with sterile saline or dilute betadine, from the inner corner outward.",
      "Keep the horse from rubbing the eye. A fly mask without hard edges can help. A sick-eye hood only if your vet supplies it.",
      "Take a photo.",
    ],
    dont: ["Don't force the lids open.", "Don't put chlorhexidine or alcohol near the eye: both are toxic to eyes.", "Don't put in any ointment or drops unless your vet says so.", "Don't wait."],
    callVet: ["Squinting, tearing, a closed eye, cloudy or blue eye, swelling, or a cut or torn eyelid.", "Sudden blindness.", "Anything wrong with the eye at all."],
    tellVet: ["Which eye, when it began, and what may have caused it.", "Any discharge and what color.", "Medicine already put in the eye."],
    sources: [UF, UMN],
    sourceNote: "University of Florida: flush with saline or dilute betadine, don't force lids open, chlorhexidine and alcohol are toxic to eyes, seek vet advice before ointment. University of Minnesota: call right away, dark stall.",
  },
  {
    slug: "tying-up", title: "Tying-up (muscle cramps after work)", short: "Stiff, hard muscles and sweating after exercise: stop now.", icon: "alert",
    first: "Stop work right now and keep your horse still.",
    doNow: [
      "Stop exercise right away. Don't walk the horse home if it is stiff: send for a trailer.",
      "Call your vet. A vet should always be consulted when tying-up is suspected.",
      "Keep your horse calm and let it stand. Offer water.",
      "If the horse is wet, gently rub it dry. Put on a blanket only if the weather needs it.",
      "Take temperature, pulse and breathing. Note the color of the urine.",
    ],
    dont: ["Don't keep working or walking the horse.", "Don't rub or massage hard muscles.", "Don't give pain medicine until your vet says to."],
    callVet: ["Every time: tying-up is a vet emergency when there is heavy sweating, reluctance to move or dark urine.", "Dark brown or reddish urine.", "A horse that will not move, or goes down."],
    tellVet: ["What work the horse was doing and for how long.", "When signs began (during or after).", "Temperature, pulse, breathing, urine color.", "Past episodes, feed and recent rest days."],
    afterward: ["Your vet will plan feed, rest and testing. Keep a note of what your horse ate and how hard it worked the day before."],
    sources: [RUTGERS_ER],
    sourceNote: "Rutgers: stop activity immediately, always consult a vet, treat as an emergency if heavy sweating, reluctance to move or dark urine, rub dry and blanket only if temperatures warrant. The \"don't rub the muscles\" line is common vet advice we could not confirm in these pages.",
  },
  {
    slug: "heat-stress", title: "Heat stress", short: "Hot, humid days and hard work can overheat a horse. Cool it down early.", icon: "sun",
    first: "Get into shade and start cooling water now.",
    doNow: [
      "Stop work and get your horse into shade or a breeze right away. Put a fan on it if you have one.",
      "Hose or sponge cool water over the neck, chest, belly and legs, again and again. Keep the water moving. Don't scrape it off, because the water carries the heat away.",
      "Offer water to drink.",
      "Take the temperature every 10 minutes. Stop cooling at about 101 to 102 °F.",
      "Call your vet for any horse that was well over normal, even if it bounces back.",
    ],
    dont: ["Don't cover a hot horse with a blanket.", "Don't withhold drinking water.", "Don't stop cooling because the horse looks better: check the number.", "Don't ride on days when the air temperature in °F plus the humidity percent adds up to 150 or more (a common rule of thumb, not from our sources)."],
    callVet: ["Temperature of 103 °F (39.4 °C) or more: 103 to 106 °F suggests heat exhaustion, 106 to 110 °F heat stroke.", "Stops sweating, or sweats heavily and seems dazed.", "A pulse and breathing that stay high after rest.", "Stumbling, weakness, tremors, dark urine, or going down."],
    tellVet: ["The temperature and the times you took it.", "How long and how hard the horse worked, and the weather.", "Pulse, breathing and gum color.", "How much it has drunk."],
    afterward: ["Shade, water, salt and fitness for the weather. Some horses (older, heavy, or with Cushing's disease) overheat more easily."],
    sources: [UF, UMN],
    sourceNote: "University of Florida: shade, fans, continuous cool water and don't scrape, temperature bands 103 to 106 and 106 to 110, stop cooling at about 101 to 102, don't withhold water. The 150 rule is common advice that we did not confirm.",
  },
  {
    slug: "laminitis", title: "Laminitis (sore feet)", short: "A pounding pulse and a horse that won't move: call now.", icon: "alert",
    first: "Call your vet now. Don't make your horse walk.",
    doNow: [
      "Call your vet now and say you are worried about laminitis.",
      "Keep your horse still. Stand it on soft ground such as deep shavings or sand if it can be done without walking far.",
      "Take away grain, rich hay and grass until your vet says otherwise.",
      "Feel the pulse at the ankle on each foot and the heat of each hoof. Write down what you find.",
      "Use the laminitis checklist and the Obel grade helper to describe it to your vet.",
    ],
    dont: ["Don't force the horse to walk.", "Don't give medicine unless your vet tells you to.", "Don't turn the horse out on grass."],
    callVet: ["Any of these: standing rocked back, a pounding pulse at the ankle, hot hooves, reluctance to move or pick up a foot, short stilted steps.", "Obel grade 3 or 4 (reluctant or refuses to move): call now."],
    tellVet: ["Which feet and how strong the pulse is, and the heat.", "The Obel grade, and when the signs began.", "Any past laminitis, Cushing's or insulin resistance, new feed or new grass.", "Recent steroid medicine or illness."],
    sources: [{ label: "The Horse: the Obel grading system", href: "https://thehorse.com/114874/", checked: CHECKED }, UMN],
    sourceNote: "The Obel scale is described at The Horse. The steps are conservative standard advice; the Penn Vet and extension pages we opened did not give a laminitis first-aid list, so we kept it to: call, don't move, soft footing, no grass.",
  },
  {
    slug: "fracture", title: "Broken leg or won't put weight on a leg", short: "Keep your horse still and splint before moving it.", icon: "alert",
    first: "Keep your horse still, call your vet, and do not move the horse until the leg is supported.",
    doNow: [
      "Keep your horse as calm and still as you can. Have a helper hold the lead.",
      "Call your vet now and tell them you suspect a broken leg.",
      "Ask your vet about a splint. A splint put on before moving the horse greatly improves the chance of repair. In the kit, a 6-inch PVC pipe split lengthwise is used.",
      "Wrap bleeding with a clean pressure bandage.",
      "Arrange a trailer and drive slowly and smoothly if your vet wants the horse moved.",
    ],
    dont: ["Don't make the horse walk on the leg.", "Don't give sedation or pain medicine unless your vet says to.", "Don't try to straighten the leg.", "Don't drive fast."],
    callVet: ["A leg bent the wrong way, bone showing, a swelling that grows fast, or a horse that will not put any weight on a leg."],
    tellVet: ["Which leg and what you see.", "What happened and when.", "Whether bone is showing or there is bleeding.", "Whether you can trailer."],
    sources: [UF, UMN],
    sourceNote: "University of Florida: restrain and calm the horse, apply a proper splint before transport, don't drive too quickly, sedation and pain medicine with caution. University of Minnesota: 6-inch PVC pipe splint in the kit.",
  },
  {
    slug: "cast", title: "Cast in the stall (stuck against a wall)", short: "A horse that can't get up because its legs are against a wall.", icon: "alert",
    first: "Keep out of the way of the legs and call your vet if the horse is hurt or exhausted.",
    doNow: [
      "Stay safe: a panicked horse kicks hard. Stand by the back, not in front of the legs.",
      "Calm your horse with a quiet voice. Many horses stop struggling and rest.",
      "If you can do it safely, use soft ropes or straps on the upper legs and gently turn the horse away from the wall. Get a helper. Don't pull the head.",
      "Call your vet if you can't free the horse in a few minutes.",
      "When it is up, check all four legs, the eyes and the skin for cuts and swelling. Walk it slowly.",
    ],
    dont: ["Don't put yourself between the horse and the wall.", "Don't pull on the head or neck.", "Don't force the horse to stand quickly if it is exhausted."],
    callVet: ["The horse can't be freed, can't get up after being freed, or is exhausted.", "Any wound, swelling or lameness.", "Fast breathing, sweating and signs of colic afterward."],
    tellVet: ["How long the horse was down and where.", "Which wounds or swellings you see.", "Pulse, breathing, temperature and how it walks."],
    sources: [AAEP],
    sourceNote: "UNKNOWN: we could not open a university page on casting; the steps are standard safe-handling advice and are marked general. Ask your vet to tell you what they want in your barn plan.",
  },
  {
    slug: "burns", title: "Burns and rope burn", short: "Cool it, keep it clean, and call for anything bigger than a scrape.", icon: "shield",
    first: "Cool the burn with plenty of cool running water.",
    doNow: [
      "Move the horse away from what burned it. Stay safe.",
      "Run cool (not ice cold) water over the burn for several minutes.",
      "Cover with a clean, dry, non-stick pad. Wrap lightly if on a leg.",
      "Call your vet for anything beyond a small, shallow rope burn.",
      "Check for pain, swelling and fluid weeping from the burn each day.",
    ],
    dont: ["Don't put butter, oil, ice or creams on a burn.", "Don't pop blisters or pull off skin.", "Don't wrap tightly."],
    callVet: ["A burn that is deep, wide, or on the face, eyes, belly or over a joint.", "A rope burn that cuts deep or goes around a leg.", "A horse that has breathed in smoke: coughing or fast breathing.", "Swelling, bad smell or fever later."],
    tellVet: ["What caused it, how big it is and where.", "Date of the last tetanus shot.", "Pulse and breathing."],
    sources: [AAEP, UMN],
    sourceNote: "UNKNOWN: we did not open a burn page. These steps are standard first aid and are marked general. The wound-care points (clean dry bandage, no creams before the vet) match University of Florida and Minnesota.",
  },
  {
    slug: "snake-bite", title: "Snake bite", short: "Face bites are the danger: swelling can close the airway.", icon: "alert",
    first: "Call your vet now. Keep your horse calm and still.",
    doNow: [
      "Move your horse away from the snake. Don't try to catch or kill it.",
      "Call your vet. A bite on the face needs a vet as soon as possible.",
      "Keep your horse calm and quiet. Less movement slows the spread.",
      "If the face is swelling, your vet may tell you to place a tube in each nostril to keep the airway open: ask on the phone.",
      "Note the time of the bite and take a photo of the bite and the swelling.",
    ],
    dont: ["Don't put on a tourniquet.", "Don't cut the bite or try to suck out the venom.", "Don't use ice aggressively.", "Don't try to capture or kill the snake."],
    callVet: ["Any bite or suspected bite.", "Swelling of the face or nose, noisy breathing or struggling to breathe.", "Weakness, bleeding or collapse."],
    tellVet: ["Where the bite is and when it happened.", "What snake it was if you know.", "How fast swelling is growing and the breathing."],
    sources: [OKSTATE_SNAKE, UF],
    sourceNote: "Oklahoma State: face bites need a vet fast, swelling can close the airway, no tourniquet, don't cut or suck. University of Florida: nostril tubes if face swells; no tourniquet, venom extraction, bite excision or aggressive icing.",
  },
  {
    slug: "allergic-reaction", title: "Allergic reaction and hives", short: "Welts, swelling or trouble breathing after a bite, feed or medicine.", icon: "alert",
    first: "If breathing is hard or the face is swelling, call your vet now.",
    doNow: [
      "Move the horse away from what might have caused it (new feed, fly spray, medicine, insects).",
      "Take the temperature, pulse and breathing.",
      "Call your vet for any widespread hives, face swelling or breathing trouble.",
      "Keep the horse calm and in the shade, with water.",
      "Take photos of the welts to show your vet.",
    ],
    dont: ["Don't give more of whatever was just given.", "Don't give your own medicine.", "Don't wait if there is breathing trouble."],
    callVet: ["Trouble breathing, noisy breathing, or swelling of the face, lips or nose.", "Hives all over, or fever.", "Weakness, collapse, or gums that are pale or blue.", "A reaction soon after a shot or medicine."],
    tellVet: ["What came before it: new feed, bite, shot or medicine, and when.", "Where the welts are and how many.", "Pulse and breathing."],
    sources: [AAEP, UF],
    sourceNote: "UNKNOWN: we did not open a page on hives or allergic reactions. The steps are general and marked so. University of Florida confirms nostril tubes when the face swells (snake bite).",
  },
  {
    slug: "foaling", title: "Foaling trouble", short: "Labor that stalls, a red bag, a foal that won't stand or nurse.", icon: "heart",
    first: "If a red, velvety bag shows before the foal: tear it open at once. If labor stalls, call your vet.",
    doNow: [
      "Watch, don't help, in a normal birth. Stage 1 lasts 1 to 2 hours.",
      "Look at the first sight of the foal: front feet first, soles down, head between the legs.",
      "Red bag: a red, velvety membrane showing before the foal's feet means the placenta has come loose early. Open it quickly. The Purdue guide says there is no time to call first.",
      "Call your vet if the foal does not come within about 20 to 30 minutes of the water breaking, or if stage 1 goes past 2 hours.",
      "After birth: the foal should stand in about an hour, nurse by 2 hours, and the mare should pass the placenta by 3 hours.",
    ],
    dont: ["Don't pull hard on a foal that is stuck.", "Don't cut the cord with scissors: let it break.", "Don't leave a mare in trouble to wait."],
    callVet: ["Stage 1 goes past 2 hours, or stage 2 is not progressing within 15 to 30 minutes.", "The toes point down, or no front feet and head show.", "A red bag. Open it, then call.", "A foal not standing by about 1 hour or not nursing by 2 hours.", "Placenta not passed by 3 hours."],
    tellVet: ["The mare's age and how many foals she has had.", "When the water broke and what has shown.", "How long the labor has lasted.", "Whether the foal is up and nursing."],
    sources: [PURDUE_FOAL],
    sourceNote: "Purdue Extension: stage 1 and 2 timing, red bag, foal standing by about 1 hour, nursing by 2 hours, placenta by 3 hours. The cord advice is common practice and is not from the page.",
  },
  {
    slug: "trailer-accident", title: "Trailer accident", short: "After a wreck or a horse down in the trailer.", icon: "alert",
    first: "Get people safe, then call for help and a vet.",
    doNow: [
      "Make sure people are safe and call 911 if anyone is hurt.",
      "Keep the horses inside the trailer if the road is not safe. A loose horse near traffic is a danger.",
      "Call your vet and a second trailer. Have your emergency card ready.",
      "Don't unload until the area is safe and you have two handlers.",
      "Check each horse: legs, head, eyes, wounds, pulse, breathing and gum color. Write down what you find.",
    ],
    dont: ["Don't unload a horse onto a road.", "Don't give medicine unless your vet says to.", "Don't assume a calm horse is fine: shock hides injury."],
    callVet: ["Every horse involved, even if it seems fine.", "Bleeding, a limb that won't bear weight, a horse that is down, or breathing trouble.", "Signs of shock: pale or gray gums, a fast pulse, sweating, trembling."],
    tellVet: ["Where you are and the nearest road marker.", "How many horses and what each looks like.", "Whether a horse is down or cast in the trailer.", "Pulse, breathing and gums for each."],
    sources: [UMN, UF],
    sourceNote: "UNKNOWN: we did not open a page on trailer accidents. Steps are general safety advice and are marked so. The check of gums, pulse and wounds follows the University of Minnesota page.",
  },
];

export const topicBySlug = (slug: string) => FIRST_AID.find((t) => t.slug === slug) ?? null;

// ---------------------------------------------------------------- first-aid kit
export type KitItem = { id: string; name: string; why: string; stockName: string };
/** Kit contents from the University of Minnesota and University of Florida pages. stockName is the name to look for on the Stock page. */
export const KIT: KitItem[] = [
  { id: "thermo", name: "Digital thermometer, with a string and clip", why: "A resting temperature is the first number your vet asks for.", stockName: "Thermometer" },
  { id: "steth", name: "Stethoscope", why: "To count the pulse and listen to the gut.", stockName: "Stethoscope" },
  { id: "light", name: "Flashlight with spare batteries", why: "For eyes, wounds and night calls.", stockName: "Flashlight" },
  { id: "gloves", name: "Disposable gloves", why: "For cleaning and checking wounds.", stockName: "Exam gloves" },
  { id: "saline", name: "Sterile saline", why: "Flushes wounds and eyes.", stockName: "Sterile saline" },
  { id: "syringe", name: "Large clean syringe (20 cc or bigger), no needle", why: "To flush a wound.", stockName: "Syringe 20cc" },
  { id: "betadine", name: "Betadine (povidone-iodine), diluted to weak tea", why: "To clean around a wound. Not near the eyes.", stockName: "Betadine" },
  { id: "pads", name: "Non-stick pads and gauze", why: "Cover wounds and press on bleeding.", stockName: "Telfa pads" },
  { id: "roll", name: "Cotton roll or sheet cotton", why: "Pad under a bandage.", stockName: "Roll cotton" },
  { id: "vetwrap", name: "Self-sticking wrap (Vetrap) and elastic tape", why: "Holds the bandage on.", stockName: "Vetrap" },
  { id: "diapers", name: "Baby diapers or other thick pads", why: "Soak up blood and give a thick pressure pad.", stockName: "Diapers" },
  { id: "duct", name: "Duct tape", why: "Holds a foot wrap and a splint.", stockName: "Duct tape" },
  { id: "hemostat", name: "Hemostats and pliers", why: "Pull a splinter, or a nail only if your vet says so.", stockName: "Hemostats" },
  { id: "scissors", name: "Blunt-tipped scissors", why: "Cut bandage, clip hair.", stockName: "Scissors" },
  { id: "pvc", name: "Splint: 6-inch PVC pipe split lengthwise", why: "Support a broken leg before moving.", stockName: "PVC splint" },
  { id: "eye", name: "Eye wash or sterile eye saline", why: "Flush the eye while you wait for the vet.", stockName: "Eye wash" },
  { id: "hose", name: "Cut piece of garden hose", why: "A short piece to keep a nostril open if the face swells.", stockName: "Hose piece" },
  { id: "twitch", name: "Twitch or a rope halter", why: "Safe restraint with a vet's approval.", stockName: "Twitch" },
  { id: "bowl", name: "Unbreakable bowl", why: "Soak a foot or hold saline.", stockName: "Bucket small" },
  { id: "map", name: "Vet number, after-hours number and the route to the nearest equine hospital", why: "Write it on the emergency card.", stockName: "Emergency card" },
];
export const KIT_NOTE = "Your vet may add medicine such as pain relief to the kit. Ask what to keep and how to use it. Never give it before you have talked to your vet.";

/** How many kit items are ticked and which are missing. */
export function kitStatus(have: Iterable<string>): { have: number; total: number; missing: KitItem[] } {
  const h = new Set(have);
  const missing = KIT.filter((k) => !h.has(k.id));
  return { have: KIT.length - missing.length, total: KIT.length, missing };
}
