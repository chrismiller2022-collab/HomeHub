// Keeps query results outside the database, so routine refreshes don't wake it. Neon bills for the
// time the database is awake (it stays up 5 minutes after each query), and nearly every request
// from the wall display asks for the same rows as the last one.
//
//   cache: { get(key), set(key, value, { ttl }) }, e.g. Vercel's Runtime Cache (api/index.js)
//
// How it stays correct: every stored result carries the "generation" that was current before its
// query ran, and every write starts a new generation. A result from an older generation is
// ignored, including one from a slow read that overlapped the write. Expiry (TTL) only matters
// for changes made without this code, such as SQL run by hand.
//
// `fresh` has the same methods but always reads the database (and refills the cache). Use it for
// anything that is about to write, and for a screen checking on its own change.
import { randomUUID } from 'node:crypto';

var TTL = 6 * 3600; // seconds
var UNCACHED = { conversations: 1 }; // large, private, and only read right before a write

export function cachedTables(t, cache) {
  var generation = null; // shared by queries that start together

  async function read(key) {
    try { return await cache.get(key); } catch (e) { console.error('Cache read failed', e); return null; }
  }
  async function write(key, value) {
    try { await cache.set(key, value, { ttl: TTL }); } catch (e) { console.error('Cache write failed', e); }
  }
  function currentGeneration() {
    if (!generation) {
      var mine = generation = (async function () {
        var g = await read('gen');
        if (!g) { g = randomUUID(); await write('gen', g); }
        return g;
      })();
      mine.then(function () { if (generation === mine) generation = null; });
    }
    return generation;
  }
  async function newGeneration() {
    generation = null;
    await write('gen', randomUUID());
  }

  function lister(skipCache) {
    return async function list(name, q) {
      if (UNCACHED[name]) return t.list(name, q);
      var key = name + ':' + JSON.stringify(q || {});
      var gen = await currentGeneration();
      if (!skipCache) {
        var hit = await read(key);
        if (hit && hit.gen === gen) return hit.rows;
      }
      var rows = await t.list(name, q);
      await write(key, { gen: gen, rows: rows });
      return rows;
    };
  }
  function writer(method) {
    return async function (name) {
      try {
        return await t[method].apply(t, arguments);
      } finally {
        // Even after an error: the database may have applied the change before the connection failed.
        if (!UNCACHED[name]) await newGeneration();
      }
    };
  }

  var writes = { insert: writer('insert'), update: writer('update'), upsert: writer('upsert'), remove: writer('remove') };
  return {
    cached: Object.assign({ list: lister(false) }, writes),
    fresh: Object.assign({ list: lister(true) }, writes)
  };
}
