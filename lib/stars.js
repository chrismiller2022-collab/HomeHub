import { parseDate, addDays } from './schedule.js';

// Stars per person: earned today / this week / this month / all time, spent, and balance.
export function starSummary(earned, spent, today, weekStartsOn) {
  var dow = new Date(parseDate(today)).getUTCDay();
  var weekStart = addDays(today, -((dow - weekStartsOn + 7) % 7));
  var month = today.slice(0, 7);
  var out = {};
  function row(id) { return out[id] || (out[id] = { today: 0, week: 0, month: 0, total: 0, spent: 0, balance: 0 }); }
  earned.forEach(function (c) {
    if (!c.done_by || !c.stars) return;
    var r = row(c.done_by), day = String(c.day).slice(0, 10);
    r.total += c.stars;
    if (day === today) r.today += c.stars;
    if (day >= weekStart && day <= today) r.week += c.stars;
    if (day.slice(0, 7) === month) r.month += c.stars;
  });
  spent.forEach(function (x) { row(x.person).spent += x.stars; });
  Object.keys(out).forEach(function (id) { out[id].balance = out[id].total - out[id].spent; });
  return out;
}
