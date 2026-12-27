import { esc, icon } from './util.js';
import { S, person, avatar, kids } from './state.js';
import { api } from './api.js';
import { loadState } from './data.js';
import { guard } from './lock.js';
import { celebrate } from './celebrate.js';
import { ask, toast, toastErr } from './ui.js';

function renderStars() {
  var goal = S.settings.dailyStarGoal || 0, rewards = S.settings.rewards || [];
  if (!kids().length) return '<div class="empty">Turn on <b>Stars</b> for a person in Settings to start a star chart.</div>';
  return '<div class="lanes">' + kids().map(function (p) {
    var d = S.starDetail[p.id] || { today: 0, week: 0, month: 0, total: 0, balance: 0 };
    var pct = goal ? Math.min(100, Math.round(d.today / goal * 100)) : 0;
    return '<section class="lane stars-card" style="--c:' + p.color + '"><div class="lane-head">' + avatar(p, 44) +
      '<div><b>' + esc(p.name) + '</b><small>' + d.total + ' earned all time</small></div>' +
      '<span class="lane-stars num big">' + icon('star', 26, true) + ' ' + d.balance + '</span></div>' +
      (goal ? '<div class="goal"><div class="row" style="justify-content:space-between"><span class="label">Today</span><b class="num">' + d.today + ' / ' + goal + (d.today >= goal ? ' 🎉' : '') + '</b></div>' +
        '<div class="t-bar"><i style="width:' + pct + '%;background:' + p.color + '"></i></div></div>' : '') +
      '<div class="star-periods"><div><b class="num">' + d.today + '</b><span>today</span></div><div><b class="num">' + d.week + '</b><span>this week</span></div><div><b class="num">' + d.month + '</b><span>this month</span></div></div>' +
      (rewards.length ? '<div class="label" style="margin:14px 2px 8px">Rewards</div>' + rewards.map(function (r) {
        var can = d.balance >= r.stars;
        return '<div class="reward' + (can ? '' : ' is-far') + '"><span class="todo-emoji">' + esc(r.emoji) + '</span><div class="todo-text"><div class="todo-title">' + esc(r.title) + '</div>' +
          '<div class="todo-meta">' + r.stars + '★' + (can ? '' : ' · ' + (r.stars - d.balance) + ' to go') + '</div></div>' +
          (can ? '<button class="btn btn--sm" data-redeem="' + esc(r.id) + '" data-for="' + p.id + '">Redeem</button>' : '') + '</div>';
      }).join('') : '<p class="help" style="margin-top:12px">Add rewards (like “Movie night · 20★”) in Settings.</p>') +
      '</section>';
  }).join('') + '</div>';
}
function redeem(personId, rewardId) {
  var r = (S.settings.rewards || []).filter(function (x) { return x.id === rewardId; })[0], p = person(personId);
  guard(function () {
    ask('Spend ' + r.stars + ' of ' + p.name + '’s stars on “' + r.title + '”?', 'Redeem', function () { api('POST', '/api/redeem', { person: personId, reward: rewardId }).then(function () {
      celebrate(p.color, true);
      toast(esc(p.name) + ' redeemed <b>' + esc(r.title) + '</b>!');
      loadState();
    }, toastErr); });
  });
}

export { renderStars, redeem };
