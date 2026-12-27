// What the DealPapers access tests share: sample papers, and the calls that save, send and sign one.
import { as, db } from "./rls-harness.mjs";
import { asOwner, cnt, one } from "./barn_care-helpers.mjs";

export const handle = async (id) => { await asOwner(); return (await one(`select public_handle h from horsegpt.accounts where user_id = $1`, [id])).h; };
export const SALE = { maker_name: "Olive Owner", other_name: "Xavier Buyer", horse: "Dash, bay gelding", price: "450000", sale_on: "2026-12-20", paid: "Check on pickup", known: "Cribs {state}", state: "Texas" };
export const BOARD = { maker_name: "Cedar Draw", other_name: "Xavier Buyer", horse: "Dash", price: "60000", due: "1st", services: "Hay and turnout", starts: "2090-01-01", ends: "2090-12-31", notice_days: "30", vet: "Call the owner", state: "Texas" };
export const save = async (template, animal, facts, id = null) => (await one(`select horsegpt.paper_save($1, $2, $3, $4) id`, [id, template, animal, JSON.stringify(facts)])).id;
export const words = async (id) => (await one(`select md5(body) w from horsegpt.dealpapers where id = $1`, [id])).w;
export const send = async (id, h) => db.query(`select horsegpt.paper_send($1, $2, $3)`, [id, h, await words(id)]);
export const sign = async (id, name) => (await one(`select horsegpt.deal_paper_sign($1, $2, $3) s`, [id, name, await words(id)])).s;
export const seen = (id) => cnt(`select count(*) n from horsegpt.dealpapers where id = $1`, [id]);
export const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2 where key = $1`, [key, JSON.stringify(value)]); };
// A sale or a closed account, written straight in the table: the real transfer has its own tests.
export const force = async (sql, p) => { await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(sql, p); await db.query("set local session_replication_role = origin"); };
export const teenOf = async (m) => { await force(`update horsegpt.accounts set adult_on = current_date + 900, is_18_plus = false, age_group = '13_17' where user_id = $1`, [m.id]); return m; };
