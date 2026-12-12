// Runs the ledger migration on a throwaway Postgres that lives in a temp folder and is
// stopped and deleted at the end. It never touches a live database.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const hasPostgres = spawnSync('initdb', ['--version']).status === 0;
const dir = mkdtempSync(join(tmpdir(), 'hgpt-pg-'));
const port = String(55_000 + Math.floor(Math.random() * 5000));

function psql(sql: string, opts: { as?: string; user?: string } = {}): { ok: boolean; out: string } {
  let full = sql;
  if (opts.as) full = `set role ${opts.as}; ${opts.user ? `set request.jwt.claim.sub = '${opts.user}';` : ''} ${sql}`;
  const r = spawnSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-p', port, '-U', 'postgres', '-d', 'postgres', '-c', full], { encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout + r.stderr).trim() };
}

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';

before(() => {
  if (!hasPostgres) return;
  execFileSync('initdb', ['-D', join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8'], { stdio: 'ignore' });
  execFileSync('pg_ctl', ['-D', join(dir, 'data'), '-l', join(dir, 'log'), '-w', '-o', `-p ${port} -k ${dir} -c listen_addresses=''`, 'start'], { stdio: 'ignore' });
  for (const f of ['db/test/auth_stub.sql', 'db/migrations/0001_referral_ledger.sql']) {
    const r = psql(readFileSync(join(root, f), 'utf8'));
    assert.ok(r.ok, `${f} failed: ${r.out}`);
  }
  assert.ok(psql(`insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}');`).ok);
});

after(() => {
  if (hasPostgres) spawnSync('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', 'stop'], { stdio: 'ignore' });
  rmSync(dir, { recursive: true, force: true });
});

const t = hasPostgres ? test : test.skip;

t('referrals are set once, with no self-referral and no loops', () => {
  assert.ok(psql(`insert into app.referral_attributions (user_id, referrer_id) values ('${B}', '${A}'), ('${C}', '${B}');`).ok);
  assert.match(psql(`insert into app.referral_attributions (user_id, referrer_id) values ('${B}', '${A}');`).out, /duplicate key/);
  assert.match(psql(`insert into app.referral_attributions (user_id, referrer_id) values ('${A}', '${A}');`).out, /check constraint|loop/);
  assert.match(psql(`insert into app.referral_attributions (user_id, referrer_id) values ('${A}', '${C}');`).out, /loop/);
  assert.match(psql(`update app.referral_attributions set referrer_id = '${C}' where user_id = '${B}';`).out, /append-only/);
});

t('rules cannot promise more than 100% and cannot be edited', () => {
  assert.match(psql(`insert into app.referral_rules values ('bad', now(), 1, 3, '{6000,5000}', 30, 1, 2000, null);`).out, /more than 100%/);
  assert.ok(psql(`insert into app.referral_rules values ('draft', now(), 1, 3, '{4000,3000,2000,1000}', 30, 1, 2000, null);`).ok);
  assert.match(psql(`update app.referral_rules set level_bps = '{9000}' where id = 'draft';`).out, /append-only/);
});

t('ledger lines can be added but never changed, deleted or wiped', () => {
  assert.ok(psql(`insert into app.referral_ledger_lines (id, kind, earner_id, amount_cents, sale_id, level, rules_version) values ('c:s1:1', 'commission', '${B}', 360, 's1', 1, 'draft'), ('c:s1:2', 'commission', '${A}', 270, 's1', 2, 'draft');`).ok);
  assert.match(psql(`update app.referral_ledger_lines set amount_cents = 1 where id = 'c:s1:1';`).out, /append-only/);
  assert.match(psql(`delete from app.referral_ledger_lines;`).out, /append-only/);
  assert.match(psql(`truncate app.referral_ledger_lines;`).out, /append-only/);
  assert.match(psql(`insert into app.referral_ledger_lines (id, kind, earner_id, amount_cents) values ('bad', 'reversal', '${B}', 50);`).out, /check constraint/);
});

t('signed-in people read only their own lines and cannot write', () => {
  assert.equal(psql(`select string_agg(id, ',' order by id) from app.referral_ledger_lines;`, { as: 'authenticated', user: B }).out, 'c:s1:1');
  assert.equal(psql(`select count(*) from app.referral_ledger_lines;`, { as: 'authenticated', user: C }).out, '0');
  assert.match(psql(`insert into app.referral_ledger_lines (id, kind, earner_id, amount_cents) values ('x', 'adjustment', '${C}', 100000);`, { as: 'authenticated', user: C }).out, /permission denied/);
  assert.match(psql(`select count(*) from app.referral_ledger_lines;`, { as: 'anon' }).out, /permission denied/);
  // Draft rules are hidden from customers until approved.
  assert.equal(psql(`select count(*) from app.referral_rules;`, { as: 'authenticated', user: B }).out, '0');
});
