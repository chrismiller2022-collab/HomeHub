import { $, store } from './util.js';
import { S } from './state.js';
import { api } from './api.js';
import { sheet } from './ui.js';

// ---------------------------------------------------------------- Parent lock
// On a locked screen (the wall display), kids can look and tick things off, but adding, editing
// and deleting, rewards and Settings ask for the parent PIN. Phones aren't locked unless you
// turn it on for them too.
var unlockedUntil = 0;
function unlock() { unlockedUntil = Date.now() + 5 * 60 * 1000; }
function isLockedScreen() {
  return !!(S.settings && S.settings.hasPin) && (store('lockScreen') === true || (store('lockScreen') == null && /HomeHubKiosk/.test(navigator.userAgent)));
}
function guard(fn) {
  if (!isLockedScreen() || Date.now() < unlockedUntil) return fn();
  var digits = '';
  function pad() {
    return '<h2>Parent PIN</h2><div class="pin-dots">' + [0, 1, 2, 3, 4, 5, 6, 7].slice(0, Math.max(4, digits.length)).map(function (i) {
      return '<i class="' + (i < digits.length ? 'is-on' : '') + '"></i>';
    }).join('') + '</div><div class="pin-msg faint" data-pin-msg>&nbsp;</div><div class="pin-pad">' +
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'ok'].map(function (k) {
        return '<button data-k="' + k + '" class="' + (k === 'ok' ? 'is-ok' : '') + '">' + (k === 'clear' ? '⌫' : k === 'ok' ? 'OK' : k) + '</button>';
      }).join('') + '</div><div class="sheet-actions"><button class="btn" data-close>Cancel</button></div>';
  }
  sheet(pad(), function (root, close) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]');
      if (!b) return;
      var k = b.dataset.k;
      if (k === 'clear') digits = digits.slice(0, -1);
      else if (k !== 'ok' && digits.length < 8) digits += k;
      if (k === 'ok' || digits.length === 8) {
        api('POST', '/api/pin', { pin: digits }).then(function () {
          unlock();
          close();
          fn();
        }, function (err) {
          digits = '';
          root.innerHTML = pad();
          $('[data-pin-msg]', root).textContent = err.message;
        });
        return;
      }
      root.innerHTML = pad();
    });
  });
}

export { unlock, isLockedScreen, guard };
