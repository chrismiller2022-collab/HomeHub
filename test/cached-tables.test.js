import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApi } from '../lib/api.js';
import { build, fileTables } from '../lib/store.js';
import { cachedTables } from '../lib/cached-tables.js';

function memoryCache() {
  var m = new Map();
  return {
    map: m,
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; },
    async set(k, v) { m.set(k, JSON.stringify(v)); }
  };
}
// File tables that count how often the "database" is touched.
function counted() {
  var t = fileTables(join(mkdtempSync(join(tmpdir(), 'hub-')), 'db.json')), n = { queries: 0 };
  ['list', 'insert', 'update', 'upsert', 'remove'].forEach(function (k) {
    var f = t[k];
    t[k] = function () { n.queries++; return f.apply(t, arguments); };
  });
  return { tables: t, n: n };
}
function client(store) {
  var api = createApi({ ACCESS_KEY: 'k', CRON_SECRET: 'c' }, { store: store });
  return async function (method, path, body, headers) {
    var res = await api(new Request('http://hub.test' + path, {
      method: method, headers: Object.assign({ 'x-hub-key': 'k' }, headers), body: body ? JSON.stringify(body) : undefined
    }));
    return { status: res.status, body: await res.json() };
  };
}
var STATE = '/api/state?date=2026-12-27';

test('routine refreshes never touch the database', async function () {
  var db = counted(), call = client(build(db.tables, 'test', memoryCache()));
  await call('PUT', '/api/settings', { settings: { sports: [] } });
  var paths = [STATE, '/api/sports', '/api/meals?from=2026-12-27&to=2027-01-02', '/api/events?from=2026-12-20T00:00:00Z&to=2027-01-20T00:00:00Z', '/api/settings'];
  for (var p of paths) await call('GET', p);
  db.n.queries = 0;
  for (var i = 0; i < 20; i++) for (var q of paths) assert.equal((await call('GET', q)).status, 200);
  assert.equal(db.n.queries, 0);
});

test('a change shows on the next refresh, from any server instance', async function () {
  var db = counted(), cache = memoryCache();
  var a = client(build(db.tables, 'test', cache)), b = client(build(db.tables, 'test', cache));
  assert.equal((await b('GET', STATE)).body.tasks.length, 0);
  var id = (await a('POST', '/api/tasks', { today: '2026-12-27', task: { title: 'Dishes', schedule: { type: 'once' } } })).body.task.id;
  assert.equal((await b('GET', STATE)).body.tasks.length, 1);
  await a('POST', '/api/tasks/' + id + '/done', { date: '2026-12-27' });
  assert.equal((await b('GET', STATE)).body.tasks[0].done, true);
});

test('changing the PIN keeps settings saved by another instance', async function () {
  var db = counted(), cache = memoryCache();
  var a = client(build(db.tables, 'test', cache)), b = client(build(db.tables, 'test', cache));
  await a('PUT', '/api/settings', { settings: { familyName: 'Before' } });
  await b('GET', STATE);
  await a('PUT', '/api/settings', { settings: { familyName: 'After' } });
  await b('PUT', '/api/pin', { pin: '1234' });
  var s = (await a('GET', STATE)).body.settings;
  assert.equal(s.familyName, 'After');
  assert.equal(s.hasPin, true);
});

test('a slow read that overlaps a write is not kept', async function () {
  var rows = [{ id: 1 }], release;
  var gate = new Promise(function (r) { release = r; });
  var t = cachedTables({
    async list() { var seen = rows.slice(); await gate; return seen; },
    async insert(n, r) { rows.push(r); return r; }
  }, memoryCache());
  var slow = t.cached.list('tasks');
  await new Promise(function (r) { setTimeout(r, 5); }); // it has read the old rows
  await t.cached.insert('tasks', { id: 2 });
  release();
  assert.equal((await slow).length, 1);
  assert.equal((await t.cached.list('tasks')).length, 2);
});

test('a broken cache falls back to the database', async function () {
  var db = counted(), broken = { async get() { throw new Error('down'); }, async set() { throw new Error('down'); } };
  var log = console.error; console.error = function () {};
  try {
    assert.equal((await client(build(db.tables, 'test', broken))('GET', STATE)).status, 200);
    assert.ok(db.n.queries > 0);
  } finally { console.error = log; }
});

test('the daily job leaves the database alone when texting is not set up', async function () {
  var db = counted(), call = client(build(db.tables, 'test', memoryCache()));
  assert.equal((await call('GET', '/api/cron', null, { authorization: 'Bearer c' })).status, 200);
  assert.equal(db.n.queries, 0);
});
