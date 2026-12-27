import { setZone, esc, store, ymd, dayStart, addDays, today, clock } from './util.js';
import { S, person, mealSlots, mealWeekStart } from './state.js';
import { api } from './api.js';
import { celebrate } from './celebrate.js';
import { renderMeals } from './meals.js';
import { toast } from './ui.js';
import { repaint } from './render.js';

// What the server sent last, kept on this device so the display has something to show when it
// starts without Wi-Fi.
function applyState(d) {
  S.settings = d.settings;
  if (setZone(d.settings.timezone)) S.calAnchor = S.mealAnchor = dayStart(clock());
  S.tasks = d.date === today() ? d.tasks : []; // yesterday's ticks would be misleading
  S.stars = d.stars || {};
  S.starDetail = d.starDetail || {};
  S.todayMeals = d.meals || [];
  S.groceryCount = d.groceryCount || 0;
}
function restore() {
  var st = store('state'), ev = store('events'), wx = store('weather');
  if (st && st.settings) applyState(st);
  if (ev && ev.events) { S.events = ev.events; S.sportCals = ev.sportCals || []; }
  if (wx && Date.now() - wx.at < 6 * 3600 * 1000) S.weather = wx.data;
}

function loadState() {
  return api('GET', '/api/state?date=' + today()).then(function (d) {
    var first = !S.synced, before = S.starDetail;
    applyState(d);
    if (d.date !== today()) return loadState(); // asked before knowing the household's time zone, or at midnight
    S.synced = true;
    store('state', d);
    // Daily star goal just reached by a kid: a bigger celebration.
    var goal = d.settings.dailyStarGoal;
    if (!first && goal) Object.keys(S.starDetail).forEach(function (id) {
      if (((before[id] || {}).today || 0) < goal && S.starDetail[id].today >= goal) {
        celebrate(person(id).color, true);
        toast('⭐ <b>' + esc(person(id).name) + '</b> hit today’s star goal!');
      }
    });
    repaint();
  });
}

// Everything on the home screen. Rejects if the server can't be reached.
function refreshAll() {
  return loadState().then(function () {
    loadWeather();
    return Promise.all([loadEvents(true), loadSports(), S.homeMode === 'week' ? loadWeekMeals() : null]);
  });
}

// Fetch a window around what's on screen: the visible week/month plus margin, so paging is instant.
function wantedRange() {
  var a = S.calMode === 'month' ? new Date(S.calAnchor.getFullYear(), S.calAnchor.getMonth(), 1) : S.calAnchor;
  var from = addDays(dayStart(a), -10), to = addDays(dayStart(a), 45);
  var t = dayStart(clock());
  if (t < from) from = addDays(t, -1);
  if (addDays(t, 8) > to) to = addDays(t, 9);
  return { from: from, to: to };
}
function loadEvents(force) {
  var r = wantedRange();
  if (!force && S.eventsRange && r.from >= S.eventsRange.from && r.to <= S.eventsRange.to) return Promise.resolve();
  return api('GET', '/api/events?from=' + r.from.toISOString() + '&to=' + r.to.toISOString()).then(function (d) {
    S.events = d.events;
    S.feedStatus = d.status || [];
    S.sportCals = d.sportCals || [];
    S.eventsRange = r;
    store('events', { at: Date.now(), range: { from: +r.from, to: +r.to }, events: d.events, sportCals: S.sportCals });
    repaint();
  });
}
function loadWeather() {
  var loc = S.settings && S.settings.location;
  if (!loc) { S.weather = null; return; }
  var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day' +
    '&hourly=temperature_2m,precipitation_probability,weather_code,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max,wind_speed_10m_max' +
    '&temperature_unit=' + (S.settings.units === 'celsius' ? 'celsius' : 'fahrenheit') + (S.settings.units === 'celsius' ? '' : '&wind_speed_unit=mph') + '&timezone=auto&forecast_days=10';
  fetch(u).then(function (r) { return r.json(); }).then(function (d) {
    if (!d.current) return;
    S.weather = d;
    store('weather', { at: Date.now(), data: d });
    repaint();
  }).catch(function () { /* weather is optional */ });
}

// ---------------------------------------------------------------- Sports
function loadSports() {
  if (!S.settings || !(S.settings.sports || []).length) { S.sports = []; return Promise.resolve(); }
  return api('GET', '/api/sports').then(function (d) {
    S.sports = d.teams.filter(function (t) { return !t.error; });
    if (S.view === 'today') repaint();
  });
}
function loadWeekMeals() {
  var t0 = dayStart(clock());
  return api('GET', '/api/meals?from=' + ymd(t0) + '&to=' + ymd(addDays(t0, 6))).then(function (d) {
    S.weekMeals = d.meals.filter(function (m) { return m.slot === 'dinner' || mealSlots().length === 1 && m.slot === mealSlots()[0][0]; });
    if (S.view === 'today' && S.homeMode === 'week') repaint();
  });
}
function loadMeals() {
  var a = mealWeekStart();
  return Promise.all([
    api('GET', '/api/meals?from=' + ymd(a) + '&to=' + ymd(addDays(a, 6))),
    api('GET', '/api/groceries')
  ]).then(function (r) {
    S.meals = r[0].meals;
    S.groceries = r[1].items;
    if (S.view === 'meals') renderMeals();
  });
}

export { restore, loadState, refreshAll, loadEvents, loadWeather, loadSports, loadWeekMeals, loadMeals };
