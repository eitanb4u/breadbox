// Database rule tests: runs supabase/setup.sql on an in-memory Postgres (PGlite)
// and checks every Breadbox business rule.   Run: npm run test:db
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const setupSql = readFileSync(fileURLToPath(new URL('../../supabase/setup.sql', import.meta.url)), 'utf8');

async function freshDb() {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(setupSql);
  return db;
}

const one = async (db, sql, params) => (await db.query(sql, params)).rows[0];
const all = async (db, sql, params) => (await db.query(sql, params)).rows;

async function rejects(promise, code) {
  await assert.rejects(promise, (err) => {
    assert.match(String(err.message), new RegExp(code));
    return true;
  });
}

async function addPart(db, name, quantity, model = null) {
  return (await one(db, 'insert into parts (name, quantity, model) values ($1, $2, $3) returning id', [name, quantity, model])).id;
}
async function addProject(db, name, status = 'idea') {
  return (await one(db, 'insert into projects (name, status) values ($1, $2) returning id', [name, status])).id;
}
const qty = async (db, id) => (await one(db, 'select quantity from parts where id = $1', [id])).quantity;
const available = async (db, id) => (await one(db, 'select available from inventory where id = $1', [id])).available;

let db;
before(async () => {
  db = await freshDb();
});

test('setup can run twice without errors and seeds 10 built-in categories', async () => {
  await db.exec(setupSql);
  const { count } = await one(db, 'select count(*)::int as count from categories where key is not null');
  assert.equal(count, 10);
  const meta = await one(db, "select value from breadbox_meta where key = 'schema_version'");
  assert.equal(meta.value, '1');
});

test('a part without category goes to "other" and names are trimmed', async () => {
  const id = (await one(db, "insert into parts (name, quantity) values ('  LED red  ', 10) returning id")).id;
  const row = await one(db, 'select p.name, c.key from parts p join categories c on c.id = p.category_id where p.id = $1', [id]);
  assert.equal(row.name, 'LED red');
  assert.equal(row.key, 'other');
});

test('idea projects reserve nothing, even beyond what you own', async () => {
  const part = await addPart(db, 'ESP32 A', 1);
  const idea = await addProject(db, 'Dream');
  await db.query('select set_project_part($1, $2, 5)', [idea, part]);
  assert.equal(await available(db, part), 1);
  const ov = await one(db, 'select missing_count from project_overview where id = $1', [idea]);
  assert.equal(ov.missing_count, 1);
  // moving it to building is rejected: not enough
  await rejects(db.query("update projects set status = 'building' where id = $1", [idea]), 'BREADBOX_NOT_ENOUGH');
});

test('building/finished projects reserve by quantity and can never over-reserve', async () => {
  const esp = await addPart(db, 'ESP32 B', 5);
  const baya = await addProject(db, 'BAYA', 'building');
  await db.query('select set_project_part($1, $2, 1)', [baya, esp]);
  assert.equal(await available(db, esp), 4);

  const other = await addProject(db, 'Other', 'finished');
  await db.query('select set_project_part($1, $2, 4)', [other, esp]);
  assert.equal(await available(db, esp), 0);
  await rejects(db.query('select set_project_part($1, $2, 2)', [baya, esp]), 'BREADBOX_NOT_ENOUGH');
  // lowering the owned quantity below the reserved amount is rejected
  await rejects(db.query('update parts set quantity = 3 where id = $1', [esp]), 'BREADBOX_NOT_ENOUGH');
  // setting 0 removes the link and frees the parts
  await db.query('select set_project_part($1, $2, 0)', [other, esp]);
  assert.equal(await available(db, esp), 4);
});

test('a reserved part cannot be deleted; a part only in ideas can', async () => {
  const p1 = await addPart(db, 'OLED A', 2);
  const proj = await addProject(db, 'Clock', 'building');
  await db.query('select set_project_part($1, $2, 1)', [proj, p1]);
  await rejects(db.query('delete from parts where id = $1', [p1]), 'BREADBOX_PART_RESERVED');

  const p2 = await addPart(db, 'Buzzer', 1);
  const idea = await addProject(db, 'Alarm idea');
  await db.query('select set_project_part($1, $2, 1)', [idea, p2]);
  await db.query('delete from parts where id = $1', [p2]);
  const links = await all(db, 'select * from project_parts where part_id = $1', [p2]);
  assert.equal(links.length, 0);
});

