import { $, $$, DAYS, fmtTime, clock } from './util.js';
import { S } from './state.js';
import { loadEvents } from './data.js';
import { renderWeather } from './weather.js';
import { renderToday } from './home.js';
import { renderTodos } from './todos.js';
import { renderCalendar } from './calendar.js';
import { renderSettings } from './settings.js';
import { renderMeals } from './meals.js';

// ================================================================ rendering
function render() {
  if (S.locked) return;
  renderClock();
  $$('.rail-item').forEach(function (b) { b.classList.toggle('is-on', b.dataset.go === S.view); });
  $$('.view').forEach(function (v) { v.classList.toggle('is-on', v.id === 'view-' + S.view); });
  if (!S.settings) return;
  if (S.view === 'today') renderToday();
  if (S.view === 'calendar') renderCalendar();
  if (S.view === 'todos') renderTodos();
  if (S.view === 'meals') renderMeals();
  if (S.view === 'weather') renderWeather();
  if (S.view === 'settings' && !$('#view-settings').dataset.mounted) renderSettings();
}

function renderClock() {
  var n = clock();
  $('#railClock').innerHTML = fmtTime(n).replace(/ (AM|PM)/, '') + '<small>' + DAYS[n.getDay()].slice(0, 3) + ' ' + n.getDate() + '</small>';
}

function go(view) {
  S.view = view;
  if (view === 'calendar') loadEvents().catch(function () {});
  if (view === 'settings') $('#view-settings').dataset.mounted = '';
  if (view === 'todos') S.allTasks = null;
  if (view === 'meals') S.meals = null;
  render();
  $('#view-' + view).scrollTop = 0;
}

// For data arriving in the background. Drawing replaces the page's elements, which would lose a tap
// in progress or what someone is typing, so wait until neither is happening.
var waiting = 0;
function touching() { return S.pointerDown || Date.now() - S.lastTouch < 400; }
function typing() {
  var a = document.activeElement;
  return !!(a && a.closest && a.closest('.view') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
function repaint() {
  if (S.settings && (touching() || typing())) {
    clearTimeout(waiting);
    waiting = setTimeout(repaint, 500);
    return;
  }
  render();
}

export { repaint, render, renderClock, go };
