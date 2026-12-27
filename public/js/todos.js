import { $, $$, esc, fromYmd, today, DAYS, MONTHS, icon, inkOn } from './util.js';
import { S, people, person, avatar, kids } from './state.js';
import { api } from './api.js';
import { loadState } from './data.js';
import { guard } from './lock.js';
import { celebrate } from './celebrate.js';
import { renderStars } from './stars.js';
import { sheet, ask, toast, toastErr } from './ui.js';
import { render } from './render.js';

// ---------------------------------------------------------------- To-dos
var SLOTS = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']];
function todoRow(t) {
  var p = person(t.assignee), meta = [];
  if (t.overdue) meta.push('<span class="late">Overdue · ' + esc(t.repeat.replace(/^Due /, 'was due ')) + '</span>');
  else if (t.schedule.type !== 'once') meta.push(esc(t.repeat));
  else if (t.due) meta.push(esc(t.due === today() ? 'Due today' : t.repeat));
  if (t.done && t.doneBy && t.doneBy !== t.assignee) meta.push('by ' + esc(person(t.doneBy).name));
  if (t.stars) meta.push('<span style="color:#C58A00">' + new Array(t.stars + 1).join('★') + '</span>');
  var k = t.key || t.id;
  return '<div class="todo' + (t.done ? ' is-done' : '') + (S.pending[k] ? ' is-pending' : '') + '" data-hold="' + t.id + '" style="--c:' + p.color + '">' +
    '<button class="todo-check" data-done="' + k + '" aria-label="Done">' + '<span style="color:' + inkOn(p.color) + '">' + icon('tick', 22) + '</span></button>' +
    '<button class="todo-text" data-done="' + k + '"><div class="todo-title">' + (t.emoji ? esc(t.emoji) + ' ' : '') + esc(t.title) + '</div>' +
    (meta.length ? '<div class="todo-meta">' + meta.join(' · ') + '</div>' : '') + '</button></div>';
}

// School days: before `morningUntil` the home screen shows the morning list, after it the rest.
function slotWindow() {
  var mu = S.settings && S.settings.morningUntil, n = new Date();
  if (!mu || n.getDay() === 0 || n.getDay() === 6) return null;
  return n.getHours() < mu ? 'morning' : 'later';
}
function inWindow(t, w) {
  if (!w) return true;
  return w === 'morning' ? t.slot !== 'afternoon' && t.slot !== 'evening' : t.slot !== 'morning';
}
function todoWindowToggle() {
  var w = slotWindow();
  if (!w) return '';
  return '<div class="seg"><button data-todo-all="0" class="' + (!S.todoAll ? 'is-on' : '') + '">' + (w === 'morning' ? 'Morning' : 'Afternoon & evening') + '</button>' +
    '<button data-todo-all="1" class="' + (S.todoAll ? 'is-on' : '') + '">Full day</button></div>';
}

function todoLanes(compact) {
  var lanes = people().map(function (p) { return p.id; }).concat(['any']);
  var html = '', w = compact && !S.todoAll ? slotWindow() : null;
  lanes.forEach(function (id) {
    var list = S.tasks.filter(function (t) { return t.assignee === id && inWindow(t, w); });
    if (compact && !list.length) return;
    var p = person(id), done = list.filter(function (t) { return t.done; }).length;
    html += '<section class="lane" style="--c:' + p.color + '"><div class="lane-head">' + avatar(p, 40) +
      '<div><b>' + esc(p.name) + '</b><small>' + (list.length ? done + ' of ' + list.length + ' done' : 'Nothing today') + '</small></div>' +
      (p.stars ? '<span class="lane-stars num">' + icon('star', 18, true) + ' ' + (S.stars[id] || 0) + '</span>' : '') + '</div>';
    if (list.length && done === list.length && !compact) html += '<div class="lane-done">All done! 🎉</div>';
    var groups = [['', list.filter(function (t) { return !t.slot; })]].concat(SLOTS.map(function (s) {
      return [s[1], list.filter(function (t) { return t.slot === s[0]; })];
    }));
    groups.forEach(function (g) {
      if (!g[1].length) return;
      if (g[0]) html += '<div class="label slot-label">' + g[0] + '</div>';
      html += g[1].map(todoRow).join('');
    });
    html += '</section>';
  });
  if (!html) html = '<div class="empty">Nothing to do today. Tap <b>Add</b> to create a to-do.</div>';
  return '<div class="' + (compact ? 'lanes-home' : 'lanes') + '">' + html + '</div>';
}

