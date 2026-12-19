// SaddleBook results reader. Runs inside Kinnon's own signed-in saddlebook.com tab (read only).
// Set window.SB_IDS = ["10022", ...] first, then paste this. It reads each event page, every class
// (course) the scoreboard lists and every scoreboard page, 1.5 s apart, into window.__sb.
// Error lines: "skip <id>: LOGIN_EXPIRED" (sign-in page), "skip <id>: BLOCKED: 403|429"; stops after 2.
// When window.__sb.running is false, run exportSb() to save saddlebook_pull.json to Downloads.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
async function get(path) {
  await sleep(1500);
  const r = await fetch(path, {credentials: 'same-origin'});
  if (r.url.includes('sign_in')) throw new Error('LOGIN_EXPIRED');
  if (r.status === 403 || r.status === 429) throw new Error('BLOCKED: ' + r.status);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return [r.url, await r.text()];
}
function parseRows(cd, curl, course, state) {
  for (const tr of cd.querySelectorAll('table tbody tr')) {
    const tds = [...tr.querySelectorAll('td')];
    if (tds.length < 3) { state.section = clean(tr.textContent); continue; }
    const b = i => clean(tds[i]?.querySelector('.font-bold')?.textContent);
    course.rows.push({page_url: curl, section: state.section, rank: b(0), time: clean(tds[1]?.textContent),
      draw: clean(tds[2]?.textContent), rider: b(3), horse: clean(tds[4]?.textContent),
      money: clean(tds[5]?.textContent) || clean(tds[0]?.querySelector('div')?.textContent),
      points: clean(tds[6]?.textContent), cells: tds.map(td => clean(td.textContent))});
  }
}
async function readEvent(id) {
  const [eurl, eh] = await get('/events/' + id);
  const ed = new DOMParser().parseFromString(eh, 'text/html');
  const ev = {event_id: id, pulled_at: new Date().toISOString(), source_url: eurl, title: clean(ed.title),
    name: clean(ed.querySelector('h1')?.textContent),
    page_text: clean(ed.body.innerText || ed.body.textContent).slice(0, 6000),
    links: [...ed.querySelectorAll('a')].filter(a => /website|contact|facebook|http/i.test(a.textContent + a.getAttribute('href')))
      .map(a => [clean(a.textContent), a.getAttribute('href')]).slice(0, 40), courses: []};
  const re = new RegExp('/events/' + id + '/courses/(\\d+)', 'g');
  const queue = [...new Set([...eh.matchAll(re)].map(m => m[1]))];
  const seen = new Set(queue);
  while (queue.length) {
    const cid = queue.shift();
    const course = {course_id: cid, pages: 0, rows: []};
    const state = {section: null};
    let path = '/events/' + id + '/courses/' + cid + '/scoreboard';
    while (path && course.pages < 60) {
      const [curl, ch] = await get(path);
      course.pages++;
      for (const m of ch.matchAll(re)) if (!seen.has(m[1])) { seen.add(m[1]); queue.push(m[1]); }
      const cd = new DOMParser().parseFromString(ch, 'text/html');
      if (course.pages === 1) {
        course.source_url = curl;
        course.heading = clean(cd.querySelector('h1,h2')?.textContent);
        course.headers = [...cd.querySelectorAll('table th')].map(th => clean(th.textContent));
      }
      parseRows(cd, curl, course, state);
      const next = [...cd.querySelectorAll('a')].find(a => /^Next/.test(clean(a.textContent)) && /scoreboard\?page=\d+/.test(a.getAttribute('href') || ''));
      path = next ? next.getAttribute('href') : null;
    }
    ev.courses.push(course);
  }
  return ev;
}
window.exportSb = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({events: window.__sb.events, errors: window.__sb.errors})], {type: 'application/json'}));
  a.download = 'saddlebook_pull.json';
  a.click();
};
(async () => {
  window.__sb = {events: [], errors: [], done: 0, total: window.SB_IDS.length, running: true};
  for (const id of window.SB_IDS) {
    if (!window.__sb.running) break;
    try { window.__sb.events.push(await readEvent(id)); } catch (e) {
      window.__sb.errors.push('skip ' + id + ': ' + e.message);
      if (window.__sb.errors.filter(x => /LOGIN_EXPIRED|BLOCKED/.test(x)).length >= 2) window.__sb.running = false;
    }
    window.__sb.done++;
  }
  window.__sb.running = false;
})();
