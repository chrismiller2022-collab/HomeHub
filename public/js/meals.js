import { $, $$, esc, store, ymd, fromYmd, addDays, sameDay, today, DAYS, MONTHS, icon, clock } from './util.js';
import { S, MEAL_SLOTS, mealSlots, mealWeekStart } from './state.js';
import { api } from './api.js';
import { loadState, loadMeals } from './data.js';
import { guard } from './lock.js';
import { sheet, ask, toast, toastErr } from './ui.js';

function renderMeals() {
  var el = $('#view-meals'), a = mealWeekStart(), slots = mealSlots();
  var head = '<div class="cal-head"><h1>Meals</h1>' +
    (S.settings.assistant ? '<button class="btn btn--dark" data-act="ask">' + icon('chat', 20) + ' Ask the meal planner</button>' : '') +
    '<button class="icon-btn" data-meal-step="-1" aria-label="Previous week">' + icon('left') + '</button>' +
    '<button class="btn btn--sm" data-meal-step="0">This week</button>' +
    '<button class="icon-btn" data-meal-step="1" aria-label="Next week">' + icon('right') + '</button></div>';
  if (!S.meals) { el.innerHTML = head + '<div class="empty">Loading…</div>'; loadMeals().catch(function (e) { toastErr(e); }); return; }

  var rows = '';
  for (var i = 0; i < 7; i++) {
    var d = addDays(a, i), key = ymd(d);
    rows += '<div class="meal-day' + (sameDay(d, clock()) ? ' is-today' : '') + '"><div class="meal-date"><small>' + DAYS[d.getDay()].slice(0, 3) + '</small><b>' + d.getDate() + '</b></div>' +
      '<div class="meal-slots" style="grid-template-columns:repeat(' + slots.length + ',minmax(0,1fr))">' + slots.map(function (s) {
        var list = S.meals.filter(function (m) { return m.date === key && m.slot === s[0]; });
        return '<div class="meal-cell">' + (slots.length > 1 ? '<span class="label">' + s[1] + '</span>' : '') +
          list.map(function (m) {
            return '<button class="meal" data-meal="' + m.id + '"><b>' + esc(m.title) + '</b>' + (m.notes ? '<small>' + esc(m.notes) + '</small>' : m.recipe_url ? '<small>Recipe</small>' : '') + '</button>';
          }).join('') +
          '<button class="meal-add" data-meal-add="' + key + '|' + s[0] + '">' + (list.length ? '+' : '+ ' + s[1]) + '</button></div>';
      }).join('') + '</div></div>';
  }

  var open = (S.groceries || []).filter(function (g) { return !g.done; }), done = (S.groceries || []).filter(function (g) { return g.done; });
  var groceries = '<section class="card groceries"><div class="row" style="justify-content:space-between"><h2>Groceries</h2><span class="faint">' + open.length + ' to buy</span></div>' +
    '<form class="row grocery-add" data-grocery-form><input class="input" name="item" placeholder="Add an item" autocomplete="off"><button class="btn btn--dark btn--sm">Add</button></form>' +
    open.map(groceryRow).join('') + done.map(groceryRow).join('') +
    (done.length ? '<button class="btn btn--sm" data-act="clear-groceries" style="margin-top:10px">Clear checked</button>' : '') +
    (!open.length && !done.length ? '<div class="empty" style="margin-top:10px">Nothing on the list.</div>' : '') + '</section>';

  el.innerHTML = head + '<div class="meals-wrap"><div class="meal-week">' + rows + '</div>' + groceries + '</div>';
}
function groceryRow(g) {
  return '<div class="todo grocery' + (g.done ? ' is-done' : '') + '" style="--c:#1E9E62">' +
    '<button class="todo-check" data-grocery="' + g.id + '" aria-label="Got it"><span style="color:#fff">' + icon('tick', 20) + '</span></button>' +
    '<button class="todo-text" data-grocery="' + g.id + '"><div class="todo-title">' + esc(g.name) + (g.qty ? ' <span class="faint">· ' + esc(g.qty) + '</span>' : '') + '</div>' +
    (g.note ? '<div class="todo-meta">' + esc(g.note) + '</div>' : '') + '</button>' +
    '<button class="todo-edit" data-grocery-del="' + g.id + '" aria-label="Remove">×</button></div>';
}
function toggleGrocery(id) {
  var g = (S.groceries || []).filter(function (x) { return x.id === id; })[0];
  if (!g) return;
  g.done = !g.done;
  renderMeals();
  api('PUT', '/api/groceries/' + id, { done: g.done }).then(loadState, function (e) { toastErr(e); loadMeals(); });
}

