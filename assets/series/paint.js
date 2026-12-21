(function () {
  'use strict';

  // Marbled paint on a cream ground: wide pools of CHL colour, fine veins of the film's inks.
  var C = '#efe6d3';
  var STRIPES = [
    [C, 5], ['#f0cf3c', 1.4], [C, .8], ['#1f4f7c', 1], [C, .7], ['#e64a3b', .9], [C, 3],
    ['#403894', 11], [C, .7], ['#f0cf3c', .9], [C, 4],
    ['#d63a6e', 1.3], [C, .6], ['#6e4a2c', .8], [C, .6], ['#f0cf3c', 2.4], [C, 5],
    ['#fc5438', 8], [C, .7], ['#1f4f7c', .9], [C, .6], ['#730345', 1.5], [C, 4],
    ['#bfe0f5', 3.2], [C, .6], ['#f0cf3c', 1], [C, .7], ['#e64a3b', .9], [C, 3.5],
    ['#730345', 9], [C, .7], ['#d63a6e', 1.1], [C, .6], ['#f0cf3c', 1.6], [C, 4],
    ['#1f4f7c', 6], [C, .6], ['#6e4a2c', .7], [C, .6], ['#e64a3b', 1.4], [C, .7], ['#f0cf3c', .8], [C, 5],
    ['#cdb6ee', 3], [C, .7], ['#d63a6e', 2.2], [C, .6], ['#1f4f7c', .9], [C, 2]
  ];
  var N = 1024;

  var VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var FS = [
    '#extension GL_OES_standard_derivatives : enable',
    'precision highp float;',
    'varying vec2 v;',
    'uniform vec2 uR;uniform float uT,uSeed,uShift,uZoom;uniform vec3 uM;uniform vec2 uV;uniform sampler2D uPal;',
    'vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453)*2.-1.;}',
    'float gn(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);',
    ' return mix(mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),',
    '  mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}',
    'float fb2(vec3 p){return .62*gn(p)+.31*gn(p*2.03+7.1);}',
    'vec2 vx(vec2 p,vec2 c,float a,float r){vec2 d=p-c;float k=a*exp(-dot(d,d)/r);return c+mat2(cos(k),sin(k),-sin(k),cos(k))*d;}',
    'float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}',
    'void main(){',
    ' vec2 p=(v-.5)*2.*uZoom;',
    ' vec2 d=p-uM.xy;float k=exp(-dot(d,d)*2.6);float a=uM.z*k;',
    ' p=uM.xy+mat2(cos(a),sin(a),-sin(a),cos(a))*d-uV*k;',
    ' float t=uT*.022+uSeed;',
    ' p=vx(p,vec2(.55*sin(t*1.7+1.),.5*cos(t*1.3)),2.6,.3);',
    ' p=vx(p,vec2(-.6*cos(t*1.1),.45*sin(t*1.9+2.)),-2.3,.22);',
    ' p=vx(p,vec2(.3*sin(t*.9+4.),-.6*cos(t*1.5+1.)),1.9,.34);',
    ' vec2 q=vec2(fb2(vec3(p*.45,t)),fb2(vec3(p*.45+vec2(5.2,1.3),t)));',
    ' vec2 p2=p+1.3*q;',
    ' vec2 r=vec2(fb2(vec3(p2*.95+vec2(1.7,9.2),t*1.3)),fb2(vec3(p2*.95+vec2(8.3,2.8),t*1.3)));',
    ' vec2 p3=p2+.45*r;',
    ' float b=(p3.y*.9+p3.x*.3)*.62+uShift;',
    ' vec2 db=vec2(dFdx(b),dFdy(b));',
    ' vec4 s=texture2D(uPal,vec2(b,.5),-.5);',
    ' vec2 g=(s.a*2.-1.)*db*' + N + '.*.035+vec2(dFdx(q.x+r.y),dFdy(q.x+r.y))*uR.x*.07;',
    ' vec3 n=normalize(vec3(-g,1.)),l=normalize(vec3(-.44,.67,1.));',
    ' float sp=pow(max(0.,dot(n,normalize(l+vec3(0,0,1)))),90.),df=dot(n,l)-l.z;',
    ' vec3 c=s.rgb*(1.+.12*df)+.06*sp+.02*df;',
    ' c*=1.+.03*gn(vec3(gl_FragCoord.xy*.45,0.));',
    ' c+=(hs(gl_FragCoord.xy)+.32*hs(gl_FragCoord.xy*.7)-.66)*.025;',
    ' gl_FragColor=vec4(c,1.);',
    '}'
  ].join('\n');

  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }

  function palette() {
    var total = 0, i, j, data = new Uint8Array(N * 4), x = 0;
    for (i = 0; i < STRIPES.length; i++) total += STRIPES[i][1];
    for (i = 0; i < STRIPES.length; i++) {
      var w = Math.max(1, Math.round(STRIPES[i][1] / total * N)), rgb = hex(STRIPES[i][0]);
      if (i === STRIPES.length - 1) w = N - x;
      for (j = 0; j < w && x < N; j++, x++) {
        var u = (j + 0.5) / w;
        data[x * 4] = rgb[0]; data[x * 4 + 1] = rgb[1]; data[x * 4 + 2] = rgb[2];
        // slope of a ridge of paint across the stripe, stored 0..255 for -1..1
        data[x * 4 + 3] = Math.round((Math.cos(Math.PI * u) * 0.5 + 0.5) * 255);
      }
    }
    return data;
  }

  function program(gl) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function Painter(canvas, opt) {
    opt = opt || {};
    var gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: !!opt.keep, powerPreference: 'low-power' });
    if (!gl || !gl.getExtension('OES_standard_derivatives')) throw new Error('no webgl');
    var pr = program(gl); gl.useProgram(pr);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, palette());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var u = {};
    ['uR', 'uT', 'uSeed', 'uShift', 'uZoom', 'uM', 'uV', 'uPal'].forEach(function (n) { u[n] = gl.getUniformLocation(pr, n); });
    gl.uniform1i(u.uPal, 0);
    this.draw = function (s) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(u.uR, canvas.width, canvas.height);
      gl.uniform1f(u.uT, s.t || 0);
      gl.uniform1f(u.uSeed, s.seed || 0);
      gl.uniform1f(u.uShift, s.shift || 0);
      gl.uniform1f(u.uZoom, s.zoom || 0.8);
      gl.uniform3f(u.uM, s.mx || 0, s.my || 0, s.ms || 0);
      gl.uniform2f(u.uV, s.vx || 0, s.vy || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    this.gl = gl;
  }

  // A still image of the paint, for pebbles and posters.
  function still(size, state) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    new Painter(c, { keep: true }).draw(state || {});
    return c;
  }

  // The live window: drifts on its own, a mouse stirs it, pauses off screen, in hidden tabs and on request.
  // Nothing is drawn until it plays; the still image underneath stays in place until the first frame exists.
  function mount(canvas, opt) {
    opt = opt || {};
    var host = opt.host || canvas.parentNode;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var st = { t: 0, seed: opt.seed || 0, shift: opt.shift || 0, zoom: opt.zoom || 0.8, mx: 0, my: 0, ms: 0, vx: 0, vy: 0 };
    var painter = null, failed = false, target = { x: 0, y: 0 }, last = null;
    var playing = false, inView = false, held = false, userPaused = reduce.matches;
    var raf = 0, prev = 0, acc = 0, stirred = 0, scale = 1, slow = 0, frames = 0;

    function ensure() {
      if (painter || failed) return !!painter;
      try { painter = new Painter(canvas); } catch (e) { failed = true; host.classList.remove('is-live'); if (opt.onFail) opt.onFail(); return false; }
      size();
      return true;
    }
    function size() {
      if (!painter) return;
      var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      var px = Math.round(Math.min(r.width * dpr, opt.max || 900) * scale);
      if (px > 0 && canvas.width !== px) { canvas.width = canvas.height = px; if (!playing && st.t) painter.draw(st); }
    }
    function frame(dt) {
      st.t += dt;
      st.mx += (target.x - st.mx) * 0.12; st.my += (target.y - st.my) * 0.12;
      st.ms *= Math.pow(0.955, dt * 60); st.vx *= Math.pow(0.9, dt * 60); st.vy *= Math.pow(0.9, dt * 60);
      painter.draw(st);
      host.classList.add('is-live');
    }
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = prev ? (now - prev) / 1000 : 0;
      prev = now; acc += dt;
      var step = now - stirred < 1500 ? 1 / 60 : 1 / 30;
      if (acc < step - 0.004) return;
      var used = Math.min(acc, 0.05); acc = 0;
      var t0 = performance.now(); frame(used);
      // gentle self-protection on slow devices: lower the resolution if drawing keeps running long
      slow += (performance.now() - t0 > 22 || used > 0.045) ? 1 : 0;
      if (++frames >= 90) { if (slow > 45 && scale > 0.5) { scale *= 0.8; size(); } frames = slow = 0; }
    }
    function apply() {
      var go = !userPaused && !held && inView && !document.hidden;
      if (go && !ensure()) go = false;
      if (go && !playing) { playing = true; prev = 0; acc = 1; raf = requestAnimationFrame(loop); }
      if (!go && playing) { playing = false; cancelAnimationFrame(raf); }
      if (opt.onState) opt.onState(!userPaused && !failed, failed);
    }
    function point(e) {
      if (!playing || e.pointerType !== 'mouse') return;
      var r = canvas.getBoundingClientRect();
      var x = ((e.clientX - r.left) / r.width - 0.5) * 2 * st.zoom, y = (0.5 - (e.clientY - r.top) / r.height) * 2 * st.zoom;
      if (last) {
        var vx = x - last.x, vy = y - last.y;
        st.ms = Math.max(-1.8, Math.min(1.8, st.ms + (x * vy - y * vx) * 2.2));
        st.vx += vx * 0.3; st.vy += vy * 0.3;
        stirred = performance.now();
      }
      last = { x: x, y: y }; target.x = x; target.y = y;
    }
    host.addEventListener('pointermove', point, { passive: true });
    host.addEventListener('pointerleave', function () { last = null; }, { passive: true });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); playing = false; cancelAnimationFrame(raf); painter = null; failed = true; host.classList.remove('is-live'); if (opt.onFail) opt.onFail(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { inView = es[0].isIntersecting && es[0].boundingClientRect.width > 0; apply(); }).observe(host);
    else inView = true;
    document.addEventListener('visibilitychange', apply);
    if (reduce.addEventListener) reduce.addEventListener('change', function () { userPaused = reduce.matches; apply(); });
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(canvas); else window.addEventListener('resize', size);
    apply();
    return {
      toggle: function () { userPaused = !userPaused; apply(); return !userPaused; },
      hold: function (on) { held = on; apply(); }
    };
  }

  window.SeriesPaint = { mount: mount, still: still };
})();
