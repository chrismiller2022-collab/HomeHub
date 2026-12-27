import { $, esc, ymd, fromYmd, dayStart, addDays, today, DAYS, MONTHS, SHORT_DAYS, fmtTime, icon, inkOn } from './util.js';
import { S, evColor, avatar, eventsOn, kids, mealSlots } from './state.js';
import { WX, weatherBlock, hourlyChart, forecastBlock } from './weather.js';
import { gameWhen, logoImg, sportsTile, sportsCompact } from './sports.js';
import { todoWindowToggle, todoLanes } from './todos.js';
import { agenda } from './calendar.js';

function renderToday() {
  if (S.homeMode === 'week') return renderWeekHome();
  var now = new Date(), tom = addDays(dayStart(now), 1);
  var el = $('#view-today');
  el.innerHTML =
    '<div class="head"><div class="today-date"><div class="label">' + esc(S.settings.familyName) + '</div>' +
    '<h1>' + DAYS[now.getDay()] + '</h1><div class="sub">' + MONTHS[now.getMonth()] + ' ' + now.getDate() + '</div></div>' +
    '<div class="row" style="align-items:center;gap:22px">' + homeToggle() + weatherBlock() + '</div></div>' +
    headsUpStrip(2, 4) +
    '<div class="today"><div>' + agenda(now) +
    '<div class="tomorrow"><div class="label" style="margin-bottom:8px">Tomorrow · ' + DAYS[tom.getDay()] + '</div>' + agenda(tom, true) + '</div>' +
    (S.weather && S.weather.hourly ? '<div class="card" style="margin-top:14px">' + hourlyChart(12) + '</div>' : '') + forecastBlock() + '</div>' +
    '<div>' + todayMealsCard() + sportsCompact() +
    '<div class="card today-todos"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="font-size:24px">To-dos</h2>' +
    '<div class="row">' + todoWindowToggle() + '<button class="btn btn--sm btn--dark" data-act="add-todo">' + icon('plus', 18) + 'Add</button></div></div>' + todoLanes(true) + '</div></div></div>';
}

function todayMealsCard() {
  var t = today(), slots = mealSlots().map(function (x) { return x[0]; });
  var list = S.todayMeals.filter(function (m) { return m.date === t && slots.indexOf(m.slot) > -1; });
  var tomorrow = S.todayMeals.filter(function (m) { return m.date !== t && m.slot === 'dinner'; })[0];
  return '<button class="card meal-today" data-go="meals"><div class="label">' + (list.length === 1 && list[0].slot === 'dinner' ? 'Dinner tonight' : 'Meals today') + '</div>' +
    (list.length ? list.map(function (m) { return '<div class="meal-today-title">' + (slots.length > 1 ? '<span class="faint">' + esc(m.slot) + ' · </span>' : '') + esc(m.title) + '</div>'; }).join('') :
      '<div class="meal-today-title faint">Nothing planned yet</div>') +
    '<div class="todo-meta">' + (tomorrow ? 'Tomorrow: ' + esc(tomorrow.title) + ' · ' : '') + S.groceryCount + ' on the grocery list</div></button>';
}

