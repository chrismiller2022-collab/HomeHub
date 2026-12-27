import { $, $$, esc, store, fromYmd, dayStart, addDays, sameDay, today, icon, clock } from './util.js';
import { HOME, S, homeCalMode, isNightHour } from './state.js';
import { api } from './api.js';
import { restore, loadState, refreshAll, loadEvents, loadWeather, loadSports, loadWeekMeals, loadMeals } from './data.js';
import { findTask, toggleDone, editTodo } from './todos.js';
import { stepCalendar, showEvent, fitMonth } from './calendar.js';
import { settingsClick } from './settings.js';
import { guard } from './lock.js';
import { redeem } from './stars.js';
import { renderMeals, toggleGrocery, showMeal, editMeal, openChat } from './meals.js';
import { native, sleepNow, updateNight, offlineHelp } from './screen.js';
import { report } from './report.js';
import { toast, toastErr } from './ui.js';
import { render, renderClock, go } from './render.js';

// Press and hold a to-do to edit it (the wall display has no hover or right-click).
var hold = { timer: 0, fired: false, x: 0, y: 0 };
document.addEventListener('pointerdown', function (e) {
  var row = e.target.closest('[data-hold]');
  hold.fired = false;
  clearTimeout(hold.timer);
  if (!row) return;
  hold.x = e.clientX; hold.y = e.clientY;
  hold.timer = setTimeout(function () { hold.fired = true; guard(function () { editTodo(findTask(row.dataset.hold)); }); }, 600);
});
document.addEventListener('pointermove', function (e) {
  if (Math.abs(e.clientX - hold.x) + Math.abs(e.clientY - hold.y) > 12) clearTimeout(hold.timer);
});
['pointerup', 'pointercancel'].forEach(function (t) { document.addEventListener(t, function () { clearTimeout(hold.timer); }); });
document.addEventListener('contextmenu', function (e) { if (e.target.closest('[data-hold]')) e.preventDefault(); });

document.addEventListener('click', function (e) {
  if (hold.fired) { hold.fired = false; return; }
  var b = e.target.closest('button, [data-ev], [data-day]');
  if (!b) return;
  if (b.dataset.go) return b.dataset.go === 'settings' ? guard(function () { go('settings'); }) : go(b.dataset.go);
  if (b.dataset.ev) return showEvent(b.dataset.ev);
  if (b.closest('#sheetLayer')) return;
  if (b.dataset.done) return toggleDone(b.dataset.done);
  if (b.dataset.edit) return guard(function () { editTodo(findTask(b.dataset.edit)); });
  if (b.dataset.act === 'add-todo') return guard(function () { editTodo(null); });
  if (b.dataset.act === 'sleep') return sleepNow();
  if (b.dataset.act === 'offline') return offlineHelp();
  if (b.dataset.todoAll) { S.todoAll = b.dataset.todoAll === '1'; return render(); }
  if (b.dataset.homeMode) {
    S.homeMode = b.dataset.homeMode;
    store('homeMode', S.homeMode);
    if (S.homeMode === 'week') loadWeekMeals().catch(function () {});
    return render();
  }
  if (b.dataset.glance) { S.calAnchor = fromYmd(b.dataset.glance); S.calMode = 'week'; return go('calendar'); }
  if (b.dataset.redeem) return redeem(b.dataset.for, b.dataset.redeem);
  if (b.dataset.meal) return showMeal(b.dataset.meal);
  if (b.dataset.mealAdd) { var mp = b.dataset.mealAdd.split('|'); return guard(function () { editMeal(null, { date: mp[0], slot: mp[1] }); }); }
  if (b.dataset.mealStep != null) {
    S.mealAnchor = +b.dataset.mealStep === 0 ? dayStart(clock()) : addDays(S.mealAnchor, 7 * +b.dataset.mealStep);
    S.meals = null;
    return renderMeals();
  }
  if (b.dataset.act === 'ask') return openChat();
  if (b.dataset.grocery) return toggleGrocery(b.dataset.grocery);
  if (b.dataset.groceryDel) {
    return api('DELETE', '/api/groceries/' + b.dataset.groceryDel).then(function () { loadMeals(); loadState(); }, function (err) { toastErr(err); });
  }
  if (b.dataset.act === 'clear-groceries') {
    return api('DELETE', '/api/groceries?done=1').then(function () { loadMeals(); }, function (err) { toastErr(err); });
  }
  if (b.dataset.todoMode) { S.todoMode = b.dataset.todoMode; return render(); }
  if (b.dataset.calMode) { S.calMode = b.dataset.calMode; store('calMode', S.calMode); render(); return loadEvents().catch(function () {}); }
  if (b.dataset.calStep != null) return stepCalendar(+b.dataset.calStep);
  if (b.dataset.cal) {
    if (S.hiddenCals[b.dataset.cal]) delete S.hiddenCals[b.dataset.cal]; else S.hiddenCals[b.dataset.cal] = true;
    store('hiddenCals', S.hiddenCals);
    return render();
  }
  if (b.dataset.day && b.classList.contains('mday')) {
    S.calAnchor = fromYmd(b.dataset.day);
    S.calMode = 'week';
    render();
    return loadEvents().catch(function () {});
  }
  if (b.closest('#view-settings')) return settingsClick(e);
});

