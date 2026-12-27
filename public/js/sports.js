import { esc, dayStart, DAYS, MONTHS, SHORT_DAYS, fmtTime, clock, at } from './util.js';
import { S } from './state.js';

function gameWhen(g) {
  var d = at(g.date), t = dayStart(clock()), days = Math.round((dayStart(d) - t) / 864e5);
  var day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? DAYS[d.getDay()] : SHORT_DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate();
  return { day: day, time: g.timeKnown ? fmtTime(d) : 'Time TBD', days: days };
}
function oppName(g) { return (g.opponent.rank ? '#' + g.opponent.rank + ' ' : '') + g.opponent.name; }
function logoImg(src, size, cls) {
  return src ? '<img class="' + (cls || 'team-logo') + '" src="' + esc(src) + '" width="' + size + '" height="' + size + '" alt="" loading="lazy">' : '';
}

function sportsTile(t) {
  var tm = t.team, g = t.live || t.next, color = tm.color || '#1D1B18';
  var chip = '<div class="tile-chip" style="color:' + color + '">' + logoImg(tm.logo, 20, 'chip-logo') + esc(tm.short) +
    (tm.standing ? ' · ' + esc(tm.standing.replace(/^(\d+\w*) in /, '$1 ')) : '') + (tm.record ? ' · ' + esc(tm.record) : '') + '</div>';
  if (!g) {
    return '<section class="tile sport" style="--tc:' + color + '">' + chip +
      '<div class="sport-off">' + logoImg(tm.logo, 64) + '<div><b>No games scheduled</b><span class="muted">Season over · see you next year</span></div></div>' +
      lastLine(t) + '</section>';
  }
  var home = g.home, us = { name: tm.short, logo: tm.logo }, them = { name: oppName(g), logo: g.opponent.logo };
  var left = home ? them : us, right = home ? us : them;
  var mid = '<div class="mu-names"><b>' + esc(left.name) + '</b><span>' + (g.neutral ? 'vs' : 'at') + '</span><b>' + esc(right.name) + '</b></div>';
  var info;
  if (g.state === 'in') {
    var ls = home ? g.them : g.us, rs = home ? g.us : g.them;
    info = '<div class="mu-score num">' + esc(ls) + '<span>–</span>' + esc(rs) + '</div><div class="pill-row"><span class="pill-chip is-live">● LIVE · ' + esc(g.detail) + '</span>' +
      (g.tv.length ? '<span class="pill-chip">' + esc(g.tv[0]) + '</span>' : '') + '</div>';
  } else {
    var w = gameWhen(g);
    info = '<div class="pill-row"><span class="pill-chip">' + esc(w.day) + ' · ' + esc(w.time) + '</span>' +
      (w.days > 1 && w.days < 30 ? '<span class="pill-chip"><i class="dot" style="background:var(--bad)"></i> in ' + w.days + ' days</span>' : '') +
      (g.tv.length ? '<span class="pill-chip">' + esc(g.tv.join(' / ')) + '</span>' : '') + '</div>';
  }
  return '<section class="tile sport" style="--tc:' + color + '">' + chip +
    '<div class="matchup">' + logoImg(left.logo, 64) + mid + logoImg(right.logo, 64) + '</div>' + info + lastLine(t) + '</section>';
}
function lastLine(t) {
  var l = t.last;
  if (!l) return '';
  return '<div class="sport-last"><span class="res res-' + l.result + '">' + l.result + ' ' + esc(l.us) + '–' + esc(l.them) + '</span> ' +
    (l.home ? 'vs ' : 'at ') + esc(oppName(l)) + '</div>';
}
// One line per team for the Day view: only when a game is live or within a week.
function sportsCompact() {
  var rows = (S.sports || []).filter(function (t) {
    var g = t.live || t.next;
    return g && (t.live || gameWhen(g).days < 7);
  }).map(function (t) {
    var g = t.live || t.next, tm = t.team;
    var text = g.state === 'in'
      ? '<b class="num">' + esc(tm.abbr || tm.short) + ' ' + esc(g.us) + ' – ' + esc(g.them) + ' ' + esc(g.opponent.abbr) + '</b> <span class="pill-chip is-live">● ' + esc(g.detail) + '</span>'
      : '<b>' + esc(tm.short) + (g.home ? ' vs ' : ' at ') + esc(oppName(g)) + '</b><small>' + esc(gameWhen(g).day + ' · ' + gameWhen(g).time) + (g.tv.length ? ' · ' + esc(g.tv[0]) : '') + '</small>';
    return '<div class="sport-row" style="--tc:' + (tm.color || '#1D1B18') + '">' + logoImg(tm.logo, 36) + '<div>' + text + '</div>' + logoImg(g.opponent.logo, 28, 'team-logo opp') + '</div>';
  });
  return rows.length ? '<div class="card sport-compact">' + rows.join('') + '</div>' : '';
}

export { gameWhen, oppName, logoImg, sportsTile, lastLine, sportsCompact };
