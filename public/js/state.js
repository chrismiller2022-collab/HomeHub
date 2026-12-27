import { esc, store, ymd, dayStart, addDays, inkOn, clock, at } from './util.js';

// ================================================================ state
var HOME = 'calendar'; // the view the screen opens on and goes back to
var S = {
  view: HOME,
  settings: null,
  tasks: [],
  stars: {},
  events: [],
  eventsRange: null,
  feedStatus: [],
  weather: null,
  calMode: homeCalMode(),
  calAnchor: dayStart(clock()),
  hiddenCals: store('hiddenCals') || {},
  todoMode: 'today',
  meals: null,
  groceries: null,
  mealAnchor: dayStart(clock()),
  starDetail: {},
  todayMeals: [],
  groceryCount: 0,
  sleepManual: false,
  homeMode: store('homeMode') || 'day',
  sports: [],
  weekMeals: [],
  allTasks: null,
  pending: {},
  nightWokenUntil: 0,
  lastTouch: Date.now(),
  online: true,
  synced: false, // has this page heard from the server yet?
  locked: false, // showing the household-key box
  pointerDown: false
};

// The calendar this screen normally shows. Tapping a day opens its week without changing this.
function homeCalMode() { return store('calMode') || (window.innerWidth > 820 ? 'month' : 'week'); }

// ================================================================ people & calendars
function people() { return (S.settings && S.settings.people) || []; }
function person(id) {
  var p = people().filter(function (x) { return x.id === id; })[0];
  return p || { id: 'any', name: 'Anyone', color: '#6B655B' };
}
function calendars() { return ((S.settings && S.settings.calendars) || []).concat(S.sportCals || []); }
function calById(id) { return calendars().filter(function (c) { return c.id === id; })[0] || { id: id, name: id, color: '#6B655B' }; }
function evColor(ev) { return calById(ev.cals[0]).color; }
function evPeople(ev) {
  var ids = [];
  ev.cals.forEach(function (c) { var p = calById(c).person; if (p && ids.indexOf(p) < 0) ids.push(p); });
  return ids;
}
function avatar(p, size) {
  size = size || 34;
  return '<span class="avatar" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.45) + 'px;background:' +
    p.color + ';color:' + inkOn(p.color) + '">' + esc(p.id === 'any' ? '★' : p.name.charAt(0)) + '</span>';
}
function visibleEvents() {
  return S.events.filter(function (ev) {
    return ev.cals.some(function (c) { return !S.hiddenCals[c]; });
  });
}

// Events overlapping a local day. All-day events use date strings (end exclusive); timed use instants.
function eventsOn(day) {
  var s = dayStart(day), e = addDays(s, 1), key = ymd(s);
  var all = [], timed = [];
  visibleEvents().forEach(function (ev) {
    if (ev.allDay) {
      if (ev.start <= key && ev.end > key) all.push(ev);
    } else {
      var a = at(ev.start), b = at(ev.end);
      if (a < e && (b > s || (+a === +b && a >= s))) timed.push(ev);
    }
  });
  timed.sort(function (x, y) { return at(x.start) - at(y.start); });
  return { allDay: all, timed: timed };
}

// ---------------------------------------------------------------- Calendar
function weekStart(d) {
  var ws = (S.settings && S.settings.weekStartsOn) || 0;
  var x = dayStart(d);
  return addDays(x, -((x.getDay() - ws + 7) % 7));
}

// ---------------------------------------------------------------- Stars & rewards
function kids() { return people().filter(function (p) { return p.stars; }); }

// ---------------------------------------------------------------- Meals
var MEAL_SLOTS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];
function mealSlots() {
  var on = (S.settings && S.settings.mealSlots) || ['dinner'];
  return MEAL_SLOTS.filter(function (s) { return on.indexOf(s[0]) > -1; });
}
function mealWeekStart() { return weekStart(S.mealAnchor); }

// ================================================================ wall-display behaviour
function isNightHour() {
  if (!S.settings) return false;
  var h = clock().getHours(), a = S.settings.nightStart, b = S.settings.nightEnd;
  if (a === b) return false;
  return a < b ? h >= a && h < b : h >= a || h < b;
}

export { HOME, S, homeCalMode, people, person, calendars, calById, evColor, evPeople, avatar, visibleEvents, eventsOn, weekStart, kids, MEAL_SLOTS, mealSlots, mealWeekStart, isNightHour };
