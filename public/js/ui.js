import { $, esc } from './util.js';

// ================================================================ UI plumbing
function sheet(html, onMount) {
  var layer = $('#sheetLayer');
  layer.innerHTML = '<div class="sheet" role="dialog">' + html + '</div>';
  layer.classList.add('is-on');
  var root = layer.firstChild;
  function close() { layer.classList.remove('is-on'); layer.innerHTML = ''; }
  layer.onclick = function (e) { if (e.target === layer || e.target.closest('[data-close]')) close(); };
  if (onMount) onMount(root, close);
}

// A yes/no question. Not window.confirm(): the kiosk's WebView never shows it and answers "no".
function ask(question, yes, fn) {
  sheet('<h2>' + esc(question) + '</h2><div class="sheet-actions"><button class="btn" data-close>Cancel</button>' +
    '<button class="btn btn--dark" data-yes>' + esc(yes) + '</button></div>', function (root, close) {
    root.addEventListener('click', function (e) { if (e.target.closest('[data-yes]')) { close(); fn(); } });
  });
}

function toastErr(e) { toast(esc(e.message)); }

function toast(html, undo) {
  var box = $('#toasts');
  var t = document.createElement('div');
  t.className = 'toast' + (undo ? '' : ' toast--plain');
  t.innerHTML = '<span>' + html + '</span>' + (undo ? '<button>Undo</button>' : '');
  box.appendChild(t);
  var gone = setTimeout(function () { t.remove(); }, undo ? 6000 : 3000);
  if (undo) t.querySelector('button').onclick = function () { clearTimeout(gone); t.remove(); undo(); };
}

export { sheet, ask, toast, toastErr };