function showMeal(id) {
  var m = S.meals.filter(function (x) { return x.id === id; })[0];
  if (!m) return;
  var d = fromYmd(m.date);
  sheet('<div class="label">' + DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + ' · ' + m.slot + '</div><h2 style="margin-top:6px">' + esc(m.title) + '</h2>' +
    (m.notes ? '<p style="font-size:17px">' + esc(m.notes) + '</p>' : '') +
    (m.recipe_url ? '<p class="muted" style="margin-top:8px;word-break:break-all">' + esc(m.recipe_url) + '</p>' : '') +
    (m.ingredients && m.ingredients.length ? '<div class="label" style="margin:14px 0 6px">Ingredients</div><ul class="ingredients">' + m.ingredients.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
    '<div class="sheet-actions"><button class="btn btn--danger" data-act="del">Delete</button><span class="spacer"></span>' +
    (m.ingredients && m.ingredients.length ? '<button class="btn" data-act="shop">Add to groceries</button>' : '') +
    '<button class="btn" data-act="edit">Edit</button><button class="btn btn--dark" data-close>Close</button></div>', function (root, close) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'edit') { close(); guard(function () { editMeal(m); }); }
      if (b.dataset.act === 'shop') { close(); pickGroceries(m); }
      if (b.dataset.act === 'del') {
        guard(function () {
          ask('Remove ' + m.title + ' from the plan?', 'Remove', function () {
            api('DELETE', '/api/meals/' + m.id).then(function () { toast('Removed'); loadMeals(); loadState(); }, toastErr);
          });
        });
      }
    });
  });
}

function editMeal(existing, preset) {
  var m = existing ? JSON.parse(JSON.stringify(existing)) : { date: preset.date, slot: preset.slot, title: '', recipe_url: '', notes: '', ingredients: [] };
  function body() {
    return '<h2>' + (existing ? 'Edit meal' : 'Add a meal') + '</h2><div class="form">' +
      '<div class="row"><label class="field"><span>Recipe link (optional)</span><input class="input" data-f="recipe_url" value="' + esc(m.recipe_url || '') + '" placeholder="https://…" autocomplete="off"></label>' +
      '<button class="btn" data-act="read" style="align-self:flex-end">Read recipe</button></div>' +
      '<label class="field"><span>Meal</span><input class="input" data-f="title" maxlength="120" value="' + esc(m.title) + '" placeholder="Tacos"></label>' +
      '<div class="row"><label class="field"><span>Day</span><input class="input" type="date" data-f="date" value="' + m.date + '"></label>' +
      '<label class="field"><span>Which meal</span><select class="input" data-f="slot">' + MEAL_SLOTS.map(function (s) {
        return '<option value="' + s[0] + '"' + (m.slot === s[0] ? ' selected' : '') + '>' + s[1] + '</option>';
      }).join('') + '</select></label></div>' +
      '<label class="field"><span>Note</span><input class="input" data-f="notes" value="' + esc(m.notes || '') + '" placeholder="Double it for leftovers"></label>' +
      '<label class="field"><span>Ingredients (one per line)</span><textarea class="input" rows="5" data-f="ingredients">' + esc((m.ingredients || []).join('\n')) + '</textarea></label>' +
      '</div><div class="sheet-actions"><button class="btn" data-close>Cancel</button><button class="btn btn--dark" data-act="save">Save</button></div>';
  }
  sheet(body(), function (root, close) {
    function read() {
      $$('[data-f]', root).forEach(function (i) {
        m[i.dataset.f] = i.dataset.f === 'ingredients' ? i.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean) : i.value;
      });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      read();
      if (b.dataset.act === 'read') {
        if (!m.recipe_url) return toast('Paste a recipe link first');
        b.disabled = true; b.textContent = 'Reading…';
        api('GET', '/api/recipe?url=' + encodeURIComponent(m.recipe_url)).then(function (d) {
          if (d.recipe.title && !m.title) m.title = d.recipe.title;
          if (d.recipe.ingredients.length) m.ingredients = d.recipe.ingredients;
          root.innerHTML = body();
          toast(d.recipe.found ? 'Found ' + d.recipe.ingredients.length + ' ingredients' : 'No recipe details on that page; add them by hand');
        }, function (err) { toastErr(err); root.innerHTML = body(); });
        return;
      }
      if (b.dataset.act === 'save') {
        var payload = { meal: { date: m.date, slot: m.slot, title: m.title, recipe_url: m.recipe_url || null, notes: m.notes || null, ingredients: m.ingredients } };
        (existing ? api('PUT', '/api/meals/' + existing.id, payload) : api('POST', '/api/meals', payload)).then(function (d) {
          close();
          loadMeals(); loadState();
          if (!existing && d.meal.ingredients.length) pickGroceries(d.meal);
          else toast('Saved');
        }, function (err) { toastErr(err); });
      }
    });
  });
}

