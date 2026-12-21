(function () {
  var html = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var forced = window.matchMedia('(forced-colors: active)');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  var narrow = window.matchMedia('(max-width: 700px)');

  var menu = document.querySelector('.menu');
  var links = document.getElementById('primary-links');
  if (menu && links) {
    var bar = menu.closest ? menu.closest('.nav') : null;
    var shut = function () {
      menu.setAttribute('aria-expanded', 'false');
      links.classList.remove('open');
    };
    menu.addEventListener('click', function () {
      var open = menu.getAttribute('aria-expanded') !== 'true';
      menu.setAttribute('aria-expanded', open ? 'true' : 'false');
      links.classList.toggle('open', open);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('open')) { shut(); menu.focus(); }
    });
    var phone = window.matchMedia('(max-width: 760px)');
    if (phone.addEventListener) phone.addEventListener('change', function (e) { if (!e.matches) shut(); });
    if (bar) bar.addEventListener('focusout', function (e) {
      if (links.classList.contains('open') && e.relatedTarget && !bar.contains(e.relatedTarget)) shut();
    });
  }

  var memo = {};
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function out4(t) { return 1 - Math.pow(1 - t, 4); }
  function outBack(t, c) { return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  /* a heading split for motion: the full text stays for assistive technology, the moving copy is hidden from it */
  function split(el, masked) {
    var keep = el.cloneNode(true), words = [];
    function walk(node, into) {
      [].slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          c.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { into.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span');
            w.textContent = part;
            if (masked) {
              var m = document.createElement('span');
              m.className = 'mw'; w.className = 'mi';
              m.appendChild(w); into.appendChild(m);
            } else {
              w.className = 'w'; into.appendChild(w);
            }
            words.push(w);
          });
        } else if (c.nodeType === 1) {
          var copy = document.createElement(c.tagName.toLowerCase());
          into.appendChild(copy); walk(c, copy);
        }
      });
    }
    var show = document.createElement('span');
    show.setAttribute('aria-hidden', 'true');
    walk(keep, show);
    var vh = document.createElement('span');
    vh.className = 'vh'; vh.textContent = el.textContent.replace(/\s+/g, ' ').trim();
    el.textContent = '';
    el.appendChild(vh); el.appendChild(show);
    return {
      words: words,
      restore: function () {
        el.textContent = '';
        [].slice.call(keep.childNodes).forEach(function (n) { el.appendChild(n.cloneNode(true)); });
      }
    };
  }

  /* the opening */
  var intro = !reduce.matches && window.scrollY < 8;
  var h1 = document.querySelector('.hero h1'), H1 = null;
  if (intro && h1) {
    H1 = split(h1, true);
    H1.words.forEach(function (w, i) { w.style.setProperty('--k', i); });
    html.classList.add('intro');
  }

  /* the footage in the window: always plays muted; it only rests off screen, in hidden tabs, under paper and while the film plays */
  var wrap = document.querySelector('.hero .window-wrap');
  var win = wrap ? wrap.querySelector('.window') : null;
  var vid = wrap ? wrap.querySelector('video.broll') : null;
  var film = document.getElementById('film-video');
  var still = reduce.matches, covered = false, filmOn = false, inView = true, waiting = false;
  var nudges = ['pointerdown', 'touchend', 'keydown', 'click'];
  var fill = null, fillWant = false, fillBlocked = false, FILL = '/practicing-tomorrows-humanity/assets/series/broll-word.mp4?v=4', FILLP = '/practicing-tomorrows-humanity/assets/series/broll-word.jpg?v=2';

  /* each clip comes in two crops; a turned phone gets the other one and keeps its place */
  function pick(v) {
    var want = v.getAttribute(narrow.matches ? 'data-square' : 'data-wide');
    if (!want || v.getAttribute('src') === want) return;
    var t = v.currentTime || 0;
    v.setAttribute('src', want);
    if (t) v.addEventListener('loadedmetadata', function at() {
      v.removeEventListener('loadedmetadata', at);
      try { v.currentTime = t; } catch (err) {}
    });
  }
  function roll(v, refused) {
    if (!v.paused) return;
    var q = v.play();
    if (q && q.catch) q.catch(function (err) {
      if (err && err.name === 'AbortError') return;
      refused();
    });
  }

  /* the night road behind the episodes plays only while it is on screen */
  var night = document.querySelector('.night video'), nightIn = false;
  function nightSync() {
    if (!night) return;
    if (nightIn && !still && !filmOn && !document.hidden) { pick(night); roll(night, retry); }
    else if (!night.paused) night.pause();
  }
  if (night && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { nightIn = es[es.length - 1].isIntersecting; nightSync(); }, { rootMargin: '4% 0px' }).observe(night.parentNode);
  }

  /* the footage inside the word */
  function fillSync() {
    if (!fill) return;
    if (fillWant && on && !still && !filmOn && !document.hidden && !fillBlocked) {
      roll(fill, function () { fillBlocked = true; retry(); ask(); });
    } else if (!fill.paused) fill.pause();
  }

  /* a phone in power saving can refuse muted autoplay: start on the first touch instead */
  function again() {
    waiting = false; fillBlocked = false;
    nudges.forEach(function (e) { window.removeEventListener(e, again, true); });
    sync(); ask();
  }
  function retry() {
    if (waiting) return;
    waiting = true;
    nudges.forEach(function (e) { window.addEventListener(e, again, { capture: true, passive: true }); });
  }
  function sync() {
    nightSync();
    fillSync();
    if (!vid) return;
    if (!still && !covered && !filmOn && inView && !document.hidden) { pick(vid); roll(vid, retry); }
    else if (!vid.paused) vid.pause();
  }
  if (vid) {
    if (still) vid.removeAttribute('autoplay');
    var wr0 = win.getBoundingClientRect();
    inView = wr0.bottom > 0 && wr0.top < window.innerHeight;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { inView = es[es.length - 1].isIntersecting; sync(); }).observe(win);
    vid.addEventListener('loadedmetadata', function () { if (on) { sizeVideos(); ask(); } });
    sync();
  }
  document.addEventListener('visibilitychange', function () { sync(); ask(); });

  /* the shapes lean toward the pointer */
  var heroEl = document.querySelector('.hero');
  if (wrap && heroEl && fine.matches) {
    var pq = false, mx = 0, my = 0, lr = null, lean = true;
    var leanTo = function () {
      pq = false;
      if (still) return;
      var px = 0, py = 0;
      if (lean && lr) {
        px = Math.max(-1, Math.min(1, (mx - lr.left - lr.width / 2) / (window.innerWidth / 2)));
        py = Math.max(-1, Math.min(1, (my - lr.top - lr.height / 2) / (window.innerHeight / 2)));
      }
      wrap.style.setProperty('--mx', px.toFixed(3));
      wrap.style.setProperty('--my', py.toFixed(3));
    };
    heroEl.addEventListener('pointermove', function (e) {
      if (still || (on && G && G.away)) return;
      mx = e.clientX; my = e.clientY; lean = true;
      if (!pq) {
        // measured once a frame, here, before anything in the frame has been written
        pq = true; lr = wrap.getBoundingClientRect();
        requestAnimationFrame(leanTo);
      }
    }, { passive: true });
    heroEl.addEventListener('pointerleave', function () {
      lean = false;
      if (!pq) { pq = true; requestAnimationFrame(leanTo); }
    });
  }

  /* the pointer leaves a wide, soft ribbon in burgundy, the CHL purple, tangerine and cream: dark
     at the head over paper, light at the head over the night sections. Drawn solid and faded
     as one layer by the canvas opacity, so crossings never darken. It is thin where it meets
     the pointer, fullest just behind it, and gone in a third of a second. */
  var tailStop = null;
  (function () {
    if (!fine.matches) return;
    var cv = null, cx = null, pts = [], raf = 0, box = null, idle = 0, LIFE = 300, STEPS = 48, u = 1, outs = [];
    var DARK = '.eps, .cinema, .foot, .nav.dark';
    // tip (0) to head (1). Paper: cream, tangerine, CHL purple, burgundy. Night: dusk, CHL lilac, tangerine, cream.
    function rampOf(stops) {
      var out = [];
      for (var q = 0; q <= STEPS; q++) {
        var kq = q / STEPS, z = 1;
        while (z < stops.length - 1 && kq > stops[z][0]) z++;
        var s0 = stops[z - 1], s1 = stops[z], m = (kq - s0[0]) / (s1[0] - s0[0] || 1);
        m = m * m * (3 - 2 * m);
        out.push('rgb(' + Math.round(s0[1][0] + (s1[1][0] - s0[1][0]) * m) + ',' + Math.round(s0[1][1] + (s1[1][1] - s0[1][1]) * m) + ',' + Math.round(s0[1][2] + (s1[1][2] - s0[1][2]) * m) + ')');
      }
      return out;
    }
    var ramps = [
      rampOf([[0, [246, 232, 196]], [0.14, [246, 232, 196]], [0.36, [252, 84, 56]], [0.62, [64, 56, 148]], [0.86, [115, 3, 69]], [1, [115, 3, 69]]]),
      rampOf([[0, [40, 32, 84]], [0.14, [40, 32, 84]], [0.36, [107, 108, 194]], [0.62, [252, 84, 56]], [0.86, [246, 236, 210]], [1, [246, 236, 210]]])
    ];
    function free() { idle = 0; if (cv && !raf) { cv.width = 0; cv.height = 0; } }
    function draw(now) {
      raf = 0;
      if (box) { cx.clearRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); box = null; }
      while (pts.length && now - pts[0].t > LIFE) pts.shift();
      if (pts.length < 2) {
        if (pts.length) { raf = requestAnimationFrame(draw); return; }
        cv.style.display = 'none'; if (!idle) idle = setTimeout(free, 6000); return;
      }
      cx.lineCap = 'round'; cx.lineJoin = 'round';
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, len = 0, i, last = pts.length - 2, px = 0, py = 0, has = false;
      for (i = 0; i <= last; i++) len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      // a long sweep is drawn with wider steps, so one frame never draws more than a few hundred pieces
      var gap = Math.max(3, len / 260);
      for (i = 0; i <= last; i++) {
        var a = pts[i], b = pts[i + 1];
        var n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / gap));
        for (var j = 0; j <= (i === last ? n : n - 1); j++) {
          var f = j / n, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          var k = 1 - (now - (a.t + (b.t - a.t) * f)) / LIFE;
          if (k <= 0) { has = false; continue; }
          if (k > 1) k = 1;
          if (has) {
            var r = (0.5 + 10.5 * Math.pow(k, 1.25)) * Math.min(1, 0.12 + (1 - k) * 5) * Math.min(1.3, u);
            cx.strokeStyle = ramps[(f > 0.5 ? b : a).d ? 1 : 0][Math.round(k * STEPS)];
            cx.lineWidth = r * 2;
            cx.beginPath(); cx.moveTo(px, py); cx.lineTo(x, y); cx.stroke();
            if (Math.min(x, px) - r < x0) x0 = Math.min(x, px) - r; if (Math.min(y, py) - r < y0) y0 = Math.min(y, py) - r;
            if (Math.max(x, px) + r > x1) x1 = Math.max(x, px) + r; if (Math.max(y, py) + r > y1) y1 = Math.max(y, py) + r;
          }
          px = x; py = y; has = true;
        }
      }
      if (x1 > x0) box = [Math.floor(x0) - 2, Math.floor(y0) - 2, Math.ceil(x1) + 2, Math.ceil(y1) + 2];
      raf = requestAnimationFrame(draw);
    }
    tailStop = function () {
      pts = [];
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (cv) { if (cv.width) cx.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; if (!idle) idle = setTimeout(free, 6000); }
      box = null;
      while (outs.length) outs[0]();
    };
    window.addEventListener('pointermove', function (e) {
      if (still || filmOn || e.pointerType !== 'mouse') return;
      var l = pts[pts.length - 1];
      if (l && Math.abs(e.clientX - l.x) + Math.abs(e.clientY - l.y) < 2) return;
      if (!cv) {
        if (!styled()) return;
        cv = document.createElement('canvas');
        cx = cv.getContext && cv.getContext('2d');
        if (!cx) { cv = null; return; }
        cv.className = 'tail'; cv.setAttribute('aria-hidden', 'true');
        document.body.appendChild(cv);
      }
      if (idle) { clearTimeout(idle); idle = 0; }
      if (cv.width !== window.innerWidth || cv.height !== window.innerHeight) {
        cv.width = window.innerWidth; cv.height = window.innerHeight; box = null;
        u = parseFloat(getComputedStyle(html).fontSize) / 16 || 1;
      }
      var tg = e.target;
      pts.push({ x: e.clientX, y: e.clientY, t: performance.now(), d: !!(tg && typeof tg.closest === 'function' && tg.closest(DARK)) });
      if (pts.length > 120) pts.shift();
      cv.style.display = 'block';
      if (!raf) raf = requestAnimationFrame(draw);
    }, { passive: true });

    /* a click leaves the CHL mark where it landed: drawn round in half a second, then it goes */
    var MARK = '<path d="M259.02,146.29c-2.32-9.06-5.73-17.68-9.8-25.92.99-3.04,1.89-6.12,2.6-9.27,1.73-7.8,2.74-16.17.72-24.73-1.02-4.23-2.95-8.53-6.12-11.94-3.11-3.43-7.16-5.84-11.28-7.27-4.14-1.45-8.37-2.07-12.46-2.21-2.07-.16-4.08,0-6.12,0-2,.17-4.01.26-5.98.54-1.94.22-3.87.55-5.78.92-3.29-3.91-7.56-6.82-12.16-9.14-2.97-1.4-6.05-2.64-9.23-3.66-3.2-.98-6.53-1.76-9.85-2.18l-1.74-.25-1.71-.14c-1.17-.07-2.32-.19-3.49-.25-2.32.02-4.65-.07-6.97.16-4.65.25-9.25,1.08-13.78,2.14-9.04,2.23-17.74,5.72-25.99,10.02-8.3,4.26-16.15,9.18-23.77,14.59-7.66,5.54-14.79,11.89-20.93,19.3-6.07,7.38-11.31,15.96-13.41,25.9-1.03,4.95-1.21,10.23-.07,15.29,1.09,5.07,3.39,9.81,6.35,13.85,2.97,4.05,6.58,7.45,10.36,10.4,3.84,2.87,7.89,5.31,12.02,7.45,3.11,1.54,6.19,3,9.28,4.49.13,1.5.29,3.03.52,4.53.78,5.36,2.4,10.63,4.81,15.55,2.41,4.94,5.78,9.43,9.8,13.18,4.02,3.8,8.76,6.7,13.69,8.88,4.94,2.14,10.16,3.66,15.57,4.33,7.36.89,14.88.09,21.83-2.12,5.57-1.89,10.69-4.99,14.53-9.48.46-.48-.08-1.31-.69-1.15-5.7,1.18-10.71,2.83-15.79,4.12-6.22,1.75-12.68,2.39-19.01,1.59-3.38-.42-6.69-1.27-9.96-2.49-3.26-1.2-6.44-2.67-9.31-4.58-5.8-3.74-10.58-8.95-13.66-15.22-2.08-4.15-3.41-8.7-4.1-13.41,2.26,1.01,4.55,2,6.83,2.9,11.29,4.64,22.91,8.44,34.66,11.7,11.78,3.2,23.75,5.71,35.91,7.27,12.15,1.52,24.48,2.16,36.9,1.1,1.56-.09,3.11-.39,4.65-.57,1.56-.21,3.12-.39,4.67-.76,1.56-.34,3.1-.6,4.67-1.03,1.58-.46,3.17-.9,4.73-1.55,6.24-2.32,12.06-6.9,15.62-12.86,3.5-5.98,4.85-12.78,4.88-19.22C261.57,158.62,260.51,152.36,259.02,146.29ZM86.32,157.79c-4.69-3.15-8.86-6.9-11.97-11.25-3.08-4.36-4.94-9.36-5.13-14.58-.25-5.24,1.04-10.6,3.29-15.66,2.21-5.08,5.43-9.83,9-14.29,3.64-4.44,7.77-8.53,12.15-12.33,4.41-3.81,9.15-7.15,14.09-10.48,0,0,.93-.6,2.54-1.66,1.63-1.08,3.98-2.49,6.83-4.19,5.72-3.36,13.55-7.41,21.74-10.4,8.18-3.01,16.72-4.64,23.11-4.92,1.61-.04,3.08-.05,4.37-.07,1.29.03,2.42.16,3.36.19.92.06,1.64.11,2.14.2.5.09.76.12.76.12,2.99.35,5.86,1.01,8.72,1.84,2.85.9,5.66,1.98,8.41,3.22,3.11,1.36,6.19,2.76,9.37,4.03-.05.02-.11.04-.16.04-1.93.37-3.77,1.04-5.66,1.54-1.86.56-3.77,1.01-5.55,1.75q-2.73,1.01-5.44,2.02c-1.82.63-3.52,1.52-5.27,2.28-3.54,1.48-6.84,3.32-10.17,5.08-18.13,10.27-34.02,23.98-47.32,39.84-3.29,4.01-6.48,8.12-9.33,12.52-1.45,2.12-2.88,4.58-4.06,7.01-1.19,2.44-2.16,4.97-3.05,7.5-1.66,5.11-2.79,10.36-3.29,15.69-.07.74-.09,1.47-.14,2.19-2.02-.95-4.03-1.91-5.96-2.92C91.15,160.79,88.69,159.34,86.32,157.79ZM168.16,188.69c-17.44-3.66-34.28-9.11-50.19-15.55-2.78-1.02-5.45-2.32-8.19-3.47l-2.42-1.04c.14-6.46,1.29-12.93,3.38-19.03,1.18-3.42,2.65-6.71,4.45-9.72.91-1.5,2.02-3.07,3.03-4.6l3.29-4.52c4.53-5.93,9.53-11.5,14.81-16.74,2.6-2.65,5.37-5.09,8.1-7.57,2.85-2.34,5.59-4.78,8.54-6.92,5.75-4.49,11.86-8.33,18.01-11.83,8.53-4.85,17.61-8.69,27-11.18l1.75-.52,1.79-.39,3.57-.74c2.35-.57,4.76-.87,7.15-1.2,4.77-.53,9.57-.71,14.1-.11,4.51.57,8.81,1.93,11.99,4.49.85.57,1.49,1.37,2.25,2.06.58.81,1.31,1.54,1.77,2.47,1.11,1.72,1.85,3.74,2.39,5.86,1.04,4.25,1.13,8.93.6,13.64-.3,2.78-.82,5.55-1.44,8.33-3.83-6.67-7.99-13.13-12.7-19.23-3.55-4.39-7.71-8.4-12.93-11.16-.58-.34-1.26.35-.97.94,2.42,5.29,5.38,9.81,8.47,14.29,4.71,6.49,9.06,13.3,12.95,20.33.83,1.52,1.63,3.08,2.42,4.65-.44,1.31-.99,2.9-1.68,4.69-1.92,5.18-4.97,11.96-8.42,18.56-3.46,6.61-7.3,13.03-10.33,17.74-3.02,4.7-5.2,7.73-5.2,7.73-3.04,4.28-6.24,8.4-9.55,12.4-1.93,2.41-3.88,4.74-5.63,7.38q-1.38,2.05-2.53,4.26c-1.04-.07-2.1-.14-3.15-.23C185.73,191.88,176.86,190.55,168.16,188.69ZM251.82,176.47c-1.49,3.68-3.66,6.97-6.74,9.37-3.04,2.45-6.76,4.14-10.79,5.19-2.05.49-4.21.92-6.35,1.29-2.2.25-4.35.64-6.57.76-6.01.5-12.11.55-18.22.27.39-.32.8-.62,1.19-.94,2.39-1.97,4.72-4.18,6.86-6.58,3.54-4.07,6.88-8.35,10.07-12.76q6.56-9.07,12.35-18.98c3.83-6.56,7.46-13.41,10.59-20.56.5-1.16.98-2.35,1.47-3.52,1.27,3.03,2.48,6.09,3.54,9.2,2.76,8.19,4.76,16.79,4.67,25.21C253.82,168.61,253.23,172.75,251.82,176.47Z"/><path d="M183.64,157.24c1.61-4.12,3.41-7.73,4.92-11.31.74-1.75,1.48-3.66,2-5.32.28-1.04.58-2.09.81-3.15.21-1.06.37-2.12.5-3.18l.12-1.61c.02-.52,0-1,0-1.47-.05-1.93-.46-3.81-1.2-5.52-1.51-3.42-4.3-6.12-7.73-7.4-3.4-1.29-7.49-1.27-11.15.02-2.65.83-5.08,2.35-6.93,4.39-1.81,2.07-3.12,4.63-3.56,7.59-.23,1.47-.32,2.99-.23,4.56.07.76.07,1.61.23,2.23.09.67.28,1.38.51,2.11.9,2.91,2.48,5.9,4.18,8.72l1.86,2.85,1.15,1.75,1.69,2.53c2.32,3.36,4.44,6.93,6.6,10.61.34.51-.19,1.33-.83,1.06-4.28-1.73-7.66-4.6-10.68-7.73-.77-.78-1.46-1.63-2.16-2.44l-1.42-1.75c-.76-.97-1.45-2.02-2.16-3.04-2.72-4.2-5.46-8.5-6.54-14.4-.36-2.66-.55-5.4-.14-8.21.39-2.78,1.22-5.59,2.63-8.16,2.83-5.16,7.8-8.91,13.15-10.74,3.89-1.23,8.13-1.71,12.45-.9,2.16.34,4.26,1.15,6.25,2.12,1.98,1.05,3.78,2.39,5.37,3.97,3.12,3.22,5.19,7.37,5.84,11.66.39,2.12.34,4.29.16,6.33-.23,1.91-.57,3.82-1.04,5.66-.34,1.29-.71,2.56-1.19,3.8-.03.09-.18.46-.28.71l-.34.8c-.21.55-.47,1.06-.74,1.57-.5,1.05-1.08,2.04-1.72,2.97-2.53,3.81-5.91,6.81-9.89,8.76C183.87,157.84,183.52,157.52,183.64,157.24Z"/>', live = 0, seq = 0;
    window.addEventListener('pointerdown', function (e) {
      if (still || filmOn || e.pointerType !== 'mouse' || e.button !== 0 || live > 4 || !styled()) return;
      var tg = e.target, can = !!tg && typeof tg.closest === 'function';
      if (can && tg.closest('.film')) return;
      var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      if (typeof s.animate !== 'function') return;
      var id = 'chl-mark-' + (++seq), w = 78 * Math.min(1.3, parseFloat(getComputedStyle(html).fontSize) / 16 || 1), h = w * 176 / 206.4;
      s.setAttribute('viewBox', '58 48 206.4 176');
      s.setAttribute('class', can && tg.closest(DARK) ? 'chl-click on-dark' : 'chl-click');
      s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
      s.style.width = w + 'px'; s.style.height = h + 'px';
      s.style.left = (e.clientX - w / 2) + 'px'; s.style.top = (e.clientY - h / 2) + 'px';
      s.innerHTML = '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="58" y="48" width="206.4" height="176"><circle cx="161.2" cy="136" r="70" fill="none" stroke="#fff" stroke-width="140" stroke-dasharray="440" stroke-dashoffset="440" transform="rotate(-90 161.2 136)"/></mask><g mask="url(#' + id + ')" fill="currentColor">' + MARK + '</g>';
      var ring = s.querySelector('circle');
      if (!ring || typeof ring.animate !== 'function') return;
      document.body.appendChild(s); live++;
      var gone = false, out = function () { if (gone) return; gone = true; live--; s.remove(); var q = outs.indexOf(out); if (q > -1) outs.splice(q, 1); };
      outs.push(out);
      ring.animate([{ strokeDashoffset: 440 }, { strokeDashoffset: 0 }], { duration: 560, easing: 'cubic-bezier(.3,.6,.2,1)', fill: 'forwards' });
      var a = s.animate([{ opacity: 0.8, transform: 'scale(.94)' }, { opacity: 0.8, transform: 'scale(1)', offset: 0.55 }, { opacity: 0, transform: 'scale(1.06)' }], { duration: 1300, easing: 'ease-out' });
      a.onfinish = out; a.oncancel = out; setTimeout(out, 1900);
    }, { passive: true });
  })();

  /* the film: the Earth rises into place; the footage rests while the film plays */
  var fig = null, player = null, rise = null, play = null, cover = '', plain = false;
  function makeRise() {
    if (rise || !film || !fig || plain || still || !cover || fig.classList.contains('is-playing')) return;
    rise = document.createElement('img');
    rise.className = 'rise'; rise.alt = ''; rise.setAttribute('aria-hidden', 'true');
    rise.src = cover;
    delete memo['--rise'];
    player.appendChild(rise);
    film.removeAttribute('poster');
  }
  function dropRise() {
    if (!rise) return;
    film.setAttribute('poster', cover);
    rise.remove(); rise = null;
  }
  function filmRest() {
    filmOn = false;
    fig.classList.remove('is-playing');
    film.removeAttribute('controls');
    if (player.contains(document.activeElement)) play.focus();
    makeRise();
    sync(); ask();
  }
  function filmSetup() {
    if (!film || fig) return;
    player = film.parentNode;
    fig = player.parentNode;
    play = fig.querySelector('.play');
    cover = film.getAttribute('poster') || '';
    plain = fig.classList.contains('plain');
    // a phone gets the lighter copy, chosen before anything has loaded
    var small = film.getAttribute('data-small'), net = navigator.connection;
    if (small && film.paused && !film.currentTime && ((net && net.saveData) || window.matchMedia('(max-width: 700px), (max-height: 480px)').matches)) film.setAttribute('src', small);
    var live = !film.paused && !film.ended;
    if (live) { fig.classList.add('is-playing'); filmOn = true; }
    else { film.removeAttribute('controls'); makeRise(); }
    var lost = function () {
      if (!film.hasAttribute('controls')) return;
      filmRest();
      try { film.load(); } catch (err) {}
    };
    play.addEventListener('click', function (e) {
      e.stopPropagation();
      film.setAttribute('controls', '');
      film.focus();
      if (film.networkState === 3) { try { film.load(); } catch (err) {} }
      var q = film.play();
      if (q && q.catch) q.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        lost();
      });
    });
    player.addEventListener('click', function () { if (!film.hasAttribute('controls')) play.click(); });
    film.addEventListener('play', function () { film.setAttribute('controls', ''); fig.classList.add('is-playing'); filmOn = true; if (tailStop) tailStop(); sync(); });
    film.addEventListener('pause', function () { filmOn = false; sync(); ask(); });
    film.addEventListener('ended', function () {
      filmRest();
      if (still || plain) { try { film.load(); } catch (err) {} }
    });
    film.addEventListener('error', lost);
    var warm = function (level) {
      if (film.preload === 'auto' || filmOn || (level !== 'auto' && film.readyState > 1)) return;
      film.preload = level;
    };
    if ('IntersectionObserver' in window) {
      var near = new IntersectionObserver(function (es) {
        if (!es[es.length - 1].isIntersecting) return;
        near.disconnect(); warm('metadata');
      }, { rootMargin: '90% 0px' });
      near.observe(player);
    }
    play.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') warm('auto'); });
    play.addEventListener('focus', function () { warm('auto'); });
  }

  /* the dive */
  var dive = document.querySelector('.dive');
  var stage = dive ? dive.querySelector('.stage') : null;
  var hero = stage ? stage.querySelector('.hero') : null;
  var lede = hero ? hero.querySelector('.wrap > div') : null;
  var nav = document.querySelector('.nav');
  var h2 = document.getElementById('note-title');
  var note = h2 ? h2.parentNode : null;
  var go = note ? note.querySelector('.go') : null;
  var tiles = stage ? [].slice.call(stage.querySelectorAll('.tiles img')) : [];
  var on = false, G = null, lastW = 0, lastS = 0, lastL = 0, H2 = null, key = null, knock = null, tint = null, big = null, ink = null;
  var blocks = [], kIdx = -1, sStop = -1, misfit = '', tilesReady = false;
  var introT = 1;

  function put(el, name, v) {
    if (memo[name] === v) return;
    memo[name] = v;
    el.style.setProperty(name, v);
  }

  /* a phone's toolbar comes and goes: everything is measured against the small screen, which never moves */
  var svh = !!(window.CSS && CSS.supports && CSS.supports('height', '100svh')), pS = null, pL = null, memW = 0, memH = 0, memL = 0;
  function heights() {
    var w = window.innerWidth, h = window.innerHeight;
    if (svh) {
      if (!pS) {
        pS = document.createElement('div'); pL = document.createElement('div');
        pS.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
        pL.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100lvh;visibility:hidden;pointer-events:none';
        document.body.appendChild(pS); document.body.appendChild(pL);
      }
      var s = pS.offsetHeight, l = pL.offsetHeight;
      if (s > 0) return { s: s, l: Math.max(s, l) };
    }
    if (fine.matches) return { s: h, l: h };
    if (w !== memW || (Math.abs(h - memH) >= 160 && Math.abs(h - memL) >= 160)) { memW = w; memH = h; memL = h; }
    else { if (h < memH) memH = h; if (h > memL) memL = h; }
    return { s: memH, l: memL };
  }

  function sizeVideos() {
    [vid, fill].forEach(function (v, i) {
      if (!v) return;
      var sq = i === 0 && (v.getAttribute('src') ? v.getAttribute('src') === v.getAttribute('data-square') : narrow.matches);
      var ar = v.videoWidth ? v.videoWidth / v.videoHeight : (sq ? 1 : 16 / 9);
      var w = Math.max(G.vw, G.bh * ar), h = w / ar;
      v.style.width = w.toFixed(1) + 'px'; v.style.height = h.toFixed(1) + 'px';
      v._w = w; v._h = h;
    });
    G.p = -1;
  }
  function place(v, cx, cy, aw, ah, zoom) {
    var s = Math.max(aw / v._w, ah / v._h) * zoom;
    v.style.transform = 'translate(' + (cx - v._w * s / 2).toFixed(2) + 'px,' + (cy - v._h * s / 2).toFixed(2) + 'px) scale(' + s.toFixed(5) + ')';
  }

  function measure() {
    lede.classList.add('snap');
    blocks.forEach(function (el) { el.classList.remove('out'); });
    var hh = heights(), vh = hh.s, bleed = Math.min(160, hh.l - hh.s);
    var navH = nav ? nav.getBoundingClientRect().height : 0;
    var visH = vh - navH;
    var bodyH = Math.max(hero.offsetHeight, visH);
    var stick = Math.min(navH, vh - bodyH);
    var visTop = navH - stick;
    var stageH = bodyH + bleed;
    var W = stage.clientWidth;
    var run = Math.round(vh * (W <= 700 ? 1.19 : 1.28));
    stage.style.height = stageH + 'px';
    stage.style.top = stick + 'px';
    stage.style.setProperty('--vis-top', visTop + 'px');
    stage.style.setProperty('--vis-h', visH + 'px');
    dive.style.height = (stageH + run) + 'px';
    var sr = stage.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), hb = h2.getBoundingClientRect(), kb = key.getBoundingClientRect();
    var nb = note.getBoundingClientRect(), lb = lede.getBoundingClientRect(), gb = go ? go.getBoundingClientRect() : null;
    var g = {
      stick: stick, run: run,
      w0: wr.width, h0: wr.height, wx: wr.left - sr.left, wy: wr.top - sr.top,
      vx: 0, vy: visTop, vw: W, vh: visH, bh: visH + bleed,
      fits: note.offsetHeight < visH - 24
    };
    g.ax0 = g.wx - g.vx; g.ay0 = g.wy - g.vy;
    g.r0 = Math.min(g.w0, g.h0) / 2;
    // the window is one fixed sheet the size of the screen (taller when the window starts above it); only its opening moves
    g.ex = Math.max(0, Math.ceil(g.vy - g.wy));
    g.sh = g.bh + g.ex;
    win.style.left = (g.vx - g.wx).toFixed(1) + 'px'; win.style.top = (g.vy - g.ex - g.wy).toFixed(1) + 'px';
    win.style.width = g.vw + 'px'; win.style.height = g.sh + 'px';
    // each line of the title leaves whole, just before the window reaches it
    g.side = lb.top < wr.bottom - 4;
    g.lm = g.side ? Math.max(0, Math.min(130, (wr.left - lb.right - 2) * 0.5)) : 60;
    g.bl = blocks.map(function (el) {
      var b = (el.parentNode.className === 'mw' ? el.parentNode : el).getBoundingClientRect();
      return { el: el, x: b.left - sr.left, y: b.top - sr.top, w: b.width, h: b.height };
    });
    // the giant word, set in the statement's own face so it can land exactly on it
    var cs = getComputedStyle(key), f = parseFloat(cs.fontSize);
    big.style.fontFamily = cs.fontFamily;
    big.style.fontWeight = cs.fontWeight;
    big.style.lineHeight = (parseFloat(cs.lineHeight) / f || 1.1).toFixed(3);
    big.style.fontVariationSettings = "'opsz' " + Math.max(9, Math.min(144, f)).toFixed(1);
    big.style.letterSpacing = ((parseFloat(cs.letterSpacing) || 0) / f).toFixed(4) + 'em';
    big.style.fontSize = '100px';
    var w100 = big.offsetWidth, h100 = big.offsetHeight;
    g.turn = g.vh > g.vw * 1.15;
    var F = g.turn ? 100 * Math.min(g.vh * 0.8 / w100, g.vw * 0.76 / h100) : 100 * Math.min(g.vw * 0.86 / w100, g.vh * 0.62 / h100);
    big.style.fontSize = F.toFixed(1) + 'px';
    g.sEnd = key.offsetWidth / big.offsetWidth;
    g.c0x = g.vw / 2; g.c0y = g.ex + g.vh / 2;
    g.tx = kb.left + kb.width / 2 - sr.left - g.vx;
    g.ty = kb.top + kb.height / 2 - sr.top - g.vy + g.ex;
    // the sentence is grouped by the lines it actually sets in
    var tops = [], lineOf = H2.words.map(function (w) {
      var t = w.offsetTop, i = 0;
      for (; i < tops.length; i++) if (Math.abs(tops[i] - t) < 4) break;
      if (i === tops.length) tops.push(t);
      return i;
    });
    var kl = lineOf[kIdx], first = {};
    H2.words.forEach(function (w, i) {
      if (i === kIdx) return;
      var gr = i > sStop ? 'c' : lineOf[i] <= kl ? 'a' : 'b';
      if (first[gr] === undefined) first[gr] = lineOf[i];
      w.setAttribute('data-g', gr);
      w.style.setProperty('--ln', lineOf[i] - first[gr]);
    });
    // four pictures, each with a place of its own; one leans in from the edge of the screen
    var hx = hb.left - sr.left, hy = hb.top - sr.top, hw = hb.width, hh2 = hb.height;
    var nx = nb.left - sr.left, ny = nb.top - sr.top;
    var gx = 0, gy = 0, gw = 0, gh = 0;
    if (gb) {
      gw = go.offsetWidth; gh = go.offsetHeight;
      if (go.offsetParent === note) { gx = nx + note.clientLeft + go.offsetLeft; gy = ny + note.clientTop + go.offsetTop; }
      else { gx = gb.left - sr.left; gy = gb.top - sr.top; }
    }
    var top = g.vy, bot = g.vy + g.vh, spec, s0, s1, s2, s3;
    var u = parseFloat(getComputedStyle(html).fontSize) / 16 || 1;
    if (W <= 900) {
      var m9 = narrow.matches ? 1 : 1.4, floor = gb ? gy + gh : hy + hh2;
      s0 = Math.round(Math.min(84 * m9, ny - top - 40));
      s1 = Math.round(Math.min(72 * m9, ny - top - 52));
      s2 = Math.round(Math.min(84 * m9, bot - floor - 56));
      s3 = Math.round(Math.min(70 * m9, bot - floor - 76));
      spec = [
        { s: s0, x: hx + s0 / 2, y: ny - 22 - s0 / 2, min: 60 },
        { s: s1, x: g.vx + g.vw * 0.75, y: ny - 34 - s1 / 2, min: 52 },
        { s: s2, x: g.vx + g.vw * 0.72, y: floor + 26 + s2 / 2, min: 60 },
        { s: s3, x: hx + 8 + s3 / 2, y: floor + 46 + s3 / 2, min: 52 }
      ];
    } else {
      s0 = Math.round(Math.min(Math.max(140 * u, W * 0.122), 190 * u, (gb ? gy : hy + hh2) - 36 - (hy + 4)));
      s1 = Math.round(Math.min(172 * u, ny - top - 30 * u - 24));
      s2 = Math.round(Math.min(156 * u, bot - (hy + hh2) - 36 * u - 24));
      s3 = Math.round(168 * u);
      spec = [
        { s: s0, x: nx + s0 / 2, y: hy + 4 + s0 / 2, min: 120 },
        { s: s1, x: nx + nb.width - s1 / 2 - 6 * u, y: ny - 30 * u - s1 / 2, min: 96 },
        { s: s2, x: hx + hw * 0.1 + s2 / 2, y: hy + hh2 + 36 * u + s2 / 2, min: 96 },
        { s: s3, x: Math.max(g.vx + g.vw - s3 * 0.2, hx + hw + 28 * u + s3 / 2), y: hy + hh2 * 0.6, min: 120, edge: true }
      ];
    }
    g.t = [];
    tiles.forEach(function (img, i) {
      var t = spec[i];
      img.style.opacity = '0';
      img.style.removeProperty('--ts');
      if (!t || t.s < t.min) return;
      var m = t.s / 2 + 16;
      if (t.x < g.vx + m || t.y < top + m || t.y > bot - m) return;
      if (t.edge ? g.vx + g.vw - (t.x - t.s / 2) < t.s * 0.45 : t.x > g.vx + g.vw - m) return;
      var over = function (x, y, w, h, pad) { return t.x + t.s / 2 > x - pad && t.x - t.s / 2 < x + w + pad && t.y + t.s / 2 > y - pad && t.y - t.s / 2 < y + h + pad; };
      if (over(hx, hy, hw, hh2, 12) || (gb && over(gx, gy, gw, gh, 10))) return;
      if (g.t.some(function (o) { return Math.abs(o.x - t.x) < (o.s + t.s) / 2 + 10 && Math.abs(o.y - t.y) < (o.s + t.s) / 2 + 10; })) return;
      var cx = hx + hw / 2, cy = hy + hh2 / 2, dl = Math.max(1, Math.hypot(t.x - cx, t.y - cy));
      img.style.setProperty('--ts', t.s + 'px');
      g.t.push({ el: img, x: t.x, y: t.y, s: t.s, ux: (t.x - cx) / dl, uy: (t.y - cy) / dl });
    });
    G = g; memo = {};
    lastW = window.innerWidth; lastS = hh.s; lastL = hh.l;
    sizeVideos();
  }
  function settle() {
    void lede.offsetWidth;
    lede.classList.remove('snap');
  }

  function progress(top) {
    return clamp((G.stick - (top === undefined ? dive.getBoundingClientRect().top : top)) / (G.run * 0.95));
  }

  function paint(p) {
    var g = G, e = smooth(p / 0.24);
    if (p > 0.01) introT = 1;
    if (g.p === p && g.it === introT) return;
    g.p = p; g.it = introT;
    // the window opens until the footage fills the screen
    var ax = lerp(g.ax0, 0, e), ay = g.ex + lerp(g.ay0, 0, e), aw = lerp(g.w0, g.vw, e), ah = lerp(g.h0, g.bh, e);
    var R = g.r0 * (1 - e);
    var it = introT * 1.7, ins = (1 - out4(clamp((it - 0.1) / 1.1))) * 0.5, ix = aw * ins, iy = ah * ins;
    win.style.clipPath = 'inset(' + (ay + iy).toFixed(1) + 'px ' + (g.vw - ax - aw + ix).toFixed(1) + 'px ' + (g.sh - ay - ah + iy).toFixed(1) + 'px ' + (ax + ix).toFixed(1) + 'px round ' + R.toFixed(1) + 'px)';
    var cx = ax + aw / 2, cy = ay + ah / 2;
    place(vid, cx, cy, aw, ah, 1 + 0.08 * clamp((p - 0.1) / 0.3));
    put(wrap, '--is', out4(clamp((it - 0.15) / 1.2)).toFixed(3));
    put(wrap, '--ia', outBack(clamp((it - 0.45) / 0.8), 1.4).toFixed(3));
    put(wrap, '--ip', outBack(clamp((it - 0.6) / 0.8), 1.4).toFixed(3));
    put(wrap, '--ic', outBack(clamp((it - 0.75) / 0.8), 1.4).toFixed(3));
    put(wrap, '--push', e.toFixed(3));
    if ((e >= 1) !== g.away) { g.away = e >= 1; wrap.classList.toggle('away', g.away); stage.classList.toggle('past', g.away); }
    var ol = g.vx + ax - g.lm, orr = g.vx + ax + aw + g.lm, ot = g.vy - g.ex + ay - g.lm, ob = g.vy - g.ex + ay + ah + g.lm;
    var any = false;
    g.bl.forEach(function (b) {
      b.n = e > 0.006 && b.x < orr && b.x + b.w > ol && b.y < ob && b.y + b.h > ot;
      if (b.n) any = true;
    });
    g.bl.forEach(function (b) {
      if (any !== b.o) { b.o = any; b.el.classList.toggle('out', any); }
    });
    // the montage settles on hands at a market table, paper floods in until they live inside one word, the word lands in the sentence
    var fo = smooth((p - 0.19) / 0.05), fl = smooth((p - 0.29) / 0.1), hold = clamp((p - 0.39) / 0.06);
    var land = smooth((p - 0.45) / 0.2), dark = Math.max(0.24 * fl, smooth((p - 0.47) / 0.15));
    var gone = p >= 0.67;
    var op = fl.toFixed(3);
    if (op !== g.op) { g.op = op; knock.style.opacity = op; tint.style.opacity = op; }
    if (p > 0.03 && p < 0.67 && fill.preload !== 'auto') fill.preload = 'auto';
    var fop = fo.toFixed(3);
    if (fop !== g.fop) { g.fop = fop; fill.style.opacity = fop; }
    if (fo > 0 && !gone) place(fill, cx, cy, aw, ah, 1);
    var dop = dark.toFixed(3);
    if (dop !== g.dop) { g.dop = dop; ink.style.opacity = dop; }
    fillWant = fo > 0 && dark < 1;
    fillSync();
    var s1 = 1.07 - 0.07 * fl - 0.03 * hold;
    var sc = s1 * Math.pow(g.sEnd / s1, land);
    var bx = lerp(g.c0x, g.tx, land), by = lerp(g.c0y, g.ty, land), th = g.turn ? -90 * (1 - land) : 0;
    if (gone !== g.gone) { g.gone = gone; big.style.visibility = gone ? 'hidden' : ''; win.classList.toggle('landed', gone); }
    if (!gone) big.style.transform = 'translate(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px) rotate(' + th.toFixed(2) + 'deg) scale(' + sc.toFixed(5) + ') translate(-50%,-50%)';
    put(h2, '--key', clamp((p - 0.65) / 0.012).toFixed(3));
    // the sentence arrives in whole lines, around the word
    var ga = p >= 0.652, gb = p >= 0.69, gc = p >= 0.735;
    if (ga !== g.ga) { g.ga = ga; h2.classList.toggle('ga', ga); }
    if (gb !== g.gb) { g.gb = gb; h2.classList.toggle('gb', gb); }
    if (gc !== g.gc) { g.gc = gc; h2.classList.toggle('gc', gc); }
    put(note, '--end', smooth((p - 0.8) / 0.07).toFixed(3));
    var ended = p >= 0.86;
    if (ended !== g.ended) {
      g.ended = ended; stage.classList.toggle('ended', ended);
      if (!ended && go && document.activeElement === go) {
        var mainEl = document.getElementById('main');
        if (mainEl) { mainEl.setAttribute('tabindex', '-1'); mainEl.focus({ preventScroll: true }); } else go.blur();
      }
    }
    // pictures gather round the sentence and stay; soft shapes come in at the edges
    put(stage, '--deco', smooth((p - 0.6) / 0.1).toFixed(3));
    var far = p < 0.58;
    if (far !== g.far) { g.far = far; stage.classList.toggle('far', far); }
    g.t.forEach(function (t, i) {
      var st = 0.62 + i * 0.03;
      var k = clamp((p - st) / 0.07), a = clamp((p - st) / 0.014);
      var s = 0.7 + 0.3 * outBack(k, 1.1), dr = 16 * (1 - k);
      var tf = a <= 0 ? 'scale(0)' : 'translate(' + (t.x - t.s / 2 + t.ux * dr).toFixed(1) + 'px,' + (t.y - t.s / 2 + t.uy * dr).toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
      var ao = a.toFixed(2);
      if (tf !== t.tf || ao !== t.ao) { t.tf = tf; t.ao = ao; t.el.style.transform = tf; t.el.style.opacity = ao; }
    });
    var hide = fo >= 1;
    if (hide !== covered) { covered = hide; sync(); }
  }

  function clear() {
    ['left', 'top', 'width', 'height', 'clipPath'].forEach(function (k) { win.style[k] = ''; });
    [vid, fill].forEach(function (v) { if (v) { v.style.width = ''; v.style.height = ''; v.style.transform = ''; } });
    fillWant = false;
    if (fill) { fill.pause(); fill.style.opacity = ''; }
    ['--is', '--ia', '--ip', '--ic', '--push'].forEach(function (k) { wrap.style.removeProperty(k); });
    wrap.classList.remove('away');
    win.classList.remove('landed');
    blocks.forEach(function (el) { el.classList.remove('lb', 'out'); });
    blocks = [];
    if (lede) lede.classList.remove('snap');
    if (note) note.style.removeProperty('--end');
    if (stage) {
      stage.style.height = ''; stage.style.top = '';
      ['--vis-top', '--vis-h', '--deco'].forEach(function (k) { stage.style.removeProperty(k); });
      stage.classList.remove('ended', 'past', 'far');
    }
    if (dive) dive.style.height = '';
    tiles.forEach(function (t) { t.style.opacity = ''; t.style.transform = ''; t.style.removeProperty('--ts'); });
    memo = {};
  }

  function disable() {
    html.classList.remove('dive-on');
    on = false; covered = false;
    if (H2) { H2.restore(); H2 = null; h2.style.removeProperty('--key'); h2.classList.remove('ga', 'gb', 'gc'); }
    if (knock) { knock.remove(); tint.remove(); ink.remove(); knock = tint = big = ink = null; }
    key = null;
    if (win && vid) clear();
    sync();
  }

  function enable() {
    if (on) return;
    try {
      html.classList.add('dive-on');
      H2 = split(h2, false);
      var ws = H2.words, k = -1;
      ws.forEach(function (w, i) { if (k < 0 && w.textContent.replace(/[^a-z]/gi, '').toLowerCase() === 'already') k = i; });
      if (k < 0) throw new Error('no key word');
      key = ws[k];
      key.classList.add('key');
      kIdx = k; sStop = ws.length - 1;
      for (var j = k + 1; j < ws.length; j++) if (/[.!?]$/.test(ws[j].textContent)) { sStop = j; break; }
      blocks = (H1 ? H1.words : [h1]).concat([].slice.call(lede.children).filter(function (c) { return c !== h1; }));
      blocks.forEach(function (el) { el.classList.add('lb'); });
      if (!fill) {
        fill = document.createElement('video');
        fill.className = 'fill'; fill.muted = true; fill.loop = true; fill.playsInline = true; fill.preload = 'metadata';
        fill.setAttribute('muted', ''); fill.setAttribute('playsinline', ''); fill.setAttribute('aria-hidden', 'true');
        fill.setAttribute('poster', FILLP); fill.setAttribute('src', FILL);
        fill.addEventListener('loadeddata', function () { ask(); });
        fill.addEventListener('loadedmetadata', function () { if (on) { sizeVideos(); ask(); } });
        vid.parentNode.insertBefore(fill, vid.nextSibling);
      }
      ink = document.createElement('div');
      ink.className = 'ink'; ink.setAttribute('aria-hidden', 'true');
      knock = document.createElement('div');
      knock.className = 'knock'; knock.setAttribute('aria-hidden', 'true');
      big = document.createElement('span');
      big.className = 'big'; big.textContent = key.textContent;
      knock.appendChild(big);
      tint = document.createElement('div');
      tint.className = 'tint'; tint.setAttribute('aria-hidden', 'true');
      win.appendChild(ink); win.appendChild(knock); win.appendChild(tint);
      measure();
      if (!G.fits) { misfit = window.innerWidth + 'x' + lastS + 'x' + lastL; throw new Error('does not fit'); }
      misfit = '';
      if (!tilesReady) { tilesReady = true; tiles.forEach(function (img) { if (img.decode) img.decode().catch(function () {}); }); }
      on = true;
      paint(progress());
      settle();
    } catch (err) { disable(); }
  }

  function wanted() {
    return !!(stage && hero && lede && wrap && win && vid && h2 && note) && !reduce.matches && !forced.matches && heights().s >= 520 &&
      window.CSS && CSS.supports && CSS.supports('clip-path', 'inset(1px round 1px)') && CSS.supports('mix-blend-mode', 'screen');
  }

  /* the line to Doha */
  var run = document.querySelector('.eps .run');
  var seq = run ? [].slice.call(run.querySelectorAll('.seq li')) : [];
  var doha = run ? run.querySelector('.doha') : null;
  var lineOn = !!run && !reduce.matches;
  if (lineOn) html.classList.add('line-on');
  var rows = null, rowsW = 0, dohaOn = false;
  function rowsOf() {
    if (rows) return rows;
    // read every position first, then write: the discs keep whatever state they already show
    var tops = seq.map(function (li) { return li.offsetTop; });
    rows = [];
    seq.forEach(function (li, i) {
      var r = rows[rows.length - 1];
      if (!r || Math.abs(r.top - tops[i]) > 4) { r = { top: tops[i], els: [], on: li.classList.contains('on') }; rows.push(r); }
      li.style.setProperty('--i', r.els.length);
      if (li.classList.contains('on') !== r.on) li.classList.toggle('on', r.on);
      r.els.push(li);
    });
    rowsW = window.innerWidth;
    dohaOn = !!doha && doha.classList.contains('on');
    if (seq[0]) seq[0].parentNode.classList.toggle('on', rows[0].on);
    return rows;
  }
  function line(tops) {
    var vh = window.innerHeight, all = true;
    rows.forEach(function (r, j) {
      var o = r.on ? tops[j] < vh + 8 : tops[j] < vh * 0.92;
      if (o !== r.on) {
        r.on = o; r.els.forEach(function (li) { li.classList.toggle('on', o); });
        if (j === 0) r.els[0].parentNode.classList.toggle('on', o);
      }
      all = all && o;
    });
    if (doha && all !== dohaOn) { dohaOn = all; doha.classList.toggle('on', all); }
  }
  function earth(r) {
    var vh = window.innerHeight;
    put(rise, '--rise', clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)).toFixed(3));
  }

  var queued = false, cinema = document.querySelector('.cinema'), navDark = false, level = false;
  function frame() {
    queued = false;
    var dt = on ? dive.getBoundingClientRect().top : 0;
    var ct = cinema ? cinema.getBoundingClientRect().top : 0, nh = nav ? nav.offsetHeight : 0;
    var dk = !!(nav && cinema) && ct <= nh;
    var lr = lineOn ? rowsOf().map(function (r) { return r.els[0].getBoundingClientRect().top; }) : null;
    var pr = rise ? player.getBoundingClientRect() : null;
    if (on) paint(progress(dt));
    if (lr) line(lr);
    if (pr) earth(pr);
    // the horizon over the film straightens as it reaches the header
    if (cinema) {
      var arc = still ? 0 : 0.17 * smooth((ct - nh) / (window.innerHeight * 0.8)), flat = arc < 0.0005;
      if (flat !== level) { level = flat; cinema.classList.toggle('flat', flat); }
      if (!flat) put(cinema, '--rx', (50 / Math.sqrt(1 - (1 - arc) * (1 - arc))).toFixed(2) + '%');
    }
    if (dk !== navDark) { navDark = dk; nav.classList.toggle('dark', dk); }
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  if (dive || cinema || run) window.addEventListener('scroll', ask, { passive: true });

  var zones = [dive, document.querySelector('.eps'), document.querySelector('.ann')].filter(Boolean);
  if (zones.length && 'IntersectionObserver' in window) {
    var zo = new IntersectionObserver(function (es) {
      es.forEach(function (en) { en.target.classList.toggle('rest', !en.isIntersecting); });
    }, { rootMargin: '8% 0px' });
    zones.forEach(function (z) { zo.observe(z); });
  }

  var started = false, fitting = false;
  function refit(force) {
    fitting = false;
    if (!started) return;
    if (force === true || window.innerWidth !== rowsW) rows = null;
    if (on) {
      var hq = heights();
      if (!wanted()) disable();
      else if (force === true || window.innerWidth !== lastW || hq.s !== lastS || hq.l !== lastL) {
        measure();
        if (!G.fits) { misfit = window.innerWidth + 'x' + hq.s + 'x' + hq.l; disable(); } else { paint(progress()); settle(); }
      }
    } else if (wanted()) {
      var hw = heights();
      if (force === true || misfit !== window.innerWidth + 'x' + hw.s + 'x' + hw.l) enable();
    }
    sync(); ask();
  }
  window.addEventListener('resize', function () { if (!fitting) { fitting = true; requestAnimationFrame(refit); } });
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    if (still !== reduce.matches) motion(); else refit(true);
  });
  function motion() {
    still = reduce.matches;
    if (still) {
      disable();
      if (H1) { H1.restore(); H1 = null; }
      lineOn = false; html.classList.remove('line-on', 'intro');
      dropRise();
      if (tailStop) tailStop();
      if (wrap) { wrap.style.removeProperty('--mx'); wrap.style.removeProperty('--my'); }
    } else {
      lineOn = !!run;
      if (lineOn) html.classList.add('line-on');
      makeRise();
    }
    refit(true);
  }
  if (reduce.addEventListener) reduce.addEventListener('change', motion);
  if (forced.addEventListener) forced.addEventListener('change', function () { refit(true); });
  if (go) go.addEventListener('focus', function () {
    if (!on) return;
    var top = window.scrollY + dive.getBoundingClientRect().top - G.stick + G.run;
    if (window.scrollY < top - 2) window.scrollTo(0, top);
  });

  /* nothing is measured before the page has its styles */
  function start() {
    if (started) return;
    started = true;
    filmSetup();
    // the opening plays once; a later change of layout must not play it again
    setTimeout(function () { html.classList.add('opened'); }, 1500);
    if (wanted()) {
      enable();
      if (on && intro) {
        introT = 0;
        var t0 = 0;
        requestAnimationFrame(function tick(now) {
          if (!t0) t0 = now;
          introT = Math.min(1, (now - t0) / 850);
          if (on) paint(progress());
          if (introT < 1) requestAnimationFrame(tick);
        });
      }
    }
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(function () { refit(true); });
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { refit(true); });
    }
    ask();
  }
  function styled() { return !!getComputedStyle(html).getPropertyValue('--paper'); }
  if (styled()) start();
  else {
    var sheet = document.querySelector('link[rel="stylesheet"][href*="series.css"]');
    if (sheet) sheet.addEventListener('load', function () { requestAnimationFrame(start); });
    window.addEventListener('load', function () {
      if (styled()) { start(); return; }
      if (H1) { H1.restore(); H1 = null; }
      html.classList.remove('js', 'intro', 'line-on');
      var pb = document.querySelector('.film .play');
      if (pb) pb.hidden = true;
    });
  }
})();
