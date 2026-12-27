import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

var pub = new URL('../public/', import.meta.url);
function read(p) { return readFileSync(new URL(p, pub), 'utf8'); }
var modules = readdirSync(new URL('js/', pub));

test('the offline copy (sw.js) lists every file the app needs', function () {
  var sw = read('sw.js');
  modules.forEach(function (m) { assert.ok(sw.includes("'/js/" + m + "'"), m + ' is missing from FILES in sw.js'); });
  (sw.match(/'\/js\/[^']+'/g) || []).forEach(function (f) { assert.ok(modules.includes(f.slice(5, -1)), f + ' does not exist'); });
});

test('browser code has no syntax errors', async function () {
  await Promise.all(modules.map(function (m) { return 'js/' + m; }).concat('app.js', 'sw.js').map(function (f) {
    return promisify(execFile)(process.execPath, ['--check', fileURLToPath(new URL(f, pub))]);
  }));
});

test('every import between browser modules exists', function () {
  modules.forEach(function (m) {
    for (var x of read('js/' + m).matchAll(/^import \{([^}]+)\} from '\.\/([\w.]+)'/gm)) {
      var out = /^export \{([^}]+)\}/m.exec(read('js/' + x[2]))[1].split(',').map(function (n) { return n.trim(); });
      x[1].split(',').forEach(function (n) { assert.ok(out.includes(n.trim()), m + ' imports ' + n.trim() + ' from ' + x[2]); });
    }
  });
});

test('no browser dialogs: the kiosk cannot show them', function () {
  modules.forEach(function (m) { assert.doesNotMatch(read('js/' + m).replace(/\/\/.*$/gm, ''), /\b(confirm|alert|prompt)\(/, m); });
});