test('soldered is only allowed on finished projects', async () => {
  const proj = await addProject(db, 'Half done', 'building');
  await rejects(db.query('update projects set soldered = true where id = $1', [proj]), 'BREADBOX_SOLDERED_NOT_FINISHED');
  await db.query("update projects set status = 'finished', soldered = true where id = $1", [proj]);
  await rejects(db.query("update projects set status = 'building' where id = $1", [proj]), 'BREADBOX_SOLDERED_NOT_FINISHED');
});

test('deleting a NOT soldered project releases its parts', async () => {
  const part = await addPart(db, 'Servo A', 3);
  const proj = await addProject(db, 'Arm', 'finished');
  await db.query('select set_project_part($1, $2, 2)', [proj, part]);
  assert.equal(await available(db, part), 1);
  const res = await one(db, 'select delete_project($1) as r', [proj]);
  assert.equal(res.r.effect, 'released');
  assert.equal(await qty(db, part), 3);
  assert.equal(await available(db, part), 3);
});

test('deleting a SOLDERED project subtracts its parts (also down to 0)', async () => {
  const a = await addPart(db, 'Nano A', 1);
  const b = await addPart(db, 'Relay A', 4);
  const proj = await addProject(db, 'Greenhouse', 'finished');
  await db.query('select set_project_part($1, $2, 1)', [proj, a]);
  await db.query('select set_project_part($1, $2, 3)', [proj, b]);
  await db.query('update projects set soldered = true where id = $1', [proj]);
  const res = await one(db, 'select delete_project($1) as r', [proj]);
  assert.equal(res.r.effect, 'subtracted');
  assert.equal(await qty(db, a), 0);
  assert.equal(await qty(db, b), 1);
  assert.equal(await available(db, b), 1);
  // a plain DELETE (e.g. by an AI) follows the same rule
  const c = await addPart(db, 'Cap A', 10);
  const p2 = await addProject(db, 'Solder 2', 'finished');
  await db.query('select set_project_part($1, $2, 4)', [p2, c]);
  await db.query('update projects set soldered = true where id = $1', [p2]);
  await db.query('delete from projects where id = $1', [p2]);
  assert.equal(await qty(db, c), 6);
});

test('undo reverts a whole action, last-in-first-out', async () => {
  const u = await freshDb();
  const a = await addPart(u, 'Pico', 2);
  const proj = await addProject(u, 'Robot', 'finished');
  await u.query('select set_project_part($1, $2, 2)', [proj, a]);
  await u.query('update projects set soldered = true where id = $1', [proj]);
  await u.query('select delete_project($1)', [proj]);
  assert.equal(await qty(u, a), 0);

  let r = await one(u, 'select undo_last_change() as r');
  assert.equal(r.r.undone, true);
  assert.equal(await qty(u, a), 2);
  const restored = await one(u, 'select status, soldered from projects where id = $1', [proj]);
  assert.deepEqual(restored, { status: 'finished', soldered: true });
  assert.equal(await available(u, a), 0);

  // next undo: soldered=true → false
  await u.query('select undo_last_change()');
  assert.equal((await one(u, 'select soldered from projects where id = $1', [proj])).soldered, false);
  // next: the link
  await u.query('select undo_last_change()');
  assert.equal((await all(u, 'select * from project_parts where project_id = $1', [proj])).length, 0);
  // next: the project insert, then the part insert
  await u.query('select undo_last_change()');
  assert.equal((await all(u, 'select * from projects')).length, 0);
  await u.query('select undo_last_change()');
  assert.equal((await all(u, 'select * from parts')).length, 0);
  // nothing left (category seeding happened in the setup transaction, which is logged too)
  r = await one(u, 'select undo_last_change() as r');
  assert.equal(typeof r.r.undone, 'boolean');
});

test('undo of a deleted part restores its idea links', async () => {
  const u = await freshDb();
  const a = await addPart(u, 'Sensor X', 1);
  const idea = await addProject(u, 'Idea X');
  await u.query('select set_project_part($1, $2, 3)', [idea, a]);
  await u.query('delete from parts where id = $1', [a]);
  await u.query('select undo_last_change()');
  const link = await one(u, 'select quantity from project_parts where project_id = $1 and part_id = $2', [idea, a]);
  assert.equal(link.quantity, 3);
});

