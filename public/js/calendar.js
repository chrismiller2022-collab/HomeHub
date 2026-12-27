import { $, $$, esc, ymd, fromYmd, dayStart, addDays, sameDay, DAYS, MONTHS, fmtTime, fmtDur, icon, tint, inkOn, clock, at } from './util.js';
import { S, person, calendars, calById, evColor, evPeople, avatar, eventsOn, weekStart } from './state.js';
import { loadEvents } from './data.js';
import { sheet } from './ui.js';
import { render } from './render.js';

function allDayChips(list) {
  if (!list.length) return '';
  return '<div class="allday">' + list.map(function (ev) {
    var c = evColor(ev);
    return '<button class="allday-chip" data-ev="' + ev.id + '" style="background:' + c + ';color:' + inkOn(c) + '">' + esc(ev.title) + '</button>';
  }).join('') + '</div>';
}

function evCard(ev, now) {
  var a = at(ev.start), b = at(ev.end), c = evColor(ev);
  var past = b <= now, live = a <= now && b > now;
  var who = evPeople(ev).map(function (id) { return avatar(person(id), 26); }).join('');
  var meta = [];
  if (ev.location) meta.push(esc(ev.location));
  if (ev.cals.length > 1 || !who) meta.unshift(ev.cals.map(function (id) { return esc(calById(id).name); }).join(' + '));
  return '<button class="ev' + (past ? ' is-past' : '') + (live ? ' is-now' : '') + '" data-ev="' + ev.id + '" style="--c:' + c + '">' +
    '<div class="ev-time num">' + fmtTime(a) + '<small>' + (live ? 'until ' + fmtTime(b) : fmtDur(b - a)) + '</small></div>' +
    '<div class="ev-body"><div class="ev-title">' + esc(ev.title) + '</div>' + (meta.length ? '<div class="ev-meta">' + meta.join(' · ') + '</div>' : '') + '</div>' +
    (who ? '<div class="ev-who">' + who + '</div>' : '') + '</button>';
}

function agenda(day, compact) {
  var now = clock(), on = eventsOn(day);
  if (!on.timed.length && !on.allDay.length) return '<div class="empty">' + (compact ? 'Nothing yet' : 'Nothing on the calendar') + '</div>';
  var html = allDayChips(on.allDay), placedNow = false;
  var timed = compact ? on.timed.slice(0, 4) : on.timed;
  html += '<div class="agenda">';
  timed.forEach(function (ev) {
    if (!compact && sameDay(day, now) && !placedNow && at(ev.start) > now) {
      html += '<div class="now-line">' + fmtTime(now) + '</div>';
      placedNow = true;
    }
    html += evCard(ev, now);
  });
  if (compact && on.timed.length > 4) html += '<div class="faint" style="padding:4px 8px">+' + (on.timed.length - 4) + ' more</div>';
  return html + '</div>';
}

function pill(ev) {
  var c = evColor(ev);
  if (ev.allDay) return '<button class="pill pill--allday" data-ev="' + ev.id + '" style="--c:' + c + ';color:' + inkOn(c) + '"><b>' + esc(ev.title) + '</b></button>';
  var a = at(ev.start);
  return '<button class="pill" data-ev="' + ev.id + '" style="--c:' + c + ';--cl:' + tint(c, 0.85) + '"><b>' + esc(ev.title) + '</b><small>' + fmtTime(a, true) +
    (ev.location ? ' · ' + esc(ev.location) : '') + '</small></button>';
}

