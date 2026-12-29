// Makes made-up test papers of several kinds. Every horse, person, shop, vet, lab and number is made up.
// node make-papers-any.cjs build <count> <seed> <out.json>   papers to build with
// node make-papers-any.cjs final <count> <seed> <out.json>   a third style, made after the reader was finished
// node make-papers-any.cjs held <count> <seed> <out.json>    other layouts, words and damage, used only for the final check
const { chromium } = require("playwright"), fs = require("fs");
const [, , SET, COUNT, SEED, OUT] = process.argv, last = SET === "final", held = SET !== "build";
let s = Number(SEED); const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const of = (a) => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), p2 = (n) => String(n).padStart(2, "0");
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (from, to) => { const d = new Date(Date.parse(from) + Math.floor(rnd() * (Date.parse(to) - Date.parse(from)) / 864e5) * 864e5); return d.toISOString().slice(0, 10); };
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const styles = last ? [(y, m, d) => `${p2(m)}/${p2(d)}/${String(y).slice(2)}`, (y, m, d) => `${MON[m - 1]} ${p2(d)}, ${y}`, (y, m, d) => `${m}/${d}/${y}`] : held ? [(y, m, d) => `${m}/${d}/${y}`, (y, m, d) => `${MON[m - 1].slice(0, 3)} ${d}, ${y}`, (y, m, d) => `${p2(d)} ${MON[m - 1].slice(0, 3)} ${y}`, (y, m, d) => `${p2(m)}-${p2(d)}-${y}`] : [(y, m, d) => `${p2(m)}/${p2(d)}/${y}`, (y, m, d) => `${y}-${p2(m)}-${p2(d)}`, (y, m, d) => `${MON[m - 1]} ${d}, ${y}`];
const show = (iso, st) => st(...iso.split("-").map(Number));
const horse = () => (held ? of(["SAMPLE", "MOCK"]) : "TEST") + " " + of(held ? ["WILLOW", "RANGER", "OPAL", "BANJO", "SADIE", "FLINT"] : ["COPPER", "PEPPER", "DAISY", "SCOUT", "HAZEL", "DUSTY"]) + (rnd() < 0.4 ? " " + of(["BAR", "MOON", "JACK"]) : "");
const vet = () => "Dr. " + of(["Alex", "Riley", "Morgan", "Quinn"]) + " Example";
const lab = () => of(held ? ["Nowhere County Diagnostic Center", "Fictional Falls Animal Lab"] : ["Sample Valley Test Laboratory", "Make Believe Veterinary Lab"]);
// Tick boxes drawn as squares, marked in different ways, before or after the word, in a row or under each other.
const tick = (list, on, before, stacked) => list.map((w) => { const how = of(held ? ["cross", "check"] : ["cross", "check", "full"]), svg = `<svg width="20" height="20" style="vertical-align:-3px"><rect x="1.5" y="1.5" width="17" height="17" fill="none" stroke="#111" stroke-width="1.6"/>${w === on ? { cross: '<path d="M4 4L16 16M16 4L4 16" stroke="#111" stroke-width="2.4"/>', check: '<path d="M4 10L9 15L17 3" stroke="#1a2a70" stroke-width="2.8" fill="none"/>', full: '<rect x="5" y="5" width="10" height="10" fill="#111"/>' }[how] : ""}</svg>`; return before ? `${svg} ${w}` : `${w} ${svg}`; }).join(stacked ? "<br>" : " &nbsp;&nbsp;&nbsp; ");
const LAY = {
  table: (rows) => `<table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>`,
  boxes: (rows) => `<div class=grid>${rows.map(([k, v]) => `<div class=box><small>${k}</small><b>${v || "&nbsp;"}</b></div>`).join("")}</div>`,
  lines: (rows) => rows.map(([k, v]) => `<p class=line>${k}: ${v}</p>`).join(""),
  under: (rows) => rows.map(([k, v]) => `<p class=line>${k} <span class=rule>${v || "&nbsp;"}</span></p>`).join(""),
  wide: (rows) => { let h = "<table>"; for (let i = 0; i < rows.length; i += 2) h += `<tr>${[rows[i], rows[i + 1] ?? ["", ""]].map(([k, v]) => `<td>${k}</td><td>${v}</td>`).join("")}</tr>`; return h + "</table>"; },
};
const layout = () => of(held ? ["under", "wide", "table", "boxes"] : ["table", "boxes", "lines"]), shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const M = {
  coggins(n) {
    const st = of(styles), drawn = day("2026-02-10", "2026-12-15"), how = n % 8, L = layout();
    const title = of(last ? ["Report of Equine Infectious Anemia Test", "OFFICIAL COGGINS TEST FORM", "Equine Infectious Anemia (EIA) Laboratory Report"] : held ? ["Coggins (EIA) Laboratory Report", "Equine Infectious Anemia Test Form", "EIA TEST CERTIFICATE"] : ["EQUINE INFECTIOUS ANEMIA LABORATORY TEST", "Coggins Test Report", "EIA Laboratory Report"]);
    const drawnL = of(last ? ["Date of collection", "Sample taken on", "Blood drawn", "Date drawn"] : held ? ["Date sample taken", "Blood sample date", "Date of blood draw", "Collected on"] : ["Date blood drawn", "Date collected", "Date bled", "Sample date"]), resL = of(last ? ["Laboratory result", "EIA test result", "Test results", "Results"] : held ? ["Lab result", "Result of test", "Test result", "Interpretation"] : ["Test results", "Result", "Findings"]);
    let result = "negative", text = of(["Negative", "NEGATIVE"]), expires = null, noDate = false, note = "";
    if (how === 1) { result = "positive"; text = of(["POSITIVE", "Positive"]); }
    if (how === 2 || how === 6) { const on = how === 2 ? of(["Negative", "Positive"]) : "Negative"; result = on.toLowerCase(); text = tick(rnd() < 0.5 ? ["Negative", "Positive"] : ["Positive", "Negative"], on, held ? rnd() < 0.5 : true, L !== "lines" && L !== "under" && rnd() < 0.5); }
    if (how === 3) { result = ""; text = of(last ? ["Negative - pending confirmation", "No result, sample broken", "Weak positive, retest"] : held ? ["Negative, preliminary only", "Sample not suitable, resubmit", "Suspect, retest needed"] : ["PENDING", "INCONCLUSIVE, retest", "Negative (preliminary)"]); }
    if (/^Weak positive/.test(text)) result = "positive"; // an unsure positive counts as positive: the member is told to call the vet
    if (how === 4) expires = plus(drawn, held ? 180 : 365);
    if (how === 5) noDate = true;
    if (how === 7) { if (rnd() < 0.5) { result = ""; text = ""; } else note = held ? "<p>If positive, the horse must be kept apart and the state vet called.</p>" : "<p>Any positive horse must be reported to the state veterinarian.</p>"; }
    const rows = shuffle([["Accession", `${of(["AB", "KT", "ZR"])}-${int(1000, 9999)}`], ["Laboratory", lab()], ["Horse", horse()], ["Veterinarian", vet()], ["Method", of(["ELISA", "AGID"])], ["Date reported", show(plus(drawn, int(2, 6)), st)], ...(noDate ? [] : [[drawnL, show(drawn, st)]]), [resL, text], ...(expires ? [[of(last ? ["Expiration date", "Valid until"] : held ? ["Good until", "Valid through"] : ["Expires", "Valid until"]), show(expires, st)]] : [])]);
    return { title, body: LAY[L](rows) + note, said: /svg/.test(text) ? (result === "negative" ? "Negative" : "Positive") : text, fields: { test_date: noDate ? null : drawn, good_until: expires, result }, good: result === "negative" && !noDate && (expires ?? plus(drawn, 365)) >= "2026-12-28", paper: "coggins" };
  },
  registration(n) {
    const st = of(styles), foaled = day("2008-01-10", "2024-05-30"), name = horse(), number = held ? `${of(["R", "H"])}${int(100000, 999999)}` : String(int(1000000, 5999999)), color = of(["Sorrel", "Bay", "Palomino", "Buckskin", "Gray"]), sex = of(["Mare", "Gelding", "Stallion"]), ticks = n % 3 === 1;
    const rows = [[of(held ? ["Name of horse", "Horse's name"] : ["Registered name", "Name"]), name], [of(held ? ["Reg. No.", "Certificate no."] : ["Registration number", "Registration No."]), number], [of(held ? ["Date of birth", "Born"] : ["Date foaled", "Foaling date"]), show(foaled, st)], ["Sex", ticks ? tick(["Stallion", "Mare", "Gelding"], sex, true, false) : sex], [of(["Color", "Colour"]), color], ["Sire", "MADE UP SIRE"], ["Dam", "PRETEND DAM"], ["Owner", "Pat Example"], ["Date issued", show(plus(foaled, 200), st)]];
    return { title: of(last ? ["Horse Registration Certificate", "CERTIFICATE OF REGISTRATION"] : held ? ["Registration Certificate", "REGISTRATION PAPERS"] : ["CERTIFICATE OF REGISTRATION", "Official Registration Certificate"]), body: LAY[layout()](rows), fields: { name, number, foaled, sex: sex.toLowerCase(), color }, paper: "registration" };
  },
  receipt() {
    const st = of(styles), date = day("2026-01-05", "2026-12-20"), items = Array.from({ length: int(2, 4) }, () => [of(held ? ["Fly spray", "Halter", "Salt block"] : ["Oats 50 lb", "Alfalfa cubes", "Lead rope", "Hoof pick"]), int(300, 9900) / 100]), sub = items.reduce((n, [, v]) => n + Math.round(v * 100), 0), tax = Math.round(sub * 0.07), total = (sub + tax) / 100, f = (c) => `$${(c / 100).toFixed(2)}`;
    const rows = [["Date", show(date, st)], ["Receipt no.", String(int(10000, 99999))], ...items.map(([k, v]) => [k, `$${v.toFixed(2)}`]), ["Subtotal", f(sub)], ["Tax", f(tax)], [of(held ? ["Total paid", "Amount paid"] : ["Total", "TOTAL"]), f(sub + tax)], ["Card", "ending 0000"]];
    return { title: of(last ? ["Farm Supply Invoice", "RECEIPT"] : held ? ["Tack Shop Receipt", "INVOICE"] : ["SALES RECEIPT", "Feed Store Receipt"]), body: LAY[of(held ? ["table", "under"] : ["table", "lines"])](rows), fields: { date, total: String(total) }, paper: "receipt" };
  },
  // Papers of other kinds that carry some of the same words. Asked whether they are a Coggins or a registration certificate.
  other(n) {
    const st = of(styles), d = day("2026-02-01", "2026-12-20"), L = layout();
    const [title, rows, paper] = (last ? [["VETERINARY INVOICE", [["Horse", horse()], ["Date of visit", show(d, st)], ["Coggins test", "$45.00"], ["Farm call", "$60.00"], ["Total", "$105.00"]], "coggins"], ["BOARDING AGREEMENT", [["Horse", horse()], ["Start date", show(d, st)], ["Negative Coggins", "Required every 12 months"], ["Monthly fee", "$450.00"], ["Owner", "Pat Example"]], "coggins"], ["PREGNANCY CHECK REPORT", [["Mare", horse()], ["Date checked", show(d, st)], ["Result", "Negative"], ["Veterinarian", vet()]], "coggins"]] : held ? [["BILL OF SALE", [["Horse", horse()], ["Sale date", show(d, st)], ["Price", "$4,500.00"], ["Coggins", "Given to buyer, negative"], ["Seller", "Pat Example"], ["Buyer", "Lee Example"]], "coggins"], ["EQUINE HEALTH CERTIFICATE", [["Horse", horse()], ["Date examined", show(d, st)], ["EIA test date", show(plus(d, -20), st)], ["EIA result", "Negative"], ["Going to", "Sampleville"]], "coggins"], ["Breeding Contract", [["Mare", horse()], ["Stallion", horse()], ["Date signed", show(d, st)], ["Fee", "$1,200.00"]], "registration"]]
      : [["DEWORMING RECORD", [["Horse", horse()], ["Date given", show(d, st)], ["Product", "Example paste"], ["Next due", show(plus(d, 60), st)]], "coggins"], ["SHOW ENTRY FORM", [["Horse", horse()], ["Show date", show(d, st)], ["Class", "Open Barrels"], ["Proof of negative Coggins", "Attached"], ["Rider", "Sam Example"]], "coggins"], ["APPLICATION FOR REGISTRATION", [["Name", horse()], ["Date foaled", show(d, st)], ["Sex", "Mare"], ["Color", "Bay"], ["Applicant", "Pat Example"]], "registration"]])[n % 3];
    return { title, body: LAY[L](rows), paper, isNot: true };
  },
};
const DAMAGE = last ? [{}, { turn: 1.8, blur: 0.4 }, { turn: -2.2, quality: 55 }, { scale: 0.85, shade: 0.3 }, { grain: 0.04, turn: 1 }] : held ? [{}, { turn: 2.5 }, { turn: -3, shade: 0.35 }, { scale: 0.8, quality: 60 }, { blur: 0.5 }, { grain: 0.05 }] : [{}, {}, { turn: 3 }, { shade: 0.4 }, { scale: 0.75, quality: 60 }, { blur: 0.6 }];
(async () => {
  const b = await chromium.launch(fs.existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {}), out = [], order = ["coggins", "coggins", "registration", "coggins", "coggins", "receipt", "coggins", "other"], seen = {};
  for (let i = 0; i < Number(COUNT); i++) {
    const k = order[i % order.length], n = (seen[k] = (seen[k] ?? -1) + 1), m = M[k](n), d = DAMAGE[int(0, DAMAGE.length - 1)], id = `${held ? "h" : "b"}${p2(i + 1)}-${k}`;
    const p = await b.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: d.scale ?? 1 });
    const grain = d.grain ? `<svg style="position:fixed;inset:0;width:100%;height:100%;opacity:${d.grain * 3}"><filter id=n><feTurbulence baseFrequency=".9" numOctaves="2" seed="${i}"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>` : "";
    await p.setContent(`<style>body{font:20px "${of(["Liberation Sans", "Liberation Serif"])}";background:#bbb;margin:0;padding:45px}main{background:#fffef9;padding:40px;${d.turn ? `transform:rotate(${d.turn}deg);` : ""}${d.blur ? `filter:blur(${d.blur}px);` : ""}}td{border:1px solid #555;padding:9px 12px}table{border-collapse:collapse;width:100%}.stamp{color:#a00;font-weight:bold}.grid{display:grid;grid-template-columns:repeat(2,1fr);border:1px solid #555}.box{border:1px solid #555;padding:8px 12px}.box small{display:block;font-size:14px;color:#333}.line{margin:14px 0}.rule{border-bottom:1px solid #333;padding:0 30px 0 8px;margin-left:8px}</style><main><div class=stamp>TEST PAPER. NOT A REAL RECORD</div>${last && k === "coggins" && n % 2 ? `<div style="font-size:30px;font-weight:bold">${lab()}</div>` : ""}<h2>${m.title}</h2>${m.body}</main>${d.shade ? `<div style="position:fixed;inset:0;background:linear-gradient(110deg,rgba(0,0,0,${d.shade}),rgba(0,0,0,0) 65%)"></div>` : ""}${grain}`);
    const data = await p.screenshot({ type: "jpeg", quality: d.quality ?? 80 }); await p.close();
    if (process.env.PICS) fs.writeFileSync(`${process.env.PICS}/${id}.jpg`, data);
    out.push({ id, paper: m.paper, isPdf: false, ...(m.isNot ? { isNot: true, title: m.title } : { fields: m.fields }), ...(m.said !== undefined ? { said: m.said } : {}), ...(m.good !== undefined ? { good: m.good } : {}), damage: d, data: data.toString("base64") });
  }
  await b.close(); fs.writeFileSync(OUT, JSON.stringify(out)); console.log(out.length, "papers", fs.statSync(OUT).size);
})();