function renderTodos() {
  var el = $('#view-todos');
  var left = S.tasks.filter(function (t) { return !t.done; }).length;
  var head = '<div class="head"><div><h1>To-dos</h1><div class="sub">' +
    (S.todoMode === 'today' ? (left ? left + ' left for today' : 'All caught up') + ' · press and hold a to-do to edit it' : S.todoMode === 'stars' ? 'Stars earned and rewards' : 'Everything, including what repeats') + '</div></div>' +
    '<div class="row"><div class="seg"><button data-todo-mode="today" class="' + (S.todoMode === 'today' ? 'is-on' : '') + '">Today</button>' +
    '<button data-todo-mode="all" class="' + (S.todoMode === 'all' ? 'is-on' : '') + '">All</button>' +
    (kids().length ? '<button data-todo-mode="stars" class="' + (S.todoMode === 'stars' ? 'is-on' : '') + '">Stars</button>' : '') + '</div>' +
    '<button class="btn btn--dark" data-act="add-todo">' + icon('plus', 20) + 'Add to-do</button></div></div>';
  if (S.todoMode === 'today') { el.innerHTML = head + todoLanes(false); return; }
  if (S.todoMode === 'stars') { el.innerHTML = head + renderStars(); return; }

  if (!S.allTasks) {
    el.innerHTML = head + '<div class="empty">Loading…</div>';
    api('GET', '/api/tasks?today=' + today()).then(function (d) { S.allTasks = d.tasks; render(); }, function (e) { el.innerHTML = head + '<div class="empty">' + esc(e.message) + '</div>'; });
    return;
  }
  var order = people().map(function (p) { return p.id; }).concat(['any']);
  var rank = function (id) { var i = order.indexOf(id); return i < 0 ? order.length : i; };
  var rows = S.allTasks.slice().sort(function (a, b) {
    return rank(a.assignee) - rank(b.assignee) || a.title.localeCompare(b.title);
  }).map(function (t) {
    var p = person(t.assignee);
    return '<div class="manage-row">' + avatar(p, 36) + (t.emoji ? '<span class="todo-emoji">' + esc(t.emoji) + '</span>' : '') +
      '<div class="todo-text"><div class="todo-title">' + esc(t.title) + '</div><div class="todo-meta">' + esc(t.repeat) +
      (t.next ? ' · ' + esc(t.next === today() ? 'today' : DAYS[fromYmd(t.next).getDay()].slice(0, 3) + ' ' + MONTHS[fromYmd(t.next).getMonth()].slice(0, 3) + ' ' + fromYmd(t.next).getDate()) : '') +
      (t.slot ? ' · ' + t.slot : '') + '</div></div>' +
      '<button class="btn btn--sm" data-edit="' + t.id + '">Edit</button></div>';
  }).join('');
  el.innerHTML = head + '<div class="card">' + (rows || '<div class="empty">No to-dos yet.</div>') + '</div>';
}

function findTask(id) {
  return S.tasks.filter(function (t) { return t.id === id; })[0] || (S.allTasks || []).filter(function (t) { return t.id === id; })[0];
}

function doneUrl(t) { return '/api/tasks/' + t.id + '/done?date=' + today() + (t.key && t.key !== t.id ? '&slot=' + t.slot : ''); }
function toggleDone(key) {
  var t = S.tasks.filter(function (x) { return (x.key || x.id) === key; })[0];
  if (!t || S.pending[key]) return;
  if (t.done) {
    // Unticking needs the parent PIN (when one is set), so it can't be tapped on and off for fun.
    return guard(function () {
      t.done = false;
      render();
      api('DELETE', doneUrl(t)).then(loadState, function (e) { toastErr(e); loadState(); });
    });
  }
  if (t.assignee === 'any' && people().length) return whoDidIt(t);
  complete(t, null);
}

function complete(t, by) {
  var k = t.key || t.id;
  S.pending[k] = true;
  render();
  api('POST', '/api/tasks/' + t.id + '/done', { date: today(), by: by, slot: t.slot }).then(function () {
    delete S.pending[k];
    t.done = true;
    t.doneBy = by || t.assignee;
    var earner = person(t.doneBy);
    if (earner.stars) celebrate(earner.color, false);
    toast('<b>' + esc(t.title) + '</b> done' + (t.stars && earner.stars ? ' · +' + t.stars + '★ ' + esc(earner.name) : ''), function () {
      guard(function () { api('DELETE', doneUrl(t)).then(loadState).catch(toastErr); });
    });
    return loadState();
  }).catch(function (e) {
    delete S.pending[k];
    toastErr(e);
    render();
  });
}

function whoDidIt(t) {
  sheet('<h2>Who did “' + esc(t.title) + '”?</h2><div class="choice choice--who">' + people().map(function (p) {
    return '<button data-by="' + p.id + '" style="--c:' + p.color + '">' + avatar(p, 28) + ' ' + esc(p.name) + '</button>';
  }).join('') + '</div><div class="sheet-actions"><button class="btn" data-close>Cancel</button></div>', function (root, close) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-by]');
      if (!b) return;
      close();
      complete(t, b.dataset.by);
    });
  });
}