function renderCalendar() {
  var el = $('#view-calendar');
  var a = S.calAnchor, title, grid = '';
  if (S.calMode === 'week') {
    var ws = weekStart(a), we = addDays(ws, 6);
    title = MONTHS[ws.getMonth()].slice(0, 3) + ' ' + ws.getDate() + ' – ' + (we.getMonth() !== ws.getMonth() ? MONTHS[we.getMonth()].slice(0, 3) + ' ' : '') + we.getDate();
    grid = '<div class="week">';
    for (var i = 0; i < 7; i++) {
      var d = addDays(ws, i), on = eventsOn(d);
      grid += '<div class="wday' + (sameDay(d, clock()) ? ' is-today' : '') + '"><div class="wday-head"><small>' + DAYS[d.getDay()].slice(0, 3) + '</small><b>' + d.getDate() + '</b></div>' +
        on.allDay.map(pill).join('') + on.timed.map(pill).join('') + '</div>';
    }
    grid += '</div>';
  } else {
    var first = new Date(a.getFullYear(), a.getMonth(), 1), gs = weekStart(first);
    title = MONTHS[a.getMonth()] + ' ' + a.getFullYear();
    grid = '<div class="month">';
    for (var k = 0; k < 7; k++) grid += '<div class="month-dow">' + DAYS[addDays(gs, k).getDay()].slice(0, 3) + '</div>';
    for (var j = 0; j < 42; j++) {
      var md = addDays(gs, j);
      if (j === 35 && md.getMonth() !== a.getMonth()) break;
      grid += '<button class="mday' + (md.getMonth() !== a.getMonth() ? ' is-other' : '') + (sameDay(md, clock()) ? ' is-today' : '') + '" data-day="' + ymd(md) + '">' +
        '<span class="mday-num">' + md.getDate() + '</span><span class="mday-list"></span></button>';
    }
    grid += '</div>';
  }

  var filters = calendars().length > 1 ? '<div class="cal-filters">' + calendars().map(function (c) {
    return '<button class="cal-filter' + (S.hiddenCals[c.id] ? ' is-off' : '') + '" data-cal="' + c.id + '"><i class="dot" style="background:' + c.color + '"></i>' + esc(c.name) + '</button>';
  }).join('') + '</div>' : '';
  var broken = S.feedStatus.filter(function (s) { return !s.ok; });
  var warn = broken.length ? '<div class="card" style="margin-bottom:14px;color:var(--bad)">Couldn’t load: ' + broken.map(function (s) { return esc(calById(s.id).name) + ' (' + esc(s.error) + ')'; }).join(', ') + '</div>' : '';
  var none = !calendars().length ? '<div class="empty" style="margin-bottom:14px">No calendars yet. Add your Google Calendars in <b>Settings</b>.</div>' : '';

  el.innerHTML = '<div class="cal-head"><h1>' + title + '</h1>' + filters +
    '<div class="seg"><button data-cal-mode="week" class="' + (S.calMode === 'week' ? 'is-on' : '') + '">Week</button><button data-cal-mode="month" class="' + (S.calMode === 'month' ? 'is-on' : '') + '">Month</button></div>' +
    '<button class="icon-btn" data-cal-step="-1" aria-label="Previous">' + icon('left') + '</button>' +
    '<button class="btn btn--sm" data-cal-step="0">Today</button>' +
    '<button class="icon-btn" data-cal-step="1" aria-label="Next">' + icon('right') + '</button></div>' +
    none + warn + grid;
  fitMonth();
}

// The month fills the screen, so how many events fit in a day depends on the screen and on how many
// weeks the month has. Measure one day, then fill them all to match.
function fitMonth() {
  var lists = $$('#view-calendar .mday-list');
  if (!lists.length || !lists[0].clientHeight) return;
  var fit = Math.max(1, Math.floor(lists[0].clientHeight / parseFloat(getComputedStyle(lists[0]).lineHeight)));
  lists.forEach(function (box) {
    var on = eventsOn(fromYmd(box.parentNode.dataset.day)), list = on.allDay.concat(on.timed);
    var show = list.length > fit ? fit - 1 : list.length;
    box.innerHTML = list.slice(0, show).map(monthLine).join('') +
      (list.length > show ? '<span class="mmore">+' + (list.length - show) + ' more</span>' : '');
  });
}

function monthLine(ev) {
  var c = evColor(ev);
  return ev.allDay ? '<span class="mpill mpill--allday" style="--c:' + c + ';color:' + inkOn(c) + '">' + esc(ev.title) + '</span>' :
    '<span class="mpill"><i class="dot" style="background:' + c + '"></i><span>' + esc(ev.title) + '</span></span>';
}

function stepCalendar(n) {
  if (n === 0) S.calAnchor = dayStart(clock());
  else if (S.calMode === 'week') S.calAnchor = addDays(S.calAnchor, 7 * n);
  else S.calAnchor = new Date(S.calAnchor.getFullYear(), S.calAnchor.getMonth() + n, 1);
  render();
  loadEvents().catch(function () {});
}

function showEvent(id) {
  var ev = S.events.filter(function (e) { return e.id === id; })[0];
  if (!ev) return;
  var when;
  if (ev.allDay) {
    var s = fromYmd(ev.start), e = addDays(fromYmd(ev.end), -1);
    when = DAYS[s.getDay()] + ', ' + MONTHS[s.getMonth()] + ' ' + s.getDate() + (ymd(s) !== ymd(e) ? ' – ' + DAYS[e.getDay()] + ', ' + MONTHS[e.getMonth()] + ' ' + e.getDate() : '') + ' · All day';
  } else {
    var a = at(ev.start), b = at(ev.end);
    when = DAYS[a.getDay()] + ', ' + MONTHS[a.getMonth()] + ' ' + a.getDate() + ' · ' + fmtTime(a) + ' – ' + fmtTime(b);
  }
  sheet('<div class="label">' + ev.cals.map(function (c) { return '<i class="dot" style="background:' + calById(c).color + '"></i> ' + esc(calById(c).name); }).join(' &nbsp; ') + '</div>' +
    '<h2 style="margin-top:8px">' + esc(ev.title) + '</h2><p style="font-size:19px">' + when + '</p>' +
    (ev.location ? '<p class="muted" style="margin-top:10px;font-size:17px">' + icon('pin', 18) + ' ' + esc(ev.location) + '</p>' : '') +
    (ev.notes ? '<p style="margin-top:14px;white-space:pre-wrap;font-size:16px;line-height:1.45">' + esc(ev.notes) + '</p>' : '') +
    '<div class="sheet-actions"><button class="btn btn--dark" data-close>Close</button></div>');
}

export { allDayChips, evCard, agenda, pill, renderCalendar, fitMonth, stepCalendar, showEvent };