// "Which of these do you already have?" — tick off what's in the house, the rest goes on the list.
function pickGroceries(m) {
  var have = {};
  function body() {
    return '<h2>Shopping for ' + esc(m.title) + '</h2><p class="help" style="margin-bottom:12px">Tap what you already have. The rest goes on the grocery list.</p>' +
      '<div class="pick-list">' + m.ingredients.map(function (x, i) {
        return '<button class="pick' + (have[i] ? ' is-have' : '') + '" data-i="' + i + '"><span>' + (have[i] ? '✓ Have it' : 'Need') + '</span>' + esc(x) + '</button>';
      }).join('') + '</div><div class="sheet-actions"><button class="btn" data-close>Skip</button><button class="btn btn--dark" data-act="add">Add ' +
      m.ingredients.filter(function (_, i) { return !have[i]; }).length + ' to groceries</button></div>';
  }
  sheet(body(), function (root, close) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-i],[data-act]');
      if (!b) return;
      if (b.dataset.i != null) { have[b.dataset.i] = !have[b.dataset.i]; root.innerHTML = body(); return; }
      var items = m.ingredients.filter(function (_, i) { return !have[i]; }).map(function (x) { return { name: x }; });
      api('POST', '/api/groceries', { items: items, meal_id: m.id }).then(function (d) {
        close();
        toast('Added ' + d.added.length + ' to groceries' + (d.already_on_list.length ? ' (' + d.already_on_list.length + ' already there)' : ''));
        loadMeals(); loadState();
      }, function (err) { toastErr(err); });
    });
  });
}

// ---------------------------------------------------------------- Meal planner chat
var chatLog = store('chatLog') || [];
function openChat() {
  function body() {
    return '<h2>Meal planner</h2><div class="chat" data-chat>' +
      (chatLog.length ? chatLog.map(function (m) { return '<div class="bubble ' + m.who + '">' + esc(m.text) + '</div>'; }).join('') :
        '<div class="bubble them">Send me a meal idea or paste a recipe link. I’ll find an open night, check what you already have, and put the rest on the grocery list.</div>') +
      '</div><form class="row grocery-add" data-chat-form><input class="input" name="msg" placeholder="Tacos Thursday, or a recipe link" autocomplete="off"><button class="btn btn--dark">Send</button></form>' +
      '<div class="sheet-actions"><button class="btn btn--sm" data-act="new-chat">New conversation</button><span class="spacer"></span><button class="btn" data-close>Close</button></div>';
  }
  sheet(body(), function (root) {
    function scroll() { var c = $('[data-chat]', root); if (c) c.scrollTop = c.scrollHeight; }
    scroll();
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-act="new-chat"]')) {
        chatLog = []; store('chatLog', chatLog); root.innerHTML = body();
        api('DELETE', '/api/assistant').catch(function () {});
      }
    });
    root.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('[name="msg"]', root), text = input.value.trim();
      if (!text) return;
      chatLog.push({ who: 'me', text: text });
      root.innerHTML = body();
      $('[data-chat]', root).insertAdjacentHTML('beforeend', '<div class="bubble them is-typing">…</div>');
      scroll();
      api('POST', '/api/assistant', { message: text, today: today() }, 75000).then(function (d) {
        chatLog.push({ who: 'them', text: d.reply });
      }, function (err) {
        chatLog.push({ who: 'them', text: 'Sorry: ' + err.message });
      }).then(function () {
        chatLog = chatLog.slice(-40);
        store('chatLog', chatLog);
        root.innerHTML = body();
        scroll();
        var i = $('[name="msg"]', root); if (i) i.focus();
        S.meals = null; loadMeals(); loadState();
      });
    });
    var i = $('[name="msg"]', root); if (i) i.focus();
  });
}

export { renderMeals, groceryRow, toggleGrocery, showMeal, editMeal, pickGroceries, chatLog, openChat };
