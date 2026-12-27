// Checked on 2026-12-27 against these pages, read through a page reader. Each step is there because one of them says it:
//   Rebecca Gimenez Husted, trailer safety handout (Humane Society expo): https://humanepro.org/sites/default/files/handouts/trailer-safety-husted-rebecca-1.pdf
//   The Horse, How to Handle Horse Trailering Emergencies: https://thehorse.com/1124508/how-to-handle-horse-trailering-emergencies/
//   The Horse, Emergencies on the Road: https://thehorse.com/128233/emergencies-on-the-road/
//   EquiMed, Be Prepared for Horse Trailering Accidents: https://equimed.com/news/general/be-prepared-for-horse-trailering-accidents
//   University of Maryland Extension FS-932 (window bars shut, water every 3 to 4 hours):
//     https://extension.umd.edu/sites/extension.umd.edu/files/publications/FS-932%20Safe%20Trailering%20and%20Transportation%20of%20Horses_0.pdf
//   Stay in the truck, belt on, call 911: https://portal.ct.gov/highwaysafetyoffice/traffic-safety-programs/stay-in-your-car
//     and https://www.michigan.gov/msp/divisions/ohsp/how-to-handle-a-roadside-emergency
// The sources differ on triangles and flares: Connecticut says don't set them out, Husted says do. So: only well away from traffic.
// Common sense with no page behind it: parking away from buildings and dry grass with the engine off, keeping your back to a way out,
// and writing down the place and taking photos for insurance. No vet or rescue trainer has read this list.
// The page is plain HTML with no data calls after it loads, so it keeps working with no signal.
export const GUIDES: { key: string; title: string; steps: string[] }[] = [
  { key: "flat", title: "Flat tire or breakdown", steps: [
    "Signal, slow down gently, and keep rolling to a safe spot like an exit or a parking lot, even on a flat. A ruined wheel can be replaced.",
    "If you can't get that far, pull onto the grass, as far from the white line as you safely can. Turn on your hazard lights.",
    "On a busy highway, stay in the truck with your seat belt on. Call 911 if you aren't well clear of traffic.",
    "Put out triangles or flares only if you can do it well away from traffic.",
    "Leave the horses in the trailer. It's the safest place for them near a road. Unload only if the trailer is on fire.",
    "Keep doors and window bars shut so no horse can come through. Offer water every 3 to 4 hours if you can do it safely.",
    "Don't change a tire beside a highway. Get to a parking lot first, or call your roadside service.",
  ] },
  { key: "down", title: "Horse down in the trailer", steps: [
    "Stop as soon as it's safe to pull over. Hazard lights on.",
    "Don't climb in with a struggling horse. You can be crushed or trapped.",
    "Look through the windows from outside, and keep your arms out too. Is the horse tied, trapped or bleeding?",
    "Keep the doors and windows shut. A scared horse can come right through an open one.",
    "Call a vet. Call 911 if you're on a highway, the horse is trapped, or anyone is hurt.",
    "Stay calm and quiet. A little hay can settle the other horses while you wait.",
    "Let the rescue crew cut ropes or open dividers. They have cutters on long poles to do it from outside.",
    "Don't unload beside a highway. If there's no other choice, ask the police to stop traffic first.",
  ] },
  { key: "fire", title: "Trailer fire or smoke", steps: [
    "Pull over away from buildings and dry grass. Turn the engine off.",
    "Get people out and away first. Never go into smoke or flames.",
    "Call 911 right away. Say there are horses on board.",
    "If it's safe, unload the horses right where you are and lead them well away from the fire and the road.",
    "A horse may refuse to walk past fire. Covering its eyes can help.",
    "Use a fire extinguisher only on a small fire you can put out from outside, and keep your back to an escape route.",
    "After a fire, have a vet check every horse, even if they seem fine.",
  ] },
  { key: "crash", title: "Accident", steps: [
    "Check people first. Call 911 and say horses are involved and how many.",
    "Turn on hazard lights. Put on a bright vest if you have one, and watch for passing cars.",
    "Leave the horses in the trailer and wait for the rescue crew, unless it's on fire. Don't open doors or windows.",
    "Never go into a wrecked or tipped trailer with live horses inside.",
    "Look at the horses from outside. Note any bleeding, and call a vet.",
    "Before any horse comes out, have a closed-in place ready, made from panels or parked cars, so none gets loose on the road.",
    "Write down the road, mile marker or exit, and take photos for insurance.",
  ] },
];

// One equine roadside-assistance service, website only. The page reader could not open the site, so it is not checked. No phone
// numbers: members look the number up there.
export const SERVICES = [{ name: "US Rider (equestrian roadside assistance)", url: "https://www.usrider.org" }];
