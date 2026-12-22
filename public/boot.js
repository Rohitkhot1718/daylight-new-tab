// Runs before first paint. Keep in sync with src/lib/boot.ts.
(function () {
  try {
    var r = document.documentElement;
    var b = JSON.parse(localStorage.getItem('boot') || 'null');
    if (!b || !b.env) return;
    r.setAttribute('data-env', b.env);
    if (b.rm) r.setAttribute('data-reduce-motion', '');
    if (b.night) r.setAttribute('data-night', '');
    if (b.shadow) r.setAttribute('data-shadow', '');
    if (b.blink !== false) r.setAttribute('data-blink', '');
    if (b.title) document.title = b.title;
    if (b.vars) for (var k in b.vars) r.style.setProperty(k, b.vars[k]);
    var full = b.full || null;
    var thumb = b.thumb ? localStorage.getItem(b.thumb) : null;
    if (b.env === 'daily') {
      var d = JSON.parse(localStorage.getItem('daily-photo') || 'null');
      if (d && d.small) full = d.url;
      thumb = localStorage.getItem('daily-thumb');
    }
    // A tiny blurred copy is here instantly; the app lays the real photo over it a moment later.
    var first = thumb || full;
    if (first) r.style.setProperty('--photo', 'url("' + first + '")');
  } catch (e) {
    /* first run or bad cache: CSS defaults */
  }
})();