document.addEventListener('change', function (e) {
  var i = e.target.closest('[data-local]');
  if (!i) return;
  store(i.dataset.local, i.type === 'checkbox' ? i.checked : (i.value || null));
  toast('Saved for this device');
});

document.addEventListener('submit', function (e) {
  var f = e.target.closest('[data-grocery-form]');
  if (!f) return;
  e.preventDefault();
  var v = f.item.value.trim();
  if (!v) return;
  api('POST', '/api/groceries', { items: [{ name: v }] }).then(function (d) {
    if (d.already_on_list.length) toast(esc(v) + ' is already on the list');
    loadMeals().then(function () { var i = $('[data-grocery-form] input'); if (i) i.focus(); });
    loadState();
  }, function (err) { toastErr(err); });
});
$('#night').addEventListener('click', function () {
  S.sleepManual = false;
  S.nightWokenUntil = Date.now() + 2 * 60 * 1000; // tap to wake for two minutes
  updateNight();
});
['pointerdown', 'touchstart', 'keydown'].forEach(function (t) {
  document.addEventListener(t, function () { S.lastTouch = Date.now(); }, { passive: true, capture: true });
});
document.addEventListener('pointerdown', function () { S.pointerDown = true; }, true);
['pointerup', 'pointercancel'].forEach(function (t) {
  document.addEventListener(t, function () { S.pointerDown = false; S.lastTouch = Date.now(); }, true);
});

// ------------------------------------------------------------------ refreshing
// Nothing is fetched at night or while a phone's tab is in the background. That matters for cost:
// the database is billed for the time it's awake, and each query keeps it up for 5 more minutes.
// So every repeating request belongs in this table rather than in its own timer.
var MIN = 60 * 1000;
var JOBS = [
  { every: 10 * MIN, run: loadState, unless: function () { return S.view === 'settings'; } },
  { every: 30 * MIN, run: function () { return loadEvents(true); } },
  { every: 30 * MIN, run: loadWeather },
  { every: 30 * MIN, run: loadWeekMeals, unless: function () { return S.homeMode !== 'week'; } },
  { every: 10 * MIN, run: loadSports, unless: liveGame },
  { every: MIN, run: loadSports, unless: function () { return !liveGame(); } }
];
function liveGame() { return (S.sports || []).some(function (t) { return t.live; }); }

var lastSync = 0, syncing = false;
function sync() {
  if (syncing) return;
  syncing = true;
  lastSync = Date.now();
  JOBS.forEach(function (j) { j.last = lastSync; });
  refreshAll().catch(function () { /* the badge shows it; tick() tries again */ }).then(function () { syncing = false; updateNight(); });
}
function runJobs() {
  if (document.hidden) return;
  var now = Date.now();
  // Never connected, or lost the connection: keep trying, day or night, until everything is current.
  if (!S.online || !S.synced) { if (now - lastSync > 30 * 1000) sync(); return; }
  if (isNightHour()) return;
  if (now - lastSync > 60 * MIN && JOBS.every(function (j) { return now - j.last > j.every; })) return sync(); // first thing in the morning
  JOBS.forEach(function (j) {
    if (now - j.last < j.every || (j.unless && j.unless())) return;
    j.last = now;
    Promise.resolve(j.run()).catch(function () {});
  });
}

// Once a night the page reloads, to pick up new code and free memory. Only once the server answers,
// and not while someone is using it.
var lastDay = today(), reloadDue = false, reloadTried = 0;
function nightlyReload() {
  if (!reloadDue || document.hidden || Date.now() - S.lastTouch < 5 * MIN || Date.now() - reloadTried < 10 * MIN) return;
  reloadTried = Date.now();
  fetch('/api/health', { cache: 'no-store' }).then(function (r) { if (r.ok) location.reload(); }, function () {});
}

function atHome() { return S.view === HOME && S.calMode === homeCalMode() && sameDay(S.calAnchor, clock()); }
function goHome() {
  S.calMode = homeCalMode();
  S.calAnchor = dayStart(clock());
  go(HOME);
}

function tick() {
  if (S.locked) return;
  renderClock();
  updateNight();
  // Wander back home after a few idle minutes (not while editing settings or a sheet is open).
  if (!atHome() && S.view !== 'settings' && Date.now() - S.lastTouch > 3 * MIN && !$('#sheetLayer').classList.contains('is-on')) goHome();
  if (today() !== lastDay) {
    lastDay = today();
    reloadDue = true;
    if (!document.hidden) sync();
  }
  nightlyReload();
  runJobs();
}

function start() {
  $$('[data-icon]').forEach(function (s) { s.innerHTML = icon(s.dataset.icon, 28); });
  restore();
  render();
  updateNight();
  sync();
  setInterval(tick, 15 * 1000);
  window.addEventListener('online', sync);
  window.addEventListener('resize', fitMonth);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastSync > MIN) sync(); });
  // Someone's at the screen: make sure it's current.
  document.addEventListener('pointerdown', function () {
    if (S.locked || S.view === 'settings' || Date.now() - JOBS[0].last < MIN) return;
    JOBS[0].last = Date.now();
    loadState().catch(function () {});
  }, true);
  // Keeps a copy of the app on the device, so it opens without Wi-Fi (sw.js).
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
  report('start', { screen: innerWidth + 'x' + innerHeight, kiosk: native ? native.version() : null });
  window.HUB_STARTED = true;
}
start();
