// Steps follow standard, widely published hauling-safety advice (stay with the rig, keep horses loaded near
// traffic, never get in with a struggling horse, people first in a fire or crash), as given by:
//   US Rider equestrian motor plan safety tips: https://www.usrider.org
//   NHTSA, towing a trailer: https://www.nhtsa.gov
//   University extension horse programs (for example Penn State Extension: https://extension.psu.edu)
// Only the sites are cited, not page addresses: the build machine's network blocked them, so specific pages
// could not be opened and checked. Have someone read these steps against those sources before launch.
// The page is plain HTML with no data calls after it loads, so it keeps working with no signal.
export const GUIDES: { key: string; title: string; steps: string[] }[] = [
  { key: "flat", title: "Flat tire or breakdown", steps: [
    "Signal, slow down gently, and pull as far off the road as you safely can, on level ground if you can.",
    "Turn on your hazard lights. Put out warning triangles behind the trailer if it's safe to walk there.",
    "On a busy highway, stay in the truck with your seat belt on and call for help.",
    "Leave the horses in the trailer. A loose horse near traffic is the biggest danger. Unload only if the trailer is on fire or unsafe.",
    "Open vents and windows for air. In hot weather, offer water through the window if you can do it safely.",
    "Call your roadside service, or 911 if you're blocking traffic or in a dangerous spot.",
    "Change a trailer tire only well off the road. Many haulers carry a drive-up tire ramp so the horses can stay loaded.",
  ] },
  { key: "down", title: "Horse down in the trailer", steps: [
    "Stop as soon as it's safe to pull over. Hazard lights on.",
    "Don't climb in with a struggling horse. You can be crushed or trapped.",
    "Talk quietly. Many horses get up on their own once the trailer stops moving.",
    "If the horse is tied and caught, pull the quick-release knot or cut the lead rope from outside if you can reach it safely.",
    "Open a divider or the escape door only if you can do it from outside without getting in the way of the horse.",
    "Call a vet. Call 911 if you're on a highway, the horse is trapped, or anyone is hurt.",
    "Don't unload on the side of a highway unless there's no other choice.",
  ] },
  { key: "fire", title: "Trailer fire or smoke", steps: [
    "Pull over away from buildings and dry grass. Turn the engine off.",
    "Call 911 right away. Say there are horses on board.",
    "Get people out and away first. Never go into smoke or flames.",
    "If it's safe, unload the horses and lead them well away from the fire and the road. Tie them to something solid, far from traffic.",
    "Use a fire extinguisher only on a small fire you can put out from outside, and keep your back to an escape route.",
    "After a fire, have a vet check every horse for smoke in the lungs, even if they seem fine.",
  ] },
  { key: "crash", title: "Accident", steps: [
    "Check people first. Call 911 and say horses are involved and how many.",
    "Turn on hazard lights. Put out warning triangles if it's safe.",
    "Leave horses in the trailer unless it's on fire, in water, or about to be hit. Loose horses near traffic cause more crashes.",
    "Look at the horses from outside. Note any bleeding, and call a vet.",
    "If you must unload, have halters and leads ready and a helper on each horse, and move them off the road.",
    "Write down the road, mile marker or exit, and take photos for insurance.",
  ] },
];

// One equine roadside-assistance service, website only. URL from the build brief; the build machine's network
// blocked it, so it is not verified there. No phone numbers: check the number on their site.
export const SERVICES = [{ name: "US Rider (equestrian roadside assistance)", url: "https://www.usrider.org" }];

