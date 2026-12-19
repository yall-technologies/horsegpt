// Sample listings, sellers and state for the Wave 4 market stand-in (scripts/mock-wave4/market.mjs).
export const ME = "00000000-0000-4000-8000-000000000001";
export const S1 = "5e11e400-0000-4000-8000-000000000001";
 // Sample Ranch Performance Horses (claimed page)
export const S2 = "5e11e400-0000-4000-8000-000000000002";
 // Member 2201
export const S3 = "5e11e400-0000-4000-8000-000000000003";
 // Red Mesa Tack (business page)
export const P1 = "5e11e400-0000-4000-8000-0000000000a1";
export const P3 = "5e11e400-0000-4000-8000-0000000000a3";
export const THREAD = "80000000-0000-4000-8000-000000000704";
 // an existing sample conversation (mock-data-r8.mjs)
export const L = (n) => `1157e000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const SELLERS = {
  [S1]: { label: "Sample Ranch Performance Horses", slug: "sample-ranch-performance", profile: P1, rating: 4.7, reviews: 3 },
  [S2]: { label: "Member 2201", slug: null, profile: null, rating: 5, reviews: 1 },
  [S3]: { label: "Red Mesa Tack", slug: "red-mesa-tack", profile: P3, rating: 4.5, reviews: 2 },
  [ME]: { label: "Cedar Draw", slug: "cedar-draw-sample", profile: null, rating: null, reviews: 0 },
};
export const day = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
export const ahead = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
export const ph = (n, k = "horse") => [...Array(n)].map((_, i) => ({ path: `${S1}/sample/${k}-${i + 1}.svg`, alt: null }));
export function seed() {
  const base = { status: "active", description: null, price_mode: "fixed", animal_id: null, registry_horse_id: null, breed: null, sex: null, color: null,
    foal_year: null, height_hands: null, disciplines: [], sire: null, dam: null, details: {}, video_url: null, share_records: false, featured_until: null,
    expires_at: ahead(50), updated_at: null, profile_id: null };
  const x = (n, o) => ({ ...base, id: L(n), views: 40 + n * 17, created_at: day(n * 0.9), ...o, profile_id: SELLERS[o.seller_id]?.profile ?? null });
  return [
    x(1, { seller_id: S1, kind: "horse_sale", title: "Fast Lane Lucy, proven 1D barrel mare", price_cents: 4_500_000, price_mode: "obo", breed: "Quarter Horse", sex: "mare", color: "Bay",
      foal_year: 2017, height_hands: 15.1, disciplines: ["Barrel racing"], sire: "SAMPLE AMBER ECHO", dam: "SAMPLE GOLDEN FALCON", city: "Stephenville", state: "TX", featured_until: ahead(5),
      share_records: true, animal_id: "5a1e0000-0000-4000-8000-000000000001", photos: ph(4), video_url: "https://www.youtube.com/watch?v=sample",
      description: "Lucy has run 1D at weekend shows all season and clocks consistent on big and small patterns. She hauls, stalls and loads quietly, stands for the farrier and is current on vaccines and Coggins.\n\nShe is not a beginner horse. She wants a rider who can sit a hard first barrel. Videos and vet records on request, trials welcome at our place." }),
    x(2, { seller_id: S2, kind: "horse_sale", title: "Futurity prospect by Sample Rusty Drifter", price_cents: 1_250_000, breed: "Quarter Horse", sex: "filly", color: "Sorrel", foal_year: 2024, sire: "SAMPLE RUSTY DRIFTER",
      dam: "SAMPLE DASH MARE", city: "Ardmore", state: "OK", photos: ph(2), disciplines: ["Barrel racing"], description: "Nice minded two-year-old started under saddle, walk trot lope both ways. Nominated to several incentives." }),
    x(3, { seller_id: S1, kind: "horse_sale", title: "Kid-safe ranch gelding", price_cents: null, price_mode: "call", breed: "Quarter Horse", sex: "gelding", color: "Sorrel", foal_year: 2012, height_hands: 14.3,
      disciplines: ["Ranch", "Trail", "Youth"], city: "Weatherford", state: "TX", photos: ph(3), featured_until: ahead(20) }),
    x(4, { seller_id: S2, kind: "horse_sale", title: "Breakaway and heel horse, ready to haul", price_cents: 2_200_000, breed: "Quarter Horse", sex: "gelding", color: "Dun", foal_year: 2015,
      disciplines: ["Breakaway roping", "Team roping"], sire: "SAMPLE GOLDEN HOLLOW", city: "Hermiston", state: "OR", photos: ph(2) }),
    x(5, { seller_id: S1, kind: "horse_sale", title: "Paint mare, pole bending and youth", price_cents: 950_000, breed: "Paint", sex: "mare", color: "Palomino", foal_year: 2014,
      disciplines: ["Pole bending", "Youth"], city: "Abilene", state: "TX", photos: ph(2) }),
    x(6, { seller_id: S2, kind: "horse_lease", title: "Lease: 1D barrel gelding for the spring", price_cents: 65_000, breed: "Quarter Horse", sex: "gelding", color: "Gray", foal_year: 2013,
      disciplines: ["Barrel racing"], city: "Ocala", state: "FL", photos: ph(2), details: { terms: "Six months, stays at your barn, you cover shoeing and vet", days_per_week: 6 } }),
    x(7, { seller_id: S1, kind: "horse_share", title: "Half share: trail and ranch mare", price_cents: 30_000, breed: "Quarter Horse", sex: "mare", color: "Bay", foal_year: 2011,
      disciplines: ["Trail", "Ranch"], city: "Weatherford", state: "TX", photos: ph(1), details: { terms: "Tuesday, Thursday and one weekend day", days_per_week: 3 } }),
    x(8, { seller_id: S2, kind: "rehome", title: "Retired rope horse needs a pasture home", price_cents: 50_000, price_mode: "adoption_fee", breed: "Quarter Horse", sex: "gelding", color: "Sorrel",
      foal_year: 2004, city: "Amarillo", state: "TX", photos: ph(1), details: { rescue_org: false, requirements: "Pasture with a companion, light trail riding only" } }),
    x(9, { seller_id: S1, kind: "stallion_service", title: "2027 breedings: homebred sorrel stallion", price_cents: 150_000, breed: "Quarter Horse", sex: "stallion", color: "Sorrel", foal_year: 2016,
      sire: "SAMPLE LONE CREEK", city: "Stephenville", state: "TX", photos: ph(2), details: { methods: "Cooled or frozen", season: 2027 } }),
    x(10, { seller_id: S3, kind: "tack", title: "Martin barrel saddle, 14 in seat", price_cents: 285_000, price_mode: "obo", city: "Pueblo", state: "CO", photos: ph(2, "tack"),
      details: { category: "Saddle", condition: "Like new", size: "14 in seat, full QH bars", brand: "Martin Saddlery" } }),
    x(11, { seller_id: S3, kind: "tack", title: "Set of four sports medicine boots", price_cents: 12_000, city: "Pueblo", state: "CO", photos: ph(1, "tack"), details: { category: "Boots and wraps", condition: "Good", size: "Medium" } }),
    x(12, { seller_id: S3, kind: "equipment", title: "Ten 12-foot corral panels", price_cents: 190_000, city: "Pueblo", state: "CO", photos: ph(1, "panels"), details: { category: "Panels and gates", condition: "Good", size: "10 panels, 12 ft" } }),
    x(13, { seller_id: S2, kind: "trailer", title: "2019 Featherlite 3-horse living quarters", price_cents: 6_850_000, city: "Guthrie", state: "OK", photos: ph(2, "trailer"),
      details: { make: "Featherlite", year: 2019, horse_count: 3, living_quarters: true, hitch: "Gooseneck" } }),
    x(14, { seller_id: S1, kind: "trailer", title: "2 horse slant bumper pull", price_cents: 750_000, price_mode: "obo", city: "Weatherford", state: "TX", photos: ph(1, "trailer"),
      details: { make: "Sundowner", year: 2011, horse_count: 2, living_quarters: false, hitch: "Bumper pull" } }),
    x(15, { seller_id: S1, kind: "property", title: "40 acres with 12-stall barn and covered arena", price_cents: 125_000_000, city: "Weatherford", state: "TX", photos: ph(2, "barn"),
      details: { acres: 40, stalls: 12, arena: "Covered", house: "3 bed, 2 bath" } }),
    x(16, { seller_id: ME, kind: "horse_sale", title: "Pepper, palomino mare", price_cents: 1_800_000, price_mode: "obo", breed: "Quarter Horse", sex: "mare", color: "Palomino", foal_year: 2019,
      city: "Weatherford", state: "TX", photos: ph(2), disciplines: ["Barrel racing"], animal_id: "11111111-1111-4111-8111-000000000003", views: 212 }),
    x(17, { seller_id: ME, kind: "tack", title: "Breast collar and headstall set", price_cents: 22_000, status: "draft", city: "Weatherford", state: "TX", photos: [], details: { category: "Bridle or headstall", condition: "Good" } }),
    x(18, { seller_id: ME, kind: "trailer", title: "Old stock trailer", price_cents: 300_000, status: "sold", city: "Weatherford", state: "TX", photos: ph(1, "trailer") }),
  ];
}
export function seedState() {
  return {
    listings: seed(),
    saves: [{ user_id: ME, listing_id: L(2), created_at: day(1) }, { user_id: ME, listing_id: L(10), created_at: day(2) }, { user_id: ME, listing_id: L(18), created_at: day(9) }],
    alerts: [{ id: "a1e40000-0000-4000-8000-000000000001", owner_id: ME, label: "Horse for sale · Mare · Barrel racing · TX", created_at: day(20), last_matched_at: day(4),
      filters: { kind: "horse_sale", sex: "mare", discipline: "Barrel racing", state: "TX" } },
    { id: "a1e40000-0000-4000-8000-000000000002", owner_id: ME, label: "Trailer · up to $80,000", created_at: day(30), last_matched_at: day(1), filters: { kind: "trailer", maxPrice: 80000 } }],
    inquiries: [
      { id: "19000000-0000-4000-8000-000000000001", listing_id: L(16), buyer_id: S2, kind: "trial", body: "Could I come ride Pepper Saturday morning? I run 2D and want a mare that rates.", offer_cents: null, status: "open", dm_thread_id: THREAD, created_at: day(0.2) },
      { id: "19000000-0000-4000-8000-000000000002", listing_id: L(16), buyer_id: S1, kind: "offer", body: "We'd offer $16,000 and can pick her up next week.", offer_cents: 1_600_000, status: "open", dm_thread_id: THREAD, created_at: day(1.3) },
      { id: "19000000-0000-4000-8000-000000000003", listing_id: L(16), buyer_id: S3, kind: "question", body: "Is she current on Coggins and has she been X-rayed?", offer_cents: null, status: "answered", dm_thread_id: THREAD, created_at: day(3) },
      { id: "19000000-0000-4000-8000-000000000004", listing_id: L(1), buyer_id: ME, kind: "question", body: "Is Lucy still available?", offer_cents: null, status: "answered", dm_thread_id: THREAD, created_at: day(6) },
    ],
    leads: { "19000000-0000-4000-8000-000000000001": "new", "19000000-0000-4000-8000-000000000002": "offer", "19000000-0000-4000-8000-000000000003": "contacted" },
    reviews: [
      { id: "7e000000-0000-4000-8000-000000000001", seller_id: S1, reviewer_id: S2, listing_id: L(3), rating: 5, body: "Horse was exactly as described and they sent every video I asked for.", reply: "Thank you. Send us pictures of him at the ranch.", created_at: day(40) },
      { id: "7e000000-0000-4000-8000-000000000002", seller_id: S1, reviewer_id: S3, listing_id: L(5), rating: 5, body: "Easy to deal with. Trial went well.", reply: null, created_at: day(70) },
      { id: "7e000000-0000-4000-8000-000000000003", seller_id: S1, reviewer_id: "5e11e400-0000-4000-8000-000000000009", listing_id: L(14), rating: 4, body: "Trailer was clean. Took a while to hear back.", reply: null, created_at: day(120) },
    ],
  };
}
