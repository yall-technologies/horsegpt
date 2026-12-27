// Steps every racing access test uses: a made-up race, a pick, post time going by, and typed results.
import { db, as, asOwner } from "./rls-harness.mjs";
import { assert, one, rows } from "./wave5_groups-helpers.mjs";

export const as_ = (id) => as("authenticated", id);
export const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
/** Today where these races run. The server's own current_date is already tomorrow there every evening. */
export const DAY = "horsegpt.race_today('America/Chicago')";
let raceNo = 0;
export async function race(owner, { track = "Sample Downs", starts = "now() + interval '2 hours'", day = DAY } = {}) {
  await as_(owner);
  const c = await one(`insert into horsegpt.race_cards (track, race_date, race_no, starts_at) values ($1, ${day}, $2, ${starts}) returning id, rules, source`, [track, ++raceNo]);
  const e = [];
  for (const [i, n] of ["Sample Dancer", "Sample Comet", "Sample Dust", "Sample Moon"].entries())
    e.push((await one(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, $2, $3) returning id`, [c.id, String(i + 1), n])).id);
  return { ...c, e };
}
export const pick = (card, win, extra = {}) => db.query(
  `insert into horsegpt.race_picks (card_id, win_entry, place_entry, show_entry, exacta_first, exacta_second, note, best) values ($1,$2,$3,$4,$5,$6,$7,$8)
   on conflict (card_id, user_id) do update set win_entry = excluded.win_entry, place_entry = excluded.place_entry, show_entry = excluded.show_entry, exacta_first = excluded.exacta_first,
   exacta_second = excluded.exacta_second, note = excluded.note, best = excluded.best`,
  [card, win, extra.place ?? null, extra.show ?? null, extra.x1 ?? null, extra.x2 ?? null, extra.note ?? null, extra.best ?? false]);
export const run = async (card) => { await asOwner(); await db.query(`update horsegpt.race_cards set starts_at = now() - interval '1 hour' where id = $1`, [card]); };
export const results = async (who, card, f) => { await as_(who); await db.query(`select horsegpt.race_card_results($1, $2)`, [card, JSON.stringify(f)]); };
export const board = (args = `${DAY} - 30, ${DAY}`) => rows(`select * from horsegpt.race_board(${args})`);
export const setting = async (k, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [k, JSON.stringify(v)]); };
