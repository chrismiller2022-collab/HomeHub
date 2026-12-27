// Household settings: cleaning what clients send, what screens may see, and the parent PIN.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DEFAULT_SETTINGS } from './store.js';
import { normaliseFeedUrl } from './calendar.js';
import { SLOTS } from './meals.js';
import { LEAGUES } from './sports.js';
import { smsConfigured, normalisePhone } from './sms.js';
import { bad } from './errors.js';

var MASK = '••••••••'; // stands in for saved secrets; sending it back keeps the saved value

export function sameSecret(got, want) {
  var a = Buffer.from(String(got || '')), b = Buffer.from(String(want || ''));
  return a.length === b.length && b.length > 0 && timingSafeEqual(a, b);
}
function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'x';
}

// ------------------------------------------------------------------ parent PIN
export function hashPin(pin) {
  var salt = randomBytes(16).toString('hex');
  return 'scrypt$' + salt + '$' + scryptSync(String(pin), salt, 32).toString('hex');
}
export function pinMatches(pin, stored) {
  var p = String(stored || '').split('$');
  if (p.length !== 3) return false;
  return sameSecret(scryptSync(String(pin), p[1], 32).toString('hex'), p[2]);
}
// ------------------------------------------------------------------ settings
// For the Settings screen: everything, with saved secrets masked and the PIN hash left out.
export function editableSettings(s) {
  var copy = Object.assign({}, s, {
    calendars: s.calendars.map(function (c) { return Object.assign({}, c, { url: MASK }); }),
    people: s.people.map(function (p) { return Object.assign({}, p, { phone: p.phone ? MASK : '' }); }),
    hasPin: !!s.parentPinHash
  });
  delete copy.parentPinHash;
  return copy;
}

// What every screen gets: no calendar addresses, phone numbers or PIN hash, ever.
export function publicSettings(s, env) {
  return {
    familyName: s.familyName, timezone: s.timezone, location: s.location, units: s.units,
    weekStartsOn: s.weekStartsOn, nightStart: s.nightStart, nightEnd: s.nightEnd, morningUntil: s.morningUntil, sleepStyle: s.sleepStyle,
    brightness: s.brightness, mealSlots: s.mealSlots, rewards: s.rewards, celebration: s.celebration, goalCelebration: s.goalCelebration,
    dailyStarGoal: s.dailyStarGoal, groceryReminder: s.groceryReminder || null,
    sports: s.sports || [],
    hasPin: !!s.parentPinHash,
    assistant: !!env.ANTHROPIC_API_KEY,
    sms: smsConfigured(env),
    people: s.people.map(function (p) { return { id: p.id, name: p.name, color: p.color, stars: !!p.stars }; }),
    calendars: s.calendars.map(function (c) { return { id: c.id, name: c.name, color: c.color, person: c.person || null, hidden: !!c.hidden }; })
  };
}

export function clampInt(v, lo, hi, dflt) {
  var n = parseInt(v, 10);
  return isNaN(n) ? dflt : Math.min(hi, Math.max(lo, n));
}