// ---------------------------------------------------------------- To-do editor
var EMOJI = ['🧹', '🍽️', '🧺', '🛏️', '🗑️', '♻️', '🐶', '🐱', '🐟', '🪴', '📚', '✏️', '🎒', '🎹', '🎸', '⚽', '🏀', '🩰', '🦷', '🚿', '🛁', '👕',
  '👟', '🧥', '🥣', '🥪', '🍎', '💧', '🧃', '🧸', '🧩', '🎨', '💤', '⏰', '🙏', '💪', '🛒', '💊', '💳', '💵', '📞', '💻', '🚗', '⛽', '✉️', '📦',
  '🧽', '🧼', '🪥', '🌱', '🍂', '❄️', '🔧', '💡', '🎁', '🎂', '⭐', '❤️'];
var DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function editTodo(existing) {
  var t = existing ? JSON.parse(JSON.stringify(existing)) : {
    title: '', emoji: '', assignee: people()[0] ? people()[0].id : 'any', slot: null, stars: 0, notes: '',
    schedule: { type: 'once' }
  };
  var sch = t.schedule;
  t.slots = sch.slots ? sch.slots.slice() : t.slot ? [t.slot] : [];
  var draft = {
    type: sch.type, due: sch.due || '', every: sch.every || 1,
    days: sch.days || [new Date().getDay()], day: sch.day || new Date().getDate(),
    start: sch.start || today(), until: sch.until || ''
  };

  function scheduleFields() {
    var every = function (unit) {
      return '<label class="field" style="max-width:150px"><span>Every</span><select class="input" data-f="every">' +
        [1, 2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '"' + (n === +draft.every ? ' selected' : '') + '>' + (n === 1 ? unit : n + ' ' + unit + 's') + '</option>'; }).join('') + '</select></label>';
    };
    var start = '<label class="field"><span>Starting</span><input class="input" type="date" data-f="start" value="' + draft.start + '"></label>' +
      '<label class="field"><span>Until (optional)</span><input class="input" type="date" data-f="until" value="' + draft.until + '"></label>';
    switch (draft.type) {
      case 'once':
        return '<label class="field"><span>Due date (optional — stays on the list until done)</span><input class="input" type="date" data-f="due" value="' + draft.due + '"></label>';
      case 'daily':
        return '<div class="row">' + every('day') + start + '</div>';
      case 'weekly':
        return '<div class="field"><span>On</span><div class="choice" data-days>' + DOW_SHORT.map(function (d, i) {
          return '<button type="button" data-day="' + i + '" class="' + (draft.days.indexOf(i) > -1 ? 'is-on' : '') + '">' + d + '</button>';
        }).join('') + '</div></div><div class="row">' + every('week') + start + '</div>';
      case 'monthly':
        return '<div class="row">' + every('month') + '<label class="field"><span>On day</span><select class="input" data-f="day">' +
          Array.apply(null, Array(31)).map(function (_, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === +draft.day ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') +
          '<option value="-1"' + (+draft.day === -1 ? ' selected' : '') + '>Last day</option></select></label></div><div class="row">' + start + '</div>';
      case 'yearly':
        return '<div class="row"><label class="field"><span>Every year on</span><input class="input" type="date" data-f="start" value="' + draft.start + '"></label></div>';
    }
    return '';
  }

  function body() {
    return '<h2>' + (existing ? 'Edit to-do' : 'New to-do') + '</h2><div class="form">' +
      '<label class="field"><span>What needs doing?</span><input class="input" data-f="title" maxlength="120" value="' + esc(t.title) + '" placeholder="Take out the trash"></label>' +
      '<div class="field"><span>Icon</span><div class="choice emoji-pick">' + ['' ].concat(EMOJI).map(function (e) {
        return '<button type="button" data-emoji="' + e + '" class="' + ((t.emoji || '') === e ? 'is-on' : '') + '">' + (e || '–') + '</button>';
      }).join('') + '</div><input class="input" data-f="emoji" maxlength="8" style="margin-top:8px;max-width:260px" placeholder="Or type / paste any emoji" value="' + esc(EMOJI.indexOf(t.emoji) < 0 ? t.emoji || '' : '') + '"></div>' +
      '<div class="field"><span>Who</span><div class="choice choice--who">' + people().concat([person('any')]).map(function (p) {
        return '<button type="button" data-who="' + p.id + '" style="--c:' + p.color + '" class="' + (t.assignee === p.id ? 'is-on' : '') + '">' + esc(p.name) + '</button>';
      }).join('') + '</div></div>' +
      '<div class="field"><span>Repeat</span><div class="choice">' + [['once', 'One-time'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']].map(function (o) {
        return '<button type="button" data-type="' + o[0] + '" class="' + (draft.type === o[0] ? 'is-on' : '') + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div data-sched>' + scheduleFields() + '</div>' +
      '<div class="field"><span>Time of day' + (draft.type !== 'once' ? ' (pick more than one to repeat it during the day)' : '') + '</span><div class="choice">' + [[null, 'Any time']].concat(SLOTS).map(function (o) {
        return '<button type="button" data-slot="' + (o[0] || '') + '" class="' + ((o[0] ? t.slots.indexOf(o[0]) > -1 : !t.slots.length) ? 'is-on' : '') + '">' + o[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="field"><span>Stars (for kids who collect them)</span><div class="choice">' + [0, 1, 2, 3, 5].map(function (n) {
        return '<button type="button" data-stars="' + n + '" class="' + (+t.stars === n ? 'is-on' : '') + '">' + (n ? n + '★' : 'None') + '</button>';
      }).join('') + '</div></div>' +
      '</div><div class="sheet-actions">' + (existing ? '<button class="btn btn--danger" data-act="delete">Delete</button><span class="spacer"></span>' : '') +
      '<button class="btn" data-close>Cancel</button><button class="btn btn--dark" data-act="save">Save</button></div>';
  }

  sheet(body(), function (root, close) {
    function readInputs() {
      $$('[data-f]', root).forEach(function (i) {
        if (i.dataset.f === 'title') t.title = i.value;
        else if (i.dataset.f === 'emoji') { if (i.value.trim()) t.emoji = i.value.trim(); }
        else draft[i.dataset.f] = i.value;
      });
    }
    function rerender() { readInputs(); root.innerHTML = body(); }
    root.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-emoji]'))) { readInputs(); t.emoji = b.dataset.emoji; var ci = $('[data-f="emoji"]', root); if (ci) ci.value = ''; return rerender(); }
      if ((b = e.target.closest('[data-who]'))) { readInputs(); t.assignee = b.dataset.who; return rerender(); }
      if ((b = e.target.closest('[data-type]'))) { readInputs(); draft.type = b.dataset.type; return rerender(); }
      if ((b = e.target.closest('[data-slot]'))) {
        readInputs();
        var sl = b.dataset.slot, si = t.slots.indexOf(sl);
        if (!sl) t.slots = [];
        else if (si > -1) t.slots.splice(si, 1);
        else if (draft.type === 'once') t.slots = [sl];
        else t.slots.push(sl);
        t.slots.sort(function (a, c) { return ['morning', 'afternoon', 'evening'].indexOf(a) - ['morning', 'afternoon', 'evening'].indexOf(c); });
        return rerender();
      }
      if ((b = e.target.closest('[data-stars]'))) { readInputs(); t.stars = +b.dataset.stars; return rerender(); }
      if ((b = e.target.closest('[data-day]'))) {
        readInputs();
        var d = +b.dataset.day, i = draft.days.indexOf(d);
        if (i > -1 && draft.days.length > 1) draft.days.splice(i, 1); else if (i < 0) draft.days.push(d);
        return rerender();
      }
      if ((b = e.target.closest('[data-act="delete"]'))) {
        ask('Delete “' + t.title + '”? Its history is kept.', 'Delete', function () {
          api('DELETE', '/api/tasks/' + existing.id).then(function () { afterTaskChange('Deleted'); }, toastErr);
        });
        return;
      }
      if ((b = e.target.closest('[data-act="save"]'))) {
        readInputs();
        var schedule = { type: draft.type };
        if (draft.type === 'once') { if (draft.due) schedule.due = draft.due; }
        else {
          schedule.every = +draft.every || 1;
          schedule.start = draft.start || today();
          if (draft.until) schedule.until = draft.until;
          if (draft.type === 'weekly') schedule.days = draft.days;
          if (draft.type === 'monthly') schedule.day = +draft.day;
        }
        var payload = { task: { title: t.title, emoji: t.emoji || null, assignee: t.assignee, slots: draft.type === 'once' ? t.slots.slice(0, 1) : t.slots, stars: t.stars, notes: t.notes, schedule: schedule }, today: today() };
        var req = existing ? api('PUT', '/api/tasks/' + existing.id, payload) : api('POST', '/api/tasks', payload);
        b.disabled = true;
        req.then(function () { close(); afterTaskChange(existing ? 'Saved' : 'Added'); }, function (err) { b.disabled = false; toastErr(err); });
      }
    });
  });
  setTimeout(function () { var i = $('[data-f="title"]'); if (i && !existing) i.focus(); }, 50);
}

function afterTaskChange(msg) {
  S.allTasks = null;
  toast(msg);
  loadState();
}

export { SLOTS, todoRow, slotWindow, inWindow, todoWindowToggle, todoLanes, renderTodos, findTask, doneUrl, toggleDone, complete, whoDidIt, EMOJI, DOW_SHORT, editTodo, afterTaskChange };