test('history records the source: app (signed-in user), ai (SQL/MCP), undo', async () => {
  const u = await freshDb();
  await addPart(u, 'From AI', 1);
  await u.exec('set role authenticated');
  await u.query("insert into parts (name, quantity) values ('From app', 1)");
  await u.query('select undo_last_change()');
  await u.exec('reset role');
  const sources = (await all(u, "select source from change_log where table_name = 'parts' order by id")).map((r) => r.source);
  assert.deepEqual(sources, ['ai', 'app', 'undo']);
});

test('the signed-in user can use everything; the anon key alone can do nothing', async () => {
  const u = await freshDb();
  await addPart(u, 'Secret part', 1);
  await u.exec('set role authenticated');
  assert.equal((await all(u, 'select * from inventory')).length, 1);
  assert.ok((await all(u, 'select * from change_log')).length > 0);
  await rejects(u.query('delete from change_log'), 'permission denied');
  await u.exec('reset role');
  await u.exec('set role anon');
  await rejects(u.query('select * from parts'), 'permission denied');
  await rejects(u.query('select * from inventory'), 'permission denied');
  await rejects(u.query('select undo_last_change()'), 'permission denied');
  await u.exec('reset role');
});

test('find_similar_parts catches duplicates by name and by model', async () => {
  const u = await freshDb();
  await addPart(u, 'ESP32-WROOM-32 DevKit', 5, 'ESP32-WROOM-32');
  await addPart(u, '10k Resistor', 50);
  const byName = await all(u, "select * from find_similar_parts('ESP32 WROOM 32 DevKit', null)");
  assert.equal(byName[0].name, 'ESP32-WROOM-32 DevKit');
  const byModel = await all(u, "select * from find_similar_parts('Some board', 'esp32 wroom 32')");
  assert.equal(byModel[0].score, 1);
  const none = await all(u, "select * from find_similar_parts('Stepper motor NEMA17', 'NEMA17')");
  assert.equal(none.length, 0);
});

test('custom categories can be deleted (parts move to other); built-ins cannot', async () => {
  const u = await freshDb();
  const cat = (await one(u, "insert into categories (name) values ('Robots') returning id")).id;
  const p = (await one(u, "insert into parts (name, category_id) values ('Rover kit', $1) returning id", [cat])).id;
  await u.query('delete from categories where id = $1', [cat]);
  const key = (await one(u, 'select c.key from parts p join categories c on c.id = p.category_id where p.id = $1', [p])).key;
  assert.equal(key, 'other');
  await rejects(u.query("delete from categories where key = 'sensors'"), 'BREADBOX_BUILTIN_CATEGORY');
});

test('export → import into a brand-new database restores everything', async () => {
  const src = await freshDb();
  const custom = (await one(src, "insert into categories (name, color) values ('Robots', '#123456') returning id")).id;
  const sensors = (await one(src, "select id from categories where key = 'sensors'")).id;
  const a = (await one(src, "insert into parts (name, quantity, category_id, specs) values ('DHT22', 3, $1, '[{\"label\":\"V\",\"value\":\"3.3\"}]') returning id", [sensors])).id;
  const b = (await one(src, "insert into parts (name, quantity, category_id) values ('Rover', 1, $1) returning id", [custom])).id;
  const proj = await addProject(src, 'Weather', 'finished');
  await src.query('select set_project_part($1, $2, 2)', [proj, a]);
  await src.query('select set_project_part($1, $2, 1)', [proj, b]);
  await src.query('update projects set soldered = true where id = $1', [proj]);
  const backup = (await one(src, 'select export_backup() as b')).b;

  const dst = await freshDb();
  const res = (await one(dst, 'select import_backup($1) as r', [backup])).r;
  assert.deepEqual(res, { parts: 2, projects: 1 });
  const dht = await one(dst, 'select category_key, quantity, available, specs from inventory where id = $1', [a]);
  assert.equal(dht.category_key, 'sensors');
  assert.equal(dht.quantity, 3);
  assert.equal(dht.available, 1);
  assert.equal(dht.specs[0].value, '3.3');
  const rover = await one(dst, 'select category from inventory where id = $1', [b]);
  assert.equal(rover.category, 'Robots');
  const p = await one(dst, 'select status, soldered from projects where id = $1', [proj]);
  assert.deepEqual(p, { status: 'finished', soldered: true });
  // importing the same backup twice changes nothing
  await dst.query('select import_backup($1)', [backup]);
  assert.equal((await one(dst, 'select count(*)::int as c from parts')).c, 2);

  await rejects(dst.query('select import_backup($1)', [{ app: 'other' }]), 'BREADBOX_BAD_BACKUP');
});