export function cleanSettings(input, previous) {
  var s = Object.assign({}, DEFAULT_SETTINGS, previous, input);
  s.parentPinHash = previous.parentPinHash || null; // only changed through PUT /api/pin
  delete s.hasPin;
  var oldCals = {}, oldPeople = {};
  (previous.calendars || []).forEach(function (c) { oldCals[c.id] = c; });
  (previous.people || []).forEach(function (p) { oldPeople[p.id] = p; });
  var color = /^#[0-9a-fA-F]{6}$/;

  s.familyName = String(s.familyName || '').slice(0, 60) || DEFAULT_SETTINGS.familyName;
  try { new Intl.DateTimeFormat('en-US', { timeZone: s.timezone }); } catch (e) { throw bad('Unknown time zone: ' + s.timezone); }
  s.units = s.units === 'celsius' ? 'celsius' : 'fahrenheit';
  s.weekStartsOn = s.weekStartsOn === 1 ? 1 : 0;
  s.nightStart = clampInt(s.nightStart, 0, 24, 22);
  s.morningUntil = clampInt(s.morningUntil, 0, 24, 12);
  s.nightEnd = clampInt(s.nightEnd, 0, 24, 6);
  s.sleepStyle = ['dim', 'clock', 'off'].indexOf(s.sleepStyle) > -1 ? s.sleepStyle : 'dim';
  var b = s.brightness || {};
  s.brightness = {
    mode: ['schedule', 'auto', 'off'].indexOf(b.mode) > -1 ? b.mode : 'schedule',
    day: clampInt(b.day, 10, 100, 100), evening: clampInt(b.evening, 10, 100, 70), night: clampInt(b.night, 5, 100, 15),
    eveningStart: clampInt(b.eveningStart, 12, 23, 19)
  };
  s.mealSlots = (Array.isArray(s.mealSlots) ? s.mealSlots : []).filter(function (x) { return SLOTS.indexOf(x) > -1; });
  if (!s.mealSlots.length) s.mealSlots = ['dinner'];
  s.celebration = ['confetti', 'stars', 'off'].indexOf(s.celebration) > -1 ? s.celebration : 'confetti';
  s.goalCelebration = ['fireworks', 'confetti', 'stars', 'off'].indexOf(s.goalCelebration) > -1 ? s.goalCelebration : 'fireworks';
  s.dailyStarGoal = clampInt(s.dailyStarGoal, 0, 50, 5);
  if (s.location && (s.location.lat === '' || s.location.lat == null)) s.location = null;
  if (s.location) {
    var lat = Number(s.location.lat), lon = Number(s.location.lon);
    if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) throw bad('Location needs a valid latitude and longitude');
    s.location = { name: String(s.location.name || '').slice(0, 60), lat: lat, lon: lon };
  }

  var ids = {};
  s.people = (s.people || []).map(function (p) {
    if (!p.name) throw bad('Every person needs a name');
    var id = p.id || slug(p.name);
    while (ids[id] || id === 'any') id += '-2';
    ids[id] = true;
    // Phone numbers aren't sent to screens; a blank or masked value keeps the saved one.
    var phone = p.phone === MASK || p.phone === undefined ? (oldPeople[p.id] || {}).phone || null : normalisePhone(p.phone);
    if (p.phone && p.phone !== MASK && !phone) throw bad('Couldn’t read the phone number for ' + p.name);
    return { id: id, name: String(p.name).slice(0, 30), color: color.test(p.color) ? p.color : '#5B7FFF', stars: !!p.stars, phone: phone };
  });

  var calIds = {};
  s.calendars = (s.calendars || []).map(function (c) {
    if (!c.name) throw bad('Every calendar needs a name');
    var id = c.id || slug(c.name);
    while (calIds[id]) id += '-2';
    calIds[id] = true;
    var url;
    url = c.url === MASK && oldCals[c.id] ? oldCals[c.id].url : normaliseFeedUrl(c.url);
    return {
      id: id, name: String(c.name).slice(0, 40), url: url,
      color: color.test(c.color) ? c.color : '#5B7FFF',
      person: c.person && ids[c.person] ? c.person : null,
      hidden: !!c.hidden
    };
  });

  var seenTeams = {};
  s.sports = (Array.isArray(s.sports) ? s.sports : []).filter(function (t) {
    if (!t || !LEAGUES[t.league] || !/^\d{1,8}$/.test(String(t.id))) return false;
    var k = t.league + '/' + t.id;
    if (seenTeams[k]) return false;
    seenTeams[k] = true;
    return true;
  }).slice(0, 8).map(function (t) { return { league: t.league, id: String(t.id), name: String(t.name || '').slice(0, 40) }; });

  var rIds = {};
  s.rewards = (s.rewards || []).filter(function (r) { return r && r.title; }).slice(0, 30).map(function (r) {
    var id = r.id || slug(r.title);
    while (rIds[id]) id += '-2';
    rIds[id] = true;
    return { id: id, title: String(r.title).slice(0, 50), emoji: r.emoji ? String(r.emoji).slice(0, 8) : '🎁', stars: clampInt(r.stars, 1, 999, 10) };
  });

  var g = s.groceryReminder;
  s.groceryReminder = g && g.enabled ? {
    enabled: true, day: clampInt(g.day, 0, 6, 4),
    people: (g.people || []).filter(function (id) { return ids[id]; })
  } : null;
  return s;
}
