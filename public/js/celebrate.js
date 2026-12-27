import { S } from './state.js';

// ---------------------------------------------------------------- Celebrations
// A full-screen canvas. Only one at a time: each holds a screenful of memory, and a kid ticking off
// five to-dos in a row shouldn't stack five of them on a small frame.
function canvas() {
  var old = document.querySelector('.confetti');
  if (old) old.remove();
  var c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = window.innerWidth; c.height = window.innerHeight;
  document.body.appendChild(c);
  return c;
}

// Confetti (or a burst of stars) when a kid finishes a starred to-do; bigger for the daily goal.
function celebrate(color, big) {
  var style = S.settings && (big ? S.settings.goalCelebration || 'fireworks' : S.settings.celebration);
  if (style === 'off') return;
  if (style === 'fireworks') return fireworks(color);
  var c = canvas();
  var ctx = c.getContext('2d'), parts = [], n = big ? 160 : 70;
  var colors = [color, '#FFB000', '#2F6BFF', '#E4007C', '#00A36C', '#8A4DFF'];
  for (var i = 0; i < n; i++) {
    parts.push({
      x: c.width / 2 + (Math.random() - 0.5) * c.width * (big ? 0.8 : 0.3), y: big ? -20 - Math.random() * c.height * 0.4 : c.height * 0.55,
      vx: (Math.random() - 0.5) * (big ? 4 : 12), vy: big ? 2 + Math.random() * 3 : -8 - Math.random() * 9,
      r: 5 + Math.random() * 7, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.3, col: colors[i % colors.length]
    });
  }
  function star(x, y, r) {
    ctx.beginPath();
    for (var k = 0; k < 10; k++) {
      var rr = k % 2 ? r * 0.45 : r, ang = k * Math.PI / 5 - Math.PI / 2;
      ctx.lineTo(x + rr * Math.cos(ang), y + rr * Math.sin(ang));
    }
    ctx.closePath(); ctx.fill();
  }
  var t0 = performance.now(), life = big ? 3200 : 1900;
  (function frame(t) {
    var k = (t - t0) / life;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.6) / 0.4);
    parts.forEach(function (p) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.fillStyle = p.col;
      if (style === 'stars') { star(p.x, p.y, p.r * 1.3); return; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillRect(-p.r, -p.r / 2.5, p.r * 2, p.r / 1.25); ctx.restore();
    });
    if (k < 1 && c.isConnected) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

// Bursts of sparks across the screen for about five seconds.
function fireworks(color) {
  var c = canvas();
  var ctx = c.getContext('2d'), sparks = [], rockets = [], colors = [color, '#FFB000', '#2F6BFF', '#E4007C', '#00A36C', '#8A4DFF', '#FF5A36'];
  var t0 = performance.now(), life = 5200, launches = 9;
  for (var i = 0; i < launches; i++) {
    rockets.push({ at: i * 420 + Math.random() * 200, x: c.width * (0.15 + Math.random() * 0.7), y: c.height, ty: c.height * (0.15 + Math.random() * 0.3),
      col: colors[i % colors.length], fired: false, done: false });
  }
  (function frame(t) {
    var el = t - t0;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'lighter';
    rockets.forEach(function (r) {
      if (r.done || el < r.at) return;
      r.fired = true;
      r.y -= (r.y - r.ty) * 0.09 + 4;
      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath(); ctx.arc(r.x, r.y, 3.5, 0, 6.28); ctx.fill();
      if (r.y - r.ty < 8) {
        r.done = true;
        for (var k = 0; k < 90; k++) {
          var a = Math.random() * 6.28, v = 2 + Math.random() * 6;
          sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, col: k % 3 ? r.col : '#FFF4C2' });
        }
      }
    });
    sparks.forEach(function (p) {
      p.vy += 0.07; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.l -= 0.011;
      if (p.l <= 0) return;
      ctx.globalAlpha = Math.max(0, p.l);
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 6.28); ctx.fill();
    });
    ctx.globalAlpha = 1;
    sparks = sparks.filter(function (p) { return p.l > 0; });
    if ((el < life || sparks.length) && c.isConnected) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

export { celebrate, fireworks };
