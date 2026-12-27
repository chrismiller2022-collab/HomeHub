import { $, esc, fromYmd, DAYS, fmtTime } from './util.js';
import { S } from './state.js';

var WX = {
  0: ['☀️', 'Clear'], 1: ['🌤️', 'Mostly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Cloudy'],
  45: ['🌫️', 'Fog'], 48: ['🌫️', 'Fog'], 51: ['🌦️', 'Drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Drizzle'],
  61: ['🌧️', 'Rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'], 66: ['🌧️', 'Freezing rain'], 67: ['🌧️', 'Freezing rain'],
  71: ['🌨️', 'Snow'], 73: ['🌨️', 'Snow'], 75: ['❄️', 'Heavy snow'], 77: ['🌨️', 'Snow'],
  80: ['🌦️', 'Showers'], 81: ['🌧️', 'Showers'], 82: ['🌧️', 'Heavy showers'], 85: ['🌨️', 'Snow showers'], 86: ['🌨️', 'Snow showers'],
  95: ['⛈️', 'Thunderstorms'], 96: ['⛈️', 'Thunderstorms'], 99: ['⛈️', 'Thunderstorms']
};

// ---------------------------------------------------------------- Today
function weatherBlock() {
  var w = S.weather;
  if (!w) return '';
  var wx = WX[w.current.weather_code] || ['🌡️', ''];
  var d = w.daily;
  return '<div class="weather-now"><div><b class="num">' + Math.round(w.current.temperature_2m) + '°</b>' +
    '<small>' + wx[1] + ' · H ' + Math.round(d.temperature_2m_max[0]) + '° L ' + Math.round(d.temperature_2m_min[0]) + '°' +
    (d.precipitation_probability_max[0] >= 20 ? ' · ' + d.precipitation_probability_max[0] + '% rain' : '') + '</small></div>' +
    '<span class="wx-ico">' + wx[0] + '</span></div>';
}
function wxIcon(code, isDay) {
  if (!isDay && (code === 0 || code === 1)) return '🌙';
  if (!isDay && code === 2) return '☁️';
  return (WX[code] || ['🌡️'])[0];
}
function hourLabel(s) {
  var h = +s.slice(11, 13);
  return h === 0 ? '12a' : h === 12 ? '12p' : h > 12 ? (h - 12) + 'p' : h + 'a';
}
function hourlyBlock(n, cls) {
  var w = S.weather, hr = w && w.hourly;
  if (!hr) return '';
  var key = w.current.time.slice(0, 13), i0 = 0;
  for (var i = 0; i < hr.time.length; i++) if (hr.time[i].slice(0, 13) === key) { i0 = i; break; }
  var out = '';
  for (var j = i0; j < Math.min(hr.time.length, i0 + n); j++) {
    var p = hr.precipitation_probability[j];
    out += '<div><span class="faint">' + (j === i0 ? 'Now' : hourLabel(hr.time[j])) + '</span><b>' + wxIcon(hr.weather_code[j], hr.is_day[j]) + '</b>' +
      Math.round(hr.temperature_2m[j]) + '°<small class="rain' + (p >= 30 ? ' is-wet' : '') + '">' + (p >= 10 ? '💧' + p + '%' : '&nbsp;') + '</small></div>';
  }
  return '<div class="hourly ' + (cls || '') + '">' + out + '</div>';
}
// The day's weather as a graph: icons and hours on top, the temperature line, rain chances below.
function hourlyChart(n) {
  var w = S.weather, hr = w && w.hourly;
  if (!hr) return '';
  var key = w.current.time.slice(0, 13), i0 = 0;
  for (var i = 0; i < hr.time.length; i++) if (hr.time[i].slice(0, 13) === key) { i0 = i; break; }
  var idx = [];
  for (var j = i0; j < Math.min(hr.time.length, i0 + n); j++) idx.push(j);
  if (idx.length < 2) return '';
  var temps = idx.map(function (j) { return hr.temperature_2m[j]; });
  var rain = idx.map(function (j) { return hr.precipitation_probability[j] || 0; });
  var lo = Math.min.apply(null, temps), hi = Math.max.apply(null, temps), span = Math.max(hi - lo, 4);
  var m = idx.length, H = 100;
  var X = function (k) { return (k + 0.5) / m * 1000; }, Y = function (v) { return 28 + (1 - (v - lo) / span) * 60; };
  var pts = temps.map(function (v, k) { return X(k).toFixed(1) + ',' + Y(v).toFixed(1); });
  var iHi = temps.indexOf(hi), iLo = temps.indexOf(lo), step = m > 14 ? 3 : 2;
  var labels = temps.map(function (v, k) {
    if (!(k === 0 || k === iHi || k === iLo || k % step === 0)) return '';
    return '<span class="hc-t' + (k === iHi || k === iLo ? ' is-key' : '') + '" style="left:' + ((k + 0.5) / m * 100) + '%;top:' + Y(v) + '%">' + Math.round(v) + '°</span>';
  }).join('');
  var dots = temps.map(function (v, k) { return '<span class="hc-dot" style="left:' + ((k + 0.5) / m * 100) + '%;top:' + Y(v) + '%"></span>'; }).join('');
  var head = idx.map(function (j, k) {
    return '<div><span class="faint">' + (k === 0 ? 'Now' : hourLabel(hr.time[j])) + '</span><b>' + wxIcon(hr.weather_code[j], hr.is_day[j]) + '</b></div>';
  }).join('');
  var bars = rain.map(function (p) {
    return '<div title="' + p + '% chance of rain"><i style="height:' + Math.max(2, p * 0.34) + 'px;opacity:' + (0.35 + p / 160) + '"></i><small>' + (p >= 10 ? p + '%' : '') + '</small></div>';
  }).join('');
  // A sentence that says what the graph shows.
  var hourOf = function (k) { return fmtTime(new Date(hr.time[idx[k]])).replace(':00', ''); };
  var wet = [];
  rain.forEach(function (p, k) { if (p >= 40) wet.push(k); });
  var now = WX[hr.weather_code[i0]] || ['', ''];
  var say = now[1] + ' now. ' + (wet.length ? 'Rain likely ' + (wet.length === 1 ? 'around ' + hourOf(wet[0]) : hourOf(wet[0]) + '–' + hourOf(wet[wet.length - 1])) + ' (up to ' + Math.max.apply(null, rain) + '%). ' :
    Math.max.apply(null, rain) >= 20 ? 'Small chance of rain (' + Math.max.apply(null, rain) + '%). ' : 'Dry. ') +
    (iHi > iLo ? 'Warming to ' + Math.round(hi) + '° by ' + hourOf(iHi) + '.' : 'Cooling to ' + Math.round(lo) + '° by ' + hourOf(iLo) + '.');
  return '<div class="hchart"><div class="hc-say">' + esc(say) + '</div>' +
    '<div class="hc-row" style="grid-template-columns:repeat(' + m + ',minmax(0,1fr))">' + head + '</div>' +
    '<div class="hc-plot"><svg viewBox="0 0 1000 ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
    '<polygon points="' + X(0) + ',' + H + ' ' + pts.join(' ') + ' ' + X(m - 1) + ',' + H + '" class="hc-area"/>' +
    '<polyline points="' + pts.join(' ') + '" class="hc-line" vector-effect="non-scaling-stroke"/></svg>' + dots + labels + '</div>' +
    '<div class="hc-row hc-rain" style="grid-template-columns:repeat(' + m + ',minmax(0,1fr))">' + bars + '</div>' +
    '<div class="hc-key faint">💧 chance of rain each hour</div></div>';
}
function renderWeather() {
  var el = $('#view-weather'), w = S.weather;
  var head = '<div class="head"><div><h1>Weather</h1><div class="sub">' + esc((S.settings.location && S.settings.location.name) || '') + '</div></div></div>';
  if (!S.settings.location) { el.innerHTML = head + '<div class="empty">Set your town in <b>Settings</b> to see the weather.</div>'; return; }
  if (!w || !w.hourly) { el.innerHTML = head + '<div class="empty">Loading…</div>'; return; }
  var c = w.current, d = w.daily, wx = WX[c.weather_code] || ['🌡️', ''];
  var t = function (s) { return fmtTime(new Date(s)); };
  var lo = Math.min.apply(null, d.temperature_2m_min), hi = Math.max.apply(null, d.temperature_2m_max);
  var days = d.time.map(function (day, i) {
    var a = (d.temperature_2m_min[i] - lo) / (hi - lo || 1) * 100, b = (d.temperature_2m_max[i] - lo) / (hi - lo || 1) * 100;
    var p = d.precipitation_probability_max[i];
    return '<div class="wx-day"><b>' + (i === 0 ? 'Today' : DAYS[fromYmd(day).getDay()].slice(0, 3)) + '</b><span class="wx-day-ico">' + wxIcon(d.weather_code[i], 1) + '</span>' +
      '<span class="rain' + (p >= 30 ? ' is-wet' : '') + '">' + (p >= 10 ? '💧' + p + '%' : '') + '</span>' +
      '<span class="faint num">' + Math.round(d.temperature_2m_min[i]) + '°</span><span class="wx-bar"><i style="left:' + a + '%;right:' + (100 - b) + '%"></i></span>' +
      '<span class="num">' + Math.round(d.temperature_2m_max[i]) + '°</span></div>';
  }).join('');
  el.innerHTML = head +
    '<div class="wx-top"><div class="card wx-now"><span class="wx-big-ico">' + wxIcon(c.weather_code, c.is_day) + '</span><div><b class="num">' + Math.round(c.temperature_2m) + '°</b>' +
    '<div>' + wx[1] + '</div><small>Feels like ' + Math.round(c.apparent_temperature) + '° · H ' + Math.round(d.temperature_2m_max[0]) + '° L ' + Math.round(d.temperature_2m_min[0]) + '°</small></div></div>' +
    '<div class="card wx-facts">' +
    '<div><small>Rain chance</small><b>' + d.precipitation_probability_max[0] + '%</b></div>' +
    '<div><small>Humidity</small><b>' + c.relative_humidity_2m + '%</b></div>' +
    '<div><small>Wind</small><b>' + Math.round(c.wind_speed_10m) + (S.settings.units === 'celsius' ? ' km/h' : ' mph') + '</b></div>' +
    '<div><small>UV index</small><b>' + Math.round(d.uv_index_max[0]) + '</b></div>' +
    '<div><small>Sunrise</small><b>' + t(d.sunrise[0]) + '</b></div>' +
    '<div><small>Sunset</small><b>' + t(d.sunset[0]) + '</b></div></div></div>' +
    '<div class="card" style="margin-top:16px"><div class="label" style="margin-bottom:10px">Next 24 hours</div>' + hourlyChart(24) + '</div>' +
    '<div class="card" style="margin-top:16px"><div class="label" style="margin-bottom:6px">10 days</div>' + days + '</div>';
}
function forecastBlock() {
  var w = S.weather;
  if (!w) return '';
  var d = w.daily;
  var out = '';
  for (var i = 1; i < Math.min(d.time.length, 6); i++) {
    var wx = WX[d.weather_code[i]] || ['🌡️'];
    out += '<div><span class="faint">' + DAYS[fromYmd(d.time[i]).getDay()].slice(0, 3) + '</span><b>' + wx[0] + '</b>' +
      Math.round(d.temperature_2m_max[i]) + '° <span class="faint">' + Math.round(d.temperature_2m_min[i]) + '°</span></div>';
  }
  return '<div class="forecast">' + out + '</div>';
}

export { WX, weatherBlock, wxIcon, hourLabel, hourlyBlock, hourlyChart, renderWeather, forecastBlock };
