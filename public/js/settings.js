import { $, $$, esc, store, DAYS, fmtTime, icon } from './util.js';
import { S, MEAL_SLOTS } from './state.js';
import { api } from './api.js';
import { loadState, loadEvents, loadWeather, loadSports } from './data.js';
import { unlock } from './lock.js';
import { native } from './screen.js';
import { toast, toastErr } from './ui.js';

// ---------------------------------------------------------------- Settings
var draftSettings = null;
function renderSettings() {
  var el = $('#view-settings');
  el.dataset.mounted = '1';
  el.innerHTML = '<div class="head"><div><h1>Settings</h1><div class="sub">Easiest from a phone or laptop: open this page there with the same link.</div></div></div><div class="empty">Loading…</div>';
  api('GET', '/api/settings').then(function (d) {
    draftSettings = d.settings;
    S.settingsSms = d.sms;
    S.settingsAssistant = d.assistant;
    drawSettings();
  }, function (e) { el.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
}

function drawSettings() {
  var s = draftSettings, el = $('#view-settings');
  var statusFor = function (id) {
    var st = S.feedStatus.filter(function (x) { return x.id === id; })[0];
    if (!st) return '';
    return st.ok ? '<span class="status-ok">Synced · ' + st.count + ' events in view</span>' : '<span class="status-bad">' + esc(st.error) + '</span>';
  };
  var personOpts = function (sel, blank) {
    return '<option value="">' + (blank || 'Nobody in particular') + '</option>' + s.people.map(function (p, i) {
      return '<option value="' + esc(p.id || ('new' + i)) + '"' + (p.id && p.id === sel ? ' selected' : '') + '>' + esc(p.name || '(unnamed)') + '</option>';
    }).join('');
  };
  var opt = function (v, label, cur) { return '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + label + '</option>'; };
  var pct = function (key, lo) {
    var out = '';
    for (var v = 100; v >= lo; v -= 5) out += opt(v, v + '%', s.brightness[key]);
    return out;
  };
  var g = s.groceryReminder || { enabled: false, day: 4, people: [] };
  var lock = store('lockScreen');
  var lockOn = lock === true || (lock == null && /HomeHubKiosk/.test(navigator.userAgent));

  el.innerHTML = '<div class="head"><div><h1>Settings</h1><div class="sub">Easiest from a phone or laptop: open this page there with the same link.</div></div>' +
    '<button class="btn btn--dark" data-act="save-settings">Save</button></div><div class="settings">' +

    '<section class="card form"><h2>Household</h2><div class="row">' +
    '<label class="field"><span>Name shown on the display</span><input class="input" data-s="familyName" value="' + esc(s.familyName) + '"></label>' +
    '<label class="field"><span>Time zone</span><input class="input" data-s="timezone" value="' + esc(s.timezone) + '" placeholder="America/Chicago"></label></div>' +
    '<div class="row"><label class="field"><span>Weather location</span><input class="input" data-loc-q value="' + esc(s.location ? s.location.name : '') + '" placeholder="City or ZIP"></label>' +
    '<button class="btn" data-act="find-loc" style="align-self:flex-end">Find</button></div><div data-loc-results class="choice"></div>' +
    (s.location ? '<p class="help">Weather for ' + esc(s.location.name) + ' (' + s.location.lat.toFixed(2) + ', ' + s.location.lon.toFixed(2) + ') · <button class="faint" data-act="clear-loc"><u>remove</u></button></p>' : '') +
    '<div class="row"><label class="field"><span>Units</span><select class="input" data-s="units">' + opt('fahrenheit', '°F', s.units) + opt('celsius', '°C', s.units) + '</select></label>' +
    '<label class="field"><span>Week starts</span><select class="input" data-s="weekStartsOn" data-num>' + opt(0, 'Sunday', s.weekStartsOn) + opt(1, 'Monday', s.weekStartsOn) + '</select></label></div></section>' +

    '<section class="card form"><h2>Screen: sleep and brightness</h2>' +
    '<div class="row"><label class="field"><span>At night</span><select class="input" data-s="sleepStyle">' + opt('dim', 'Dim the screen', s.sleepStyle) + opt('clock', 'Show only a dim clock', s.sleepStyle) + opt('off', 'Stay on', s.sleepStyle) + '</select></label>' +
    '<label class="field"><span>Night from</span><select class="input" data-s="nightStart" data-num>' + hourOpts(s.nightStart) + '</select></label>' +
    '<label class="field"><span>until</span><select class="input" data-s="nightEnd" data-num>' + hourOpts(s.nightEnd) + '</select></label></div>' +
    '<div class="row"><label class="field"><span>School days: home screen shows the morning to-dos until</span><select class="input" data-s="morningUntil" data-num>' +
    '<option value="0"' + (!s.morningUntil ? ' selected' : '') + '>Off (always the full day)</option>' +
    [9, 10, 11, 12, 13, 14, 15].map(function (h) { return '<option value="' + h + '"' + (+s.morningUntil === h ? ' selected' : '') + '>' + fmtTime(new Date(2000, 0, 1, h, 0)) + '</option>'; }).join('') +
    '</select></label></div>' +
    '<div class="row"><label class="field"><span>Brightness</span><select class="input" data-b="mode">' + opt('schedule', 'By time of day', s.brightness.mode) + opt('auto', 'Automatic (light sensor)', s.brightness.mode) + opt('off', 'Always full', s.brightness.mode) + '</select></label>' +
    '<label class="field"><span>Daytime</span><select class="input" data-b="day" data-num>' + pct('day', 10) + '</select></label>' +
    '<label class="field"><span>Evening from</span><select class="input" data-b="eveningStart" data-num>' + hourOpts(s.brightness.eveningStart).replace(/<option value="([0-9]|1[01])"[^>]*>[^<]*<\/option>/g, '') + '</select></label>' +
    '<label class="field"><span>Evening</span><select class="input" data-b="evening" data-num>' + pct('evening', 10) + '</select></label>' +
    '<label class="field"><span>Night</span><select class="input" data-b="night" data-num>' + pct('night', 5) + '</select></label></div>' +
    '<p class="help">' + (native ? 'This screen controls its backlight directly.' : 'In a regular browser this darkens the page. The Home Hub kiosk app on the frame sets the real backlight, and “Automatic” uses the frame’s light sensor if it has one.') +
    ' Tap the moon in the sidebar to put the screen to sleep any time; tap the screen to wake it.</p></section>' +

    '<section class="card form"><h2>People</h2><p class="help">Everyone who gets to-dos. Turn on stars for kids who earn them. A mobile number lets that person text the meal planner and get grocery reminders.</p>' +
    s.people.map(function (p, i) {
      return '<div class="list-item"><div class="row"><label class="field"><span>Name</span><input class="input" data-p="' + i + '" data-k="name" value="' + esc(p.name) + '"></label>' +
        '<label class="field" style="flex:none;min-width:0"><span>Color</span><input class="color" type="color" data-p="' + i + '" data-k="color" value="' + esc(p.color) + '"></label>' +
        '<label class="field"><span>Mobile (optional)</span><input class="input" type="tel" data-p="' + i + '" data-k="phone" value="' + esc(p.phone || '') + '" placeholder="(555) 123-4567"></label>' +
        '<label class="check-row"><input type="checkbox" data-p="' + i + '" data-k="stars"' + (p.stars ? ' checked' : '') + '> Stars</label>' +
        '<button class="btn btn--sm btn--danger" data-del-person="' + i + '">Remove</button></div></div>';
    }).join('') + '<div><button class="btn btn--sm" data-act="add-person">' + icon('plus', 16) + ' Add person</button></div></section>' +

    '<section class="card form"><h2>Google Calendars</h2><p class="help">For each calendar: open Google Calendar on a computer → Settings (gear) → click the calendar under “Settings for my calendars” → ' +
    '“Integrate calendar” → copy <b>Secret address in iCal format</b>. Shared and family calendars work too, from any Google account. ' +
    'Treat that address like a password. Changes in Google show up here within ~5–10 minutes.</p>' +
    s.calendars.map(function (c, i) {
      return '<div class="list-item"><div class="row"><label class="field"><span>Name</span><input class="input" data-c="' + i + '" data-k="name" value="' + esc(c.name) + '"></label>' +
        '<label class="field" style="flex:none;min-width:0"><span>Color</span><input class="color" type="color" data-c="' + i + '" data-k="color" value="' + esc(c.color) + '"></label>' +
        '<label class="field"><span>Whose calendar</span><select class="input" data-c="' + i + '" data-k="person">' + personOpts(c.person) + '</select></label></div>' +
        '<label class="field"><span>Secret address in iCal format</span><input class="input" data-c="' + i + '" data-k="url" value="' + esc(c.url) + '" placeholder="https://calendar.google.com/calendar/ical/…/private-…/basic.ics" autocomplete="off"></label>' +
        '<div class="row"><label class="check-row"><input type="checkbox" data-c="' + i + '" data-k="hidden"' + (c.hidden ? ' checked' : '') + '> Hide on the display</label>' +
        '<span style="flex:1">' + statusFor(c.id) + '</span><button class="btn btn--sm btn--danger" data-del-cal="' + i + '">Remove</button></div></div>';
    }).join('') + '<div><button class="btn btn--sm" data-act="add-cal">' + icon('plus', 16) + ' Add calendar</button></div></section>' +

    '<section class="card form"><h2>Meals and groceries</h2>' +
    '<div class="field"><span>Meals to plan each day</span><div class="choice">' + MEAL_SLOTS.map(function (m) {
      return '<button type="button" data-slotchk="' + m[0] + '" class="' + (s.mealSlots.indexOf(m[0]) > -1 ? 'is-on' : '') + '">' + m[1] + '</button>';
    }).join('') + '</div></div>' +
    '<label class="check-row"><input type="checkbox" data-g="enabled"' + (g.enabled ? ' checked' : '') + '> Text a grocery-order reminder every</label>' +
    '<div class="row"><label class="field"><span>Day</span><select class="input" data-g="day" data-num>' + DAYS.map(function (d, i) { return opt(i, d, g.day); }).join('') + '</select></label>' +
    '<div class="field"><span>To</span><div class="choice">' + s.people.filter(function (p) { return p.id; }).map(function (p) {
      return '<button type="button" data-gp="' + esc(p.id) + '" class="' + (g.people.indexOf(p.id) > -1 ? 'is-on' : '') + '">' + esc(p.name) + '</button>';
    }).join('') + '</div></div></div>' +
    '<p class="help">The reminder lists what’s on the grocery list and this week’s meals. ' +
    (S.settingsSms ? 'Texting is set up.' : '<b>Texting isn’t set up yet</b>: add the Twilio settings in Vercel (see the README). Until then, add a weekly to-do like “Order groceries” on Thursdays.') + ' ' +
    (S.settingsAssistant ? 'The meal planner is on: family members can text it, or use “Ask the meal planner” on the Meals screen.' : '<b>The meal planner is off</b>: it needs ANTHROPIC_API_KEY in Vercel.') + '</p></section>' +

    '<section class="card form"><h2>Sports teams</h2><p class="help">Shown as score tiles on the home screen, with live scores on game day. Data from ESPN.</p>' +
    (s.sports || []).map(function (t, i) {
      return '<div class="team-row"><b style="flex:1">' + esc(t.name) + '</b><span class="faint">' + esc(LEAGUE_NAMES[t.league] || t.league) + '</span>' +
        '<button class="btn btn--sm btn--danger" data-del-team="' + i + '">Remove</button></div>';
    }).join('') +
    '<div class="row"><label class="field" style="flex:none;min-width:0;width:240px"><span>League</span><select class="input" data-team-league>' +
    Object.keys(LEAGUE_NAMES).map(function (k) { return '<option value="' + k + '">' + LEAGUE_NAMES[k] + '</option>'; }).join('') + '</select></label>' +
    '<label class="field"><span>Team</span><input class="input" data-team-q placeholder="Auburn, Bengals, Reds…"></label>' +
    '<button class="btn" data-act="find-team" style="align-self:flex-end">Find</button></div><div class="choice" data-team-results></div></section>' +

    '<section class="card form"><h2>Stars and rewards</h2><div class="row">' +
    '<label class="field"><span>Daily star goal (per kid)</span><input class="input" type="number" min="0" max="50" data-s="dailyStarGoal" data-num value="' + (s.dailyStarGoal || 0) + '"></label>' +
    '<label class="field"><span>When a starred to-do is done</span><select class="input" data-s="celebration">' + opt('confetti', 'Confetti', s.celebration) + opt('stars', 'Shower of stars', s.celebration) + opt('off', 'No animation', s.celebration) + '</select></label>' +
    '<label class="field"><span>When a kid hits the daily star goal</span><select class="input" data-s="goalCelebration">' + opt('fireworks', 'Fireworks', s.goalCelebration || 'fireworks') + opt('confetti', 'Big confetti', s.goalCelebration) + opt('stars', 'Big shower of stars', s.goalCelebration) + opt('off', 'No animation', s.goalCelebration) + '</select></label></div>' +
    '<div class="field"><span>Rewards kids can spend stars on</span></div>' +
    s.rewards.map(function (r, i) {
      return '<div class="row"><label class="field" style="flex:none;min-width:0;width:80px"><span>Icon</span><input class="input" data-r="' + i + '" data-k="emoji" value="' + esc(r.emoji || '🎁') + '"></label>' +
        '<label class="field"><span>Reward</span><input class="input" data-r="' + i + '" data-k="title" value="' + esc(r.title) + '" placeholder="Movie night"></label>' +
        '<label class="field" style="flex:none;min-width:0;width:110px"><span>Stars</span><input class="input" type="number" min="1" data-r="' + i + '" data-k="stars" value="' + r.stars + '"></label>' +
        '<button class="btn btn--sm btn--danger" data-del-reward="' + i + '" style="align-self:flex-end">Remove</button></div>';
    }).join('') + '<div><button class="btn btn--sm" data-act="add-reward">' + icon('plus', 16) + ' Add reward</button></div></section>' +

    '<section class="card form"><h2>Parent lock</h2><p class="help">With a PIN set, a locked screen lets kids look around and tick things off, but adding, editing, deleting, rewards and Settings ask for the PIN (it stays unlocked for 5 minutes).</p>' +
    '<div class="row">' + (s.hasPin ? '<label class="field"><span>Current PIN</span><input class="input" type="password" inputmode="numeric" data-pin="current" autocomplete="off"></label>' : '') +
    '<label class="field"><span>' + (s.hasPin ? 'New PIN (blank removes it)' : 'New PIN (4–8 digits)') + '</span><input class="input" type="password" inputmode="numeric" data-pin="pin" autocomplete="off"></label>' +
    '<button class="btn" data-act="set-pin" style="align-self:flex-end">' + (s.hasPin ? 'Change PIN' : 'Set PIN') + '</button></div>' +
    '<label class="check-row"><input type="checkbox" data-local="lockScreen"' + (lockOn ? ' checked' : '') + '> Lock this screen' + (/HomeHubKiosk/.test(navigator.userAgent) ? ' (on by default in the kiosk app)' : '') + '</label></section>' +

    '<section class="card form"><h2>This device</h2><div class="row"><label class="field"><span>Who uses this device?</span><select class="input" data-local="person">' + personOpts(store('person'), 'Shared / the wall display') + '</select></label></div>' +
    '<p class="help">On your own phone, pick yourself: meals and groceries you add are marked as yours, and the meal planner knows who it’s talking to. Signed in with the household key. ' +
    '<button class="faint" data-act="forget-key"><u>Sign this device out</u></button></p></section>' +
    '<div><button class="btn btn--dark" data-act="save-settings">Save settings</button></div></div>';
}

var LEAGUE_NAMES = {
  'college-football': 'College football', nfl: 'NFL', 'mens-college-basketball': 'Men’s college basketball',
  'womens-college-basketball': 'Women’s college basketball', nba: 'NBA', wnba: 'WNBA', mlb: 'MLB', nhl: 'NHL'
};

function hourOpts(sel) {
  var out = '';
  for (var h = 0; h <= 24; h++) out += '<option value="' + h + '"' + (h === +sel ? ' selected' : '') + '>' + (h === 24 ? 'Midnight' : fmtTime(new Date(2000, 0, 1, h, 0))) + '</option>';
  return out;
}

function readSettingsForm() {
  var s = draftSettings, el = $('#view-settings');
  function val(i) { return i.type === 'checkbox' ? i.checked : i.hasAttribute('data-num') ? +i.value : i.value; }
  $$('[data-s]', el).forEach(function (i) { s[i.dataset.s] = val(i); });
  $$('[data-b]', el).forEach(function (i) { s.brightness[i.dataset.b] = val(i); });
  $$('[data-p]', el).forEach(function (i) { s.people[+i.dataset.p][i.dataset.k] = val(i); });
  $$('[data-c]', el).forEach(function (i) { s.calendars[+i.dataset.c][i.dataset.k] = val(i); });
  $$('[data-r]', el).forEach(function (i) { s.rewards[+i.dataset.r][i.dataset.k] = i.dataset.k === 'stars' ? +i.value : i.value; });
  s.groceryReminder = s.groceryReminder || { enabled: false, day: 4, people: [] };
  $$('[data-g]', el).forEach(function (i) { s.groceryReminder[i.dataset.g] = val(i); });
}

function settingsClick(e) {
  var b = e.target.closest('[data-act],[data-del-person],[data-del-cal],[data-del-reward],[data-del-team],[data-team-pick],[data-loc-pick],[data-slotchk],[data-gp]');
  if (!b || !draftSettings) return;
  readSettingsForm();
  var s = draftSettings;
  if (b.dataset.slotchk) {
    var si = s.mealSlots.indexOf(b.dataset.slotchk);
    if (si > -1 && s.mealSlots.length > 1) s.mealSlots.splice(si, 1); else if (si < 0) s.mealSlots.push(b.dataset.slotchk);
    return drawSettings();
  }
  if (b.dataset.gp) {
    var gi = s.groceryReminder.people.indexOf(b.dataset.gp);
    if (gi > -1) s.groceryReminder.people.splice(gi, 1); else s.groceryReminder.people.push(b.dataset.gp);
    return drawSettings();
  }
  if (b.dataset.delReward != null) { s.rewards.splice(+b.dataset.delReward, 1); return drawSettings(); }
  if (b.dataset.delTeam != null) { s.sports.splice(+b.dataset.delTeam, 1); return drawSettings(); }
  if (b.dataset.teamPick) {
    s.sports = s.sports || [];
    s.sports.push(JSON.parse(b.dataset.teamPick));
    toast('Added. Save settings to keep it.');
    return drawSettings();
  }
  if (b.dataset.delPerson != null) { s.people.splice(+b.dataset.delPerson, 1); return drawSettings(); }
  if (b.dataset.delCal != null) { s.calendars.splice(+b.dataset.delCal, 1); return drawSettings(); }
  if (b.dataset.locPick != null) { s.location = JSON.parse(b.dataset.locPick); return drawSettings(); }
  switch (b.dataset.act) {
    case 'add-person':
      var palette = ['#2F6BFF', '#E4007C', '#00A36C', '#FFB000', '#8A4DFF', '#FF6B2C', '#00A3C4'];
      s.people.push({ name: '', color: palette[s.people.length % palette.length], stars: false });
      return drawSettings();
    case 'find-team':
      var lg = $('[data-team-league]').value, tq = $('[data-team-q]').value.trim();
      api('GET', '/api/sports/search?league=' + encodeURIComponent(lg) + '&q=' + encodeURIComponent(tq)).then(function (d) {
        var box = $('[data-team-results]');
        box.innerHTML = d.teams.length ? d.teams.map(function (t) {
          return '<button data-team-pick="' + esc(JSON.stringify({ league: lg, id: t.id, name: t.short || t.name })) + '">' +
            (t.logo ? '<img src="' + esc(t.logo) + '" width="22" height="22" alt="" style="vertical-align:middle;margin-right:6px">' : '') + esc(t.name) + '</button>';
        }).join('') : '<span class="faint">No match</span>';
      }, function (err) { toastErr(err); });
      return;
    case 'add-reward':
      s.rewards.push({ emoji: '🎁', title: '', stars: 10 });
      return drawSettings();
    case 'set-pin':
      var cur = $('[data-pin="current"]'), np = $('[data-pin="pin"]');
      api('PUT', '/api/pin', { current: cur ? cur.value : '', pin: np.value }).then(function (d) {
        s.hasPin = d.hasPin;
        unlock();
        toast(d.hasPin ? 'PIN saved' : 'PIN removed');
        drawSettings();
        loadState();
      }, function (err) { toastErr(err); });
      return;
    case 'add-cal':
      s.calendars.push({ name: '', url: '', color: '#2F6BFF', person: null, hidden: false });
      return drawSettings();
    case 'clear-loc':
      s.location = null;
      return drawSettings();
    case 'find-loc':
      var q = $('[data-loc-q]').value.trim();
      if (!q) return;
      fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&name=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (d) {
        var box = $('[data-loc-results]');
        if (!d.results || !d.results.length) { box.innerHTML = '<span class="faint">No match. Try a city name.</span>'; return; }
        box.innerHTML = d.results.map(function (r) {
          var loc = { name: r.name + (r.admin1 ? ', ' + r.admin1 : ''), lat: r.latitude, lon: r.longitude };
          return '<button data-loc-pick="' + esc(JSON.stringify(loc)) + '">' + esc(loc.name + (r.country_code ? ' (' + r.country_code + ')' : '')) + '</button>';
        }).join('');
      }).catch(function () { toast('Location search failed'); });
      return;
    case 'forget-key':
      store('key', null);
      location.reload();
      return;
    case 'save-settings':
      api('PUT', '/api/settings', { settings: s }).then(function () {
        toast('Settings saved');
        $('#view-settings').dataset.mounted = '';
        S.eventsRange = null;
        return loadState().then(function () { loadWeather(); loadSports().catch(function () {}); return loadEvents(true); }).then(function () { if (S.view === 'settings') renderSettings(); });
      }, function (err) { toastErr(err); });
  }
}

export { draftSettings, renderSettings, drawSettings, LEAGUE_NAMES, hourOpts, readSettingsForm, settingsClick };
