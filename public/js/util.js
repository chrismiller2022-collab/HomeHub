
// ================================================================ helpers
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function store(k, v) {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem('hub.' + k));
    localStorage.setItem('hub.' + k, JSON.stringify(v));
  } catch (e) { return null; }
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fromYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function dayStart(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function sameDay(a, b) { return ymd(a) === ymd(b); }

var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtTime(d, short) {
  var h = d.getHours(), m = d.getMinutes();
  var s = (h % 12 || 12) + (m || !short ? ':' + pad(m) : '');
  return s + (short ? (h >= 12 ? 'p' : 'a') : ' ' + (h >= 12 ? 'PM' : 'AM'));
}
function fmtDur(ms) {
  var m = Math.round(ms / 60000);
  if (m < 60) return m + ' min';
  var h = Math.floor(m / 60), r = m % 60;
  return h + ' hr' + (r ? ' ' + r + ' min' : '');
}

var ICONS = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 12l3 3 6-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/>',
  meals: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.5 1.5-4 4.5-4 8h4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'
};
function icon(name, size, fill) {
  size = size || 24;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
}

// Lighten a #rrggbb colour toward white (for event backgrounds). No 8-digit hex: old WebViews choke on it.
function tint(hex, amount) {
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  function mix(c) { return Math.round(c + (255 - c) * amount); }
  return 'rgb(' + mix(r) + ',' + mix(g) + ',' + mix(b) + ')';
}
function inkOn(hex) {
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 165 ? '#1D1B18' : '#FFFFFF';
}

// ================================================================ data loading
// ------------------------------------------------------------------ the household's clock
// Everything shown uses the time zone in Settings, not the device's: photo frames reset theirs (the
// Frameo app puts it back to London). clock() and at() give a Date whose getHours(), getDate() and
// so on read as household time. Use them for anything shown or compared by day; use Date.now() for
// measuring how long something took.
var zone = null, zoneFormat = null, offsets = {};
function setZone(tz) { // true if that changed anything
  if (!tz || tz === zone) return false;
  try {
    zoneFormat = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  } catch (e) { return false; } // a zone this browser doesn't know: keep what we have
  zone = tz;
  offsets = {};
  return true;
}
// Worked out once per quarter hour, the finest step any zone changes on: formatting is slow on a frame.
function zoneOffset(t) {
  var q = Math.floor(t / 9e5);
  if (offsets[q] === undefined) {
    var p = {};
    zoneFormat.formatToParts(new Date(q * 9e5)).forEach(function (x) { p[x.type] = +x.value; });
    offsets[q] = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - q * 9e5;
  }
  return offsets[q];
}
function at(when) {
  var d = new Date(when), t = +d;
  if (!zoneFormat || isNaN(t)) return d;
  var u = new Date(t + zoneOffset(t));
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
}
function clock() { return at(Date.now()); }
setZone(((store('state') || {}).settings || {}).timezone);

function today() { return ymd(clock()); }
var SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export { setZone, at, clock, $, $$, esc, store, pad, ymd, fromYmd, dayStart, addDays, sameDay, DAYS, MONTHS, fmtTime, fmtDur, ICONS, icon, tint, inkOn, today, SHORT_DAYS };
