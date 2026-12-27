// Sends this screen's own errors to the server's logs, since nobody can see a wall display's console.
import { hubKey } from './api.js';

var sent = {}, count = 0;
function report(kind, detail) {
  var key = kind + JSON.stringify(detail);
  if (sent[key] || count >= 10 || !hubKey()) return; // a repeating error is reported once
  sent[key] = true;
  count++;
  fetch('/api/log', {
    method: 'POST',
    headers: { 'x-hub-key': hubKey(), 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ kind: kind, ua: navigator.userAgent }, detail))
  }).catch(function () { /* offline: nothing to be done */ });
}
window.addEventListener('error', function (e) {
  if (e.message) report('error', { message: e.message, at: e.filename + ':' + e.lineno, stack: e.error && String(e.error.stack).slice(0, 800) });
});
window.addEventListener('unhandledrejection', function (e) {
  var r = e.reason || {};
  if (!r.known) report('rejection', { message: String(r.message || r), stack: String(r.stack || '').slice(0, 800) });
});

export { report };
