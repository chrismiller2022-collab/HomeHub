import { $, store } from './util.js';
import { S } from './state.js';

// ================================================================ API
// The household key arrives once as ?key=... (bookmark / kiosk URL), then lives in localStorage.
var urlKey = null; // fallback if this WebView refuses localStorage
function hubKey() { return store('key') || urlKey || ''; }
(function takeKeyFromUrl() {
  var m = /[?&]key=([^&#]+)/.exec(location.search);
  if (!m) return;
  urlKey = decodeURIComponent(m[1]);
  store('key', urlKey);
  var clean = location.pathname + location.search.replace(/([?&])key=[^&#]*&?/, '$1').replace(/[?&]$/, '') + location.hash;
  try { history.replaceState(null, '', clean); } catch (e) { /* ignore */ }
})();

// Every request has a deadline: on bad Wi-Fi a fetch can otherwise hang for good, and whatever was
// waiting for it with it.
var lastWrite = 0;
function api(method, path, body, timeoutMs) {
  var opts = { method: method, headers: { 'x-hub-key': hubKey() } };
  if (store('person')) opts.headers['x-hub-person'] = store('person');
  if (body) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
  // Just after changing something here, read past the server's cache so this screen sees its own change.
  if (method === 'GET' && Date.now() - lastWrite < 30 * 1000) path += (path.indexOf('?') < 0 ? '?' : '&') + 'fresh=1';
  var abort = new AbortController();
  var timer = setTimeout(function () { abort.abort(); }, timeoutMs || 25000);
  opts.signal = abort.signal;
  return fetch(path, opts).then(function (res) {
    return res.json().then(function (data) {
      if (res.status === 401) { showKeyGate(); throw known('locked'); }
      setOnline(true);
      if (!res.ok) throw known(data.error || 'Request failed (' + res.status + ')');
      if (method !== 'GET') lastWrite = Date.now();
      return data;
    }, function () { throw known('The server’s answer was cut off'); });
  }, function () { setOnline(false); throw known('Can’t reach Home Hub. Check the Wi-Fi.'); }).then(function (d) {
    clearTimeout(timer);
    return d;
  }, function (e) { clearTimeout(timer); throw e; });
}
// An error with a message meant for people (as opposed to a bug; see report.js).
function known(message) { var e = new Error(message); e.known = true; return e; }
function setOnline(on) {
  S.online = on;
  $('#offline').classList.toggle('is-on', !on);
}

function showKeyGate() {
  if (S.locked) return;
  S.locked = true; // stops the clock and refreshes, which expect the normal page
  $('#shell').innerHTML = '<div class="key-gate card form"><h2>Household key</h2><p class="help">Enter the key you set as ACCESS_KEY when deploying. ' +
    'Tip: load the display once as <code>https://your-site/?key=…</code> and it’s remembered.</p>' +
    '<input class="input" id="keyInput" type="password" autocomplete="off"><button class="btn btn--dark" id="keySave">Unlock</button></div>';
  $('#keySave').onclick = function () { store('key', $('#keyInput').value.trim()); location.reload(); };
}

export { urlKey, hubKey, api, setOnline, showKeyGate };
