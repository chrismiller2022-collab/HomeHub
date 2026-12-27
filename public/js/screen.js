import { $, DAYS, MONTHS, fmtTime, clock } from './util.js';
import { S, isNightHour } from './state.js';
import { sheet } from './ui.js';

// ---------------------------------------------------------------- Sleep & brightness
// The Home Hub kiosk app (kiosk/) exposes window.HomeHubNative to drive the real backlight.
var native = window.HomeHubNative || null;
function brightnessNow() {
  var b = (S.settings && S.settings.brightness) || { mode: 'off' };
  if (b.mode === 'off') return 100;
  var h = clock().getHours();
  if (isNightHour()) return b.night;
  return h >= b.eveningStart ? b.evening : b.day;
}
var lastLevel = null;
function applyBrightness() {
  var b = (S.settings && S.settings.brightness) || { mode: 'off' };
  var sleeping = $('#night').classList.contains('is-on');
  if (native && b.mode === 'auto' && !sleeping) {
    if (lastLevel !== 'auto') { try { native.setAutoBrightness(true); } catch (e) { /* older app */ } lastLevel = 'auto'; }
    $('#dimmer').style.opacity = 0;
    return;
  }
  var level = sleeping ? Math.min(brightnessNow(), (S.settings.brightness || {}).night || 15) : brightnessNow();
  if (native) {
    if (lastLevel !== level) { try { native.setBrightness(level / 100); } catch (e) { /* older app */ } lastLevel = level; }
    $('#dimmer').style.opacity = 0;
  } else {
    // No backlight control in a plain browser: darken the page instead.
    $('#dimmer').style.opacity = String(Math.max(0, (100 - level) / 100 * 0.85));
  }
}
function sleepNow() {
  S.sleepManual = true;
  S.nightWokenUntil = 0;
  updateNight();
}
function updateNight() {
  var style = (S.settings && S.settings.sleepStyle) || 'dim';
  var on = S.sleepManual || (style !== 'off' && isNightHour() && Date.now() > S.nightWokenUntil);
  var night = $('#night');
  night.classList.toggle('is-on', on);
  night.classList.toggle('is-clock', on && style === 'clock');
  if (on && style === 'clock') {
    var n = clock();
    night.innerHTML = '<div class="night-clock"><b>' + fmtTime(n).replace(/ (AM|PM)/, '') + '</b><span>' + DAYS[n.getDay()] + ', ' + MONTHS[n.getMonth()] + ' ' + n.getDate() + '</span></div>';
  } else if (!on) night.innerHTML = '';
  applyBrightness();
}

// Tapping the "Offline" badge. The kiosk app (1.2 and later) can open the frame's Wi-Fi settings.
function offlineHelp() {
  var can = native && native.openWifiSettings;
  sheet('<h2>No connection</h2><p style="font-size:18px;line-height:1.45">Showing the last information received. This screen keeps trying and will catch up on its own.</p>' +
    (can ? '' : '<p class="help" style="margin-top:12px">On the frame: hold two fingers still on the screen for 2 seconds, tap <b>Exit to Android</b>, then open Wi-Fi.</p>') +
    '<div class="sheet-actions">' + (can ? '<button class="btn" data-wifi="settings">Wi-Fi settings</button><button class="btn" data-wifi="restart">Restart Wi-Fi</button>' : '') +
    '<button class="btn btn--dark" data-close>Close</button></div>', function (root, close) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-wifi]');
      if (!b) return;
      close();
      if (b.dataset.wifi === 'settings') native.openWifiSettings(); else native.restartWifi();
    });
  });
}

export { offlineHelp, native, brightnessNow, lastLevel, applyBrightness, sleepNow, updateNight };