// ---------------------------------------------------------------- Heads up
// A few things worth knowing in the next `days` days: chores that aren't everyday, overdue
// to-dos, birthdays, rain, game days, grocery-order day.
function headsUp(days) {
  var items = [], now = new Date(), t0 = dayStart(now);
  function rel(d) {
    var n = Math.round((dayStart(d) - t0) / 864e5);
    return n === 0 ? (now.getHours() >= 15 ? 'tonight' : 'today') : n === 1 ? 'tomorrow' : DAYS[d.getDay()];
  }
  // Occasional chores (trash night, monthly bills), not the everyday or every-weekday ones.
  function occasional(sc) {
    return sc.type === 'monthly' || sc.type === 'yearly' || (sc.type === 'weekly' && (sc.days || []).length <= 2) || (sc.type === 'daily' && sc.every >= 3);
  }
  S.tasks.filter(function (x) { return !x.done && (x.overdue || occasional(x.schedule) || (x.schedule.type === 'once' && x.due && x.due <= ymd(addDays(t0, 1)))); })
    .slice(0, 3).forEach(function (x) {
      items.push({ icon: x.emoji || '✓', text: x.title, when: x.overdue ? 'overdue' : x.due && x.due > today() ? 'tomorrow' : now.getHours() >= 15 ? 'tonight' : 'today', hot: true });
    });
  for (var i = 0; i < days; i++) {
    var d = addDays(t0, i);
    eventsOn(d).allDay.forEach(function (ev) {
      if (/birthday|bday|anniversary/i.test(ev.title) && ev.start === ymd(d)) items.push({ icon: '🎂', text: ev.title.replace(/'s birthday/i, '’s bday'), when: rel(d) });
    });
    var g = S.settings.groceryReminder;
    if (g && g.enabled && d.getDay() === g.day) items.push({ icon: '🛒', text: 'Grocery order day', when: rel(d) + (S.groceryCount ? ' · ' + S.groceryCount + ' items' : '') });
  }
  (S.sports || []).forEach(function (t) {
    var gm = t.live || t.next;
    if (!gm) return;
    var w = gameWhen(gm);
    if (t.live) items.unshift({ icon: '🏈', text: t.team.short + ' ' + gm.us + '–' + gm.them, when: 'LIVE', hot: true });
    else if (w.days < days) items.push({ icon: '🏈', text: t.team.short + (gm.home ? ' vs ' : ' at ') + gm.opponent.name, when: (w.days === 0 ? 'today' : w.day) + (gm.timeKnown ? ' ' + fmtTime(new Date(gm.date), true) : '') });
  });
  var wx = S.weather && S.weather.daily;
  if (wx) {
    for (var j = 0; j < Math.min(days, wx.time.length); j++) {
      if (wx.precipitation_probability_max[j] >= 60) { items.push({ icon: '🌧️', text: 'Rain likely', when: rel(fromYmd(wx.time[j])) + ' · ' + wx.precipitation_probability_max[j] + '%' }); break; }
    }
  }
  return items;
}
function headsUpStrip(days, max) {
  var items = headsUp(days).slice(0, max);
  if (!items.length) return '';
  return '<section class="tile heads-up"><div class="hu-title"><b>Heads up,</b><span>' + items.length + ' thing' + (items.length > 1 ? 's' : '') + '</span></div><div class="hu-items">' +
    items.map(function (x) {
      return '<div class="hu' + (x.hot ? ' is-hot' : '') + '"><span class="hu-ico">' + esc(x.icon) + '</span><b>' + esc(x.text) + '</b><span class="hu-when">' + esc(x.when) + '</span></div>';
    }).join('') + '</div></section>';
}

// ---------------------------------------------------------------- Home: week view
function greeting() {
  var h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function homeToggle() {
  return '<div class="seg home-seg"><button data-home-mode="day" class="' + (S.homeMode !== 'week' ? 'is-on' : '') + '">Day</button>' +
    '<button data-home-mode="week" class="' + (S.homeMode === 'week' ? 'is-on' : '') + '">Week</button></div>';
}
function renderWeekHome() {
  var now = new Date(), t0 = dayStart(now), end = addDays(t0, 6);
  var evCount = 0, mealCount = 0, wx = S.weather && S.weather.daily;
  var cols = '';
  for (var i = 0; i < 7; i++) {
    var d = addDays(t0, i), key = ymd(d), on = eventsOn(d);
    evCount += on.timed.length + on.allDay.length;
    var dinner = (S.weekMeals || []).filter(function (m) { return m.date === key; });
    mealCount += dinner.length;
    var w = wx ? wx.time.indexOf(key) : -1;
    var games = (S.sports || []).map(function (t) {
      var g = t.live || t.next;
      if (!g || ymd(new Date(g.date)) !== key) return '';
      return '<div class="g-game">' + logoImg(t.team.logo, 16, 'chip-logo') + esc(t.team.abbr || t.team.short) + (g.home ? ' vs ' : ' at ') + esc(g.opponent.abbr || g.opponent.name) +
        (g.state === 'in' ? ' · LIVE' : g.timeKnown ? ' · ' + fmtTime(new Date(g.date), true) : '') + '</div>';
    }).filter(Boolean);
    var list = games.concat(on.allDay.map(function (ev) {
      var c = evColor(ev);
      return '<div class="g-all" style="background:' + c + ';color:' + inkOn(c) + '">' + esc(ev.title) + '</div>';
    })).concat(on.timed.map(function (ev) {
      return '<div class="g-ev"><i class="dot" style="background:' + evColor(ev) + '"></i><span>' + fmtTime(new Date(ev.start), true) + '</span> ' + esc(ev.title) + '</div>';
    }));
    cols += '<button class="g-day' + (i === 0 ? ' is-today' : '') + '" data-glance="' + key + '"><div class="g-head"><small>' + (i === 0 ? 'Today' : SHORT_DAYS[d.getDay()]) + '</small><b>' + d.getDate() + '</b>' +
      (w > -1 ? '<span class="g-wx">' + (WX[wx.weather_code[w]] || ['🌡️'])[0] + ' ' + Math.round(wx.temperature_2m_max[w]) + '°</span>' : '') + '</div>' +
      '<div class="g-list">' + list.slice(0, 4).join('') + (list.length > 4 ? '<div class="g-more">+' + (list.length - 4) + ' more</div>' : '') + (!list.length ? '<div class="g-free">Free</div>' : '') + '</div>' +
      (dinner.length ? '<div class="g-meal">🍴 ' + esc(dinner.map(function (m) { return m.title; }).join(', ')) + '</div>' : '') + '</button>';
  }
  var cur = S.weather && S.weather.current;
  var hello = '<section class="tile hello"><div class="row" style="justify-content:space-between;align-items:flex-start"><div class="tile-chip">' + icon('calendar', 16) + ' ' +
    SHORT_DAYS[t0.getDay()] + ' ' + MONTHS[t0.getMonth()].slice(0, 3) + ' ' + t0.getDate() + ' – ' + SHORT_DAYS[end.getDay()] + ' ' + MONTHS[end.getMonth()].slice(0, 3) + ' ' + end.getDate() + '</div>' + homeToggle() + '</div>' +
    '<div class="hello-time num">' + fmtTime(now).replace(/ (AM|PM)/, '') + '<small>' + fmtTime(now).slice(-2).toLowerCase() + '</small></div>' +
    '<div class="hello-text"><b>' + greeting() + ',</b> here’s your week.</div>' +
    '<div class="hello-stats">' + evCount + ' events · ' + mealCount + ' meals planned · ' + S.tasks.filter(function (x) { return !x.done; }).length + ' to-dos today' +
    (cur ? ' · ' + Math.round(cur.temperature_2m) + '° ' + (WX[cur.weather_code] || ['', ''])[1].toLowerCase() : '') + '</div></section>';
  var sports = (S.sports || []).map(sportsTile);
  var row1 = [hello].concat(sports.slice(0, 2));
  if (row1.length < 3) row1.push(starsTile());
  $('#view-today').innerHTML = '<div class="home-week">' +
    '<div class="tiles-3">' + row1.join('') + '</div>' +
    '<section class="tile glance"><div class="glance-cols">' + cols + '</div></section>' +
    headsUpStrip(7, 5) +
    (sports.length > 2 ? '<div class="tiles-3">' + sports.slice(2).join('') + '</div>' : '') + '</div>';
}
function starsTile() {
  var ks = kids();
  if (!ks.length) return '';
  return '<section class="tile stars-mini"><div class="tile-chip">' + icon('star', 16, true) + ' Stars this week</div>' + ks.map(function (p) {
    var d = S.starDetail[p.id] || { week: 0, balance: 0 };
    return '<div class="sm-row">' + avatar(p, 34) + '<b>' + esc(p.name) + '</b><span class="num">' + d.week + '★ this week</span><span class="faint num">' + d.balance + ' to spend</span></div>';
  }).join('') + '</section>';
}

export { renderToday, todayMealsCard, headsUp, headsUpStrip, greeting, homeToggle, renderWeekHome, starsTile };
