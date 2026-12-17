/* 전설 옷 입기 이펙트 (v29). 장비 화면의 팽수 자리에서 벌어짐. 어두운 컷신이 아니라 팽수 뒤에 동화책 수채화가 번지듯 펼쳐짐.
   - 캔버스 두 장: 뒤(back)는 팽수 뒤, 앞(front)은 팽수 앞. 용이 감아 돌 때 뒤로 지나는 몸은 저절로 팽수에 가려짐.
   - LIST 는 옷 id → 장면. ms 전체 길이, swap 옷이 바뀌는 때, cut 짧은 판이 시작하는 때(상자에서 막 나와 입을 때 1.5초쯤).
   - 끝나면 은은한 효과(calm)로 이어짐: 초당 30장 이하, 장비 화면에서 팽수가 보일 때만. 다른 화면으로 가면 app.js 가 stop().
   - 입기와 저장은 이미 끝난 뒤에 불림. 여기서는 그림만. 새 장면: LIST 한 줄 + SCENE 에 back/front/calm.
   - 장면 그림은 boxscenes.js 와 같은 cut.* (없으면 stand() 가 대신 그림) */
(function (root) {
  "use strict";
  var SHORT = 1500, GUARD = 350, FPS_MS = 33, ART_WAIT = 600;
  var LIST = {
    "aurora-knight": { scene: "aurora", ms: 2900, swap: 2120, cut: 1050, art: ["aurora", "dragon"], dust: [[120, 236, 200], [196, 168, 255], [150, 214, 255]], glow: [226, 250, 255], cues: [[0, "wind", 1.6], [900, "chime", 0], [2080, "chime", 2]] },
    "joseon-general": { scene: "sea", ms: 2900, swap: 2080, cut: 1150, art: ["sea", "ship"], dust: [[255, 214, 140], [214, 226, 236], [255, 236, 196]], glow: [255, 246, 222], cues: [[0, "sea"], [900, "cannon", 0.22], [1500, "cannon", 0.28], [2060, "chime", 1]] },
    "galaxy-queen": { scene: "galaxy", ms: 2900, swap: 2050, cut: 1050, art: ["galaxy"], dust: [[255, 224, 150], [206, 184, 255], [170, 204, 255]], glow: [240, 232, 255], cues: [[0, "chime", 0], [1000, "chime", 1], [2030, "chime", 2]] },
    "cherry-fairy": { scene: "cherry", ms: 2900, swap: 2050, cut: 1050, art: ["moon", "crane"], dust: [[255, 186, 212], [255, 222, 234], [255, 232, 190]], glow: [255, 240, 246], cues: [[0, "pluck", 0], [900, "pluck", 1], [2030, "pluck", 2]] }
  };
  function has(id) { return Object.prototype.hasOwnProperty.call(LIST, id); }

  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(a, b, x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function fr(i, k) { var v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }
  function wrap(x, n) { return ((x % n) + n) % n; }
  function css(c, a) { return "rgba(" + c.join() + "," + a + ")"; }
  function cv(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function size(im) { return [im.naturalWidth || im.width || 1, im.naturalHeight || im.height || 1]; }
  /* 물감이 번진 듯한 가장자리 */
  function blot(x, y) { return Math.sin(x * 5.1 + y * 2.3) * 0.5 + Math.sin(x * 11.7 - y * 7.9 + 1) * 0.3 + Math.sin(y * 17.3 + x * 4.1 + 2) * 0.2; }

  /* 용이 나는 길: 부드러운 곡선(Catmull-Rom) 위의 점을 같은 간격으로. z 는 깊이 (1 팽수 앞, -1 팽수 뒤) */
  function makePath(P, depth) {
    var out = [], len = 0, i, k, n;
    for (i = 0; i < P.length - 1; i++) {
      var a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
      for (k = 0; k < 26; k++) {
        var t = k / 26, q = [];
        for (n = 0; n < 3; n++) q.push(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t));
        if (out.length) { var o = out[out.length - 1]; len += Math.sqrt(Math.pow(q[0] - o[0], 2) + Math.pow(q[1] - o[1], 2) + Math.pow((q[2] - o[2]) * depth, 2)); }
        q.push(len); out.push(q);
      }
    }
    return { len: len, at: function (d) {
      if (d <= 0) return out[0];
      if (d >= len) return out[out.length - 1];
      var lo = 0, hi = out.length - 1;
      while (hi - lo > 1) { var m = (lo + hi) >> 1; if (out[m][3] <= d) lo = m; else hi = m; }
      var a = out[lo], b = out[hi], f = (d - a[3]) / (b[3] - a[3] || 1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    } };
  }

  /* opt: { main 장비 화면, stage 팽수 자리(.av-stage), avatar 새 모습, old 바뀌기 전 모습(없으면 은은한 효과만), id, short, reduce,
            dark() 어두운 화면인지, art(이름) 그림 주소, sound, busy() 가리는 창이 떠 있는지, manual 시험용 }
     캔버스를 못 쓰면 null */
  function play(opt) {
    var SC = root.BoxScenes, BF = root.BoxFx, L = LIST[opt.id], A = L && cv(1, 1), G = cv(1, 1), ga = A && A.getContext && A.getContext("2d"), gf = ga && G.getContext("2d");
    if (!ga || !gf) return null;
    var spr = BF.spr, S = SCENE[L.scene], W = 0, H = 0, dpr = 1, px = 0, py = 0, ps = 220;
    var wear = !!opt.old && !opt.reduce, quick = wear && opt.short, t = quick ? L.cut : 0, t0 = t, rate = quick ? (L.ms - L.cut) / SHORT : 1;
    var dead = false, done = !wear, faded = false, raf = 0, tm = 0, last = 0, at = 0, need = L.art.length, waited = 0, cue = 0, frames = 0, work = 0;
    var arts = {}, masks = {}, tint = {}, lay = null, pathMemo = null;
    while (cue < L.cues.length && L.cues[cue][0] < t) cue++;
    A.className = "wearfx back"; G.className = "wearfx front";
    A.setAttribute("aria-hidden", "true"); G.setAttribute("aria-hidden", "true");
    opt.main.prepend(A); opt.main.append(G); opt.stage.classList.add("fxon");
    if (opt.old) {
      opt.old.classList.add("av-old"); opt.old.setAttribute("aria-hidden", "true"); opt.stage.append(opt.old);
      if (wear) opt.avatar.style.opacity = 0;
    }

    function fit() {
      var m = opt.main.getBoundingClientRect(), r = opt.stage.getBoundingClientRect();
      dpr = Math.min(2, root.devicePixelRatio || 1);
      W = m.width || 375; ps = opt.avatar.offsetWidth || 220;
      px = r.left - m.left + r.width / 2; py = r.top - m.top + r.height / 2; H = Math.round(py + ps / 2 + 78);
      [A, G].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = H + "px"; });
      masks = {}; lay = null; pathMemo = null;
      if (opt.reduce) still();
    }
    function img(n) { return arts[n] || SC.stand(n); }
    /* 번진 가장자리 모양. full 전체, low 아래쪽만, high 위쪽만 (은은할 때) */
    function mask(kind) {
      if (masks[kind]) return masks[kind];
      var w = Math.round(W / 3), h = Math.round(H / 3), c = cv(w, h), g = c.getContext("2d"), im = g.createImageData(w, h), d = im.data, cy = py + 4, ry = H - cy + 2;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var X = (x * 3 - W / 2) / (W * 0.5), Y = (y * 3 - cy) / (y * 3 < cy ? cy * 1.05 : ry);
        var e = Math.sqrt(Math.pow(Math.abs(X), 2.6) + Math.pow(Math.abs(Y), 2.6)) + blot(X * 2, Y * 2) * 0.07, a = ss(0.96, 0.66, e), v = (y * 3 - py) / ps;
        if (kind === "low") a *= ss(-0.32, 0.12, v);
        if (kind === "high") a *= ss(0.5, 0.05, v);
        d[(y * w + x) * 4 + 3] = a * 255;
      }
      g.putImageData(im, 0, 0);
      return masks[kind] = c;
    }
    function dab(g, s, x, y, w, h, a, rot) {
      if (a <= 0.004) return;
      g.globalAlpha = a > 1 ? 1 : a;
      if (!rot) { g.drawImage(s, x - w / 2, y - h / 2, w, h); return; }
      g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
    }
    /* 그림을 겹 하나에 그리고 번진 모양으로 오려서 팽수 뒤에 깔기. draw(g) 안에서는 화면 좌표 그대로.
       reveal 0~1: 물결치는 부드러운 끝선이 위에서 내려옴 (up 이면 아래에서 차오름) */
    function wash(kind, alpha, draw, reveal, up) {
      if (alpha <= 0.004) return;
      if (!lay) lay = cv(W * dpr, H * dpr);
      var g = lay.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, W, H);
      draw(g);
      g.globalAlpha = 1; g.globalCompositeOperation = "destination-in"; g.drawImage(mask(kind), 0, 0, W, H);
      if (reveal < 1) {
        g.globalCompositeOperation = "destination-out";
        var f = 110, q = g.createLinearGradient(0, 0, 0, f);
        q.addColorStop(up ? 1 : 0, "rgba(0,0,0,0)"); q.addColorStop(up ? 0 : 1, "rgba(0,0,0,1)");
        for (var x = 0; x < W; x += 3) {
          var m = (Math.sin(x / 38 + t / 300) * 22 + Math.sin(x / 17 + 2) * 10) * Math.sin(Math.PI * reveal), y = up ? H - (H + f) * reveal + m : (H + f) * reveal - f + m;
          g.save(); g.translate(x, y); g.fillStyle = q; g.fillRect(0, 0, 3, f); g.fillStyle = "#000";
          if (up) g.fillRect(0, -H - f, 3, H + f + 1); else g.fillRect(0, f - 1, 3, H + f);
          g.restore();
        }
      }
      g.globalCompositeOperation = "source-over";
      ga.globalAlpha = alpha; ga.drawImage(lay, 0, 0, W, H); ga.globalAlpha = 1;
    }
    /* 길을 따라 휘는 그림 (용). 세로로 잘라 길 위에 한 조각씩. side 1 은 팽수 앞 조각만, -1 은 뒤 조각만 */
    function bend(g, im, path, head, len, hgt, side, alpha) {
      var z = size(im), n = 46, sw = z[0] / n;
      /* 몸을 따라 옅은 빛: 오로라 위에서도 잘 보이게 */
      for (var e = 0; e < 7; e++) { var p = path.at(head - len * e / 6); if (head - len * e / 6 > 0 && (p[2] >= 0 ? 1 : -1) === side) dab(g, spr("haze", L.glow, 0), p[0], p[1], hgt * 1.25, hgt * 1.05, alpha * 0.16); }
      g.save(); g.globalAlpha = alpha;
      for (var k = 0; k < n; k++) {
        var i = side > 0 ? k : n - 1 - k, d = head - len * (1 - i / n);
        if (d <= 0 || d >= path.len) continue;
        var a = path.at(d), b = path.at(d + len / n * 1.35);
        if ((a[2] >= 0 ? 1 : -1) !== side) continue;
        var sx = Math.abs(b[0] - a[0]), sc = hgt * (0.98 + 0.2 * a[2]) * (0.5 + 0.5 * Math.min(1, sx / (len / n * 0.8))) / z[1], wy = Math.sin(i / n * 5 - t / 130) * 5 * (1.2 - i / n), ww = Math.min(sw * 1.35, z[0] - i * sw);
        g.save(); g.transform((b[0] - a[0]) / (sw * 1.35), (b[1] - a[1]) / (sw * 1.35), 0, sc, a[0], a[1] + wy - z[1] * sc / 2);
        g.drawImage(im, i * sw, 0, ww, z[1], 0, 0, ww, z[1]); g.restore();
      }
      g.restore();
    }
    /* 몸이 살짝 출렁이는 작은 그림 (멀리 지나가는 용과 학) */
    function swim(g, im, x, y, w, dir, alpha, s) {
      var z = size(im), h = w * z[1] / z[0];
      if (alpha <= 0.004) return;
      g.save(); g.translate(x, y); g.scale(dir, 1); g.globalAlpha = alpha;
      for (var i = 0; i < 12; i++) g.drawImage(im, i / 12 * z[0], 0, z[0] / 12, z[1], (i / 12 - 0.5) * w, -h / 2 + Math.sin(i / 12 * 4.6 - s / 190) * w * 0.02, w / 12 + 0.4, h);
      g.restore();
    }
    /* 빛가루가 흘러와 옷에 스며듦. from(i) 는 처음 자리 */
    function dust(n, a, b, from) {
      for (var i = 0; i < n; i++) {
        var ta = a + fr(i, 1) * (b - a) * 0.6, u = (t - ta) / ((b - a) * (0.45 + fr(i, 2) * 0.2));
        if (u <= 0 || u >= 1) continue;
        var p = from(i), e = u * u * (3 - 2 * u), x1 = px + (fr(i, 3) - 0.5) * ps * 0.36, y1 = py + ps * (0.02 + fr(i, 4) * 0.34), c = Math.sin(Math.PI * u) * 52 * (fr(i, 5) - 0.5), z = (9 + fr(i, 6) * 13) * (1 - u * 0.45) * (i % 4 ? 2 : 2.6);
        dab(gf, spr(i % 4 ? "glow" : "star", L.dust[i % 3], 0.5), p[0] + (x1 - p[0]) * e + c, p[1] + (y1 - p[1]) * e - Math.abs(c), z, z, Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.95);
      }
    }
    /* 포근한 연기 한 덩이: 부드러운 속 + 뭉게뭉게한 결 */
    function puff(g, col, x, y, w, h, a, rot) { dab(g, spr("haze", col, 0), x, y, w, h, a * 0.55, 0); dab(g, spr("cloud", col, 0), x, y, w * 1.35, h * 1.35, a, rot); }
    /* 안개: 앞쪽 발치에 뭉게뭉게 */
    function mist(a, col, n) {
      for (var i = 0; i < n; i++) {
        var z = W * (0.34 + fr(i, 1) * 0.3);
        puff(gf, col, px + (fr(i, 2) - 0.5) * W * 0.8 + Math.sin(t / 620 + i) * 12, py + ps * (0.36 + (fr(i, 3) - 0.5) * 0.4) - t * 0.004, z, z * 0.55, a * (0.6 + 0.4 * fr(i, 4)), 0);
      }
    }
    /* 오른쪽 위 하늘에서 내려와 팽수 둘레를 한 바퀴 넘게 감아 돎 */
    function path() {
      if (pathMemo) return pathMemo;
      var R = Math.min(ps * 0.6, W / 2 - 46);
      return pathMemo = makePath([[px + W * 0.64, py - ps * 1.12, -0.3], [px + ps * 0.2, py - ps * 0.5, -1], [px - R, py - ps * 0.2, 0], [px, py + ps * 0.14, 1], [px + R, py + ps * 0.12, 0], [px, py - ps * 0.06, -1], [px - R, py + ps * 0.06, 0], [px + ps * 0.2, py + ps * 0.2, 1]], R * 1.1);
    }
    /* 장면에 넘기는 도구 모음 */
    var K = { g: ga, f: gf, L: L, SC: SC, spr: spr, img: img, dab: dab, puff: puff, wash: wash, bend: bend, swim: swim, dust: dust, mist: mist, path: path,
      get W() { return W; }, get H() { return H; }, get px() { return px; }, get py() { return py; }, get ps() { return ps; }, dark: function () { return !!(opt.dark && opt.dark()); } };

    /* 옷 그림의 한 가지 색 실루엣: 바뀌는 순간 몸만 은은하게 빛남 (화면은 번쩍이지 않음) */
    function silhouette(el, a) {
      var im = el && el.querySelector("img");
      if (!im || !im.complete || !im.naturalWidth || a <= 0.01) return;
      var k = im.src, r = im.getBoundingClientRect(), m = opt.main.getBoundingClientRect();
      if (!tint[k]) {
        var c = cv(288, 288), g = c.getContext("2d"), z = size(im), s = 288 / Math.max(z[0], z[1]);
        g.drawImage(im, (288 - z[0] * s) / 2, (288 - z[1] * s) / 2, z[0] * s, z[1] * s);
        g.globalCompositeOperation = "source-in"; g.fillStyle = css(L.glow, 1); g.fillRect(0, 0, 288, 288); tint[k] = c;
      }
      gf.globalAlpha = a; gf.drawImage(tint[k], r.left - m.left, r.top - m.top, r.width, r.height); gf.globalAlpha = 1;
    }
    function draw() {
      [ga, gf].forEach(function (g) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, W, H); });
      if (done) { S.calm(K, at, opt.reduce || faded ? 1 : ss(0, 700, at)); return; }
      var inn = t0 ? ss(0, 260, t - t0) : 1, out = ss(L.ms - 620, L.ms, t), w = t - L.swap, on = w >= 0, i;
      S.back(K, t, inn, out);
      if (out > 0) S.calm(K, 0, out);
      dab(ga, spr("haze", L.glow, 0), px, py + 10, ps * 1.7, ps * 1.7, 0.55 * ss(-700, 0, w) * ss(700, 100, w));
      opt.avatar.style.opacity = on ? 1 : 0; opt.old.style.opacity = on ? 0 : 1;
      var pop = on ? 1 + 0.05 * Math.exp(-w / 170) * Math.cos(w / 62) : 1 - 0.03 * ss(-260, 0, w);
      opt.avatar.style.transform = opt.old.style.transform = "scale(" + pop.toFixed(4) + ")";
      silhouette(on ? opt.avatar : opt.old, 0.9 * ss(-260, -60, w) * ss(420, 60, w));
      S.front(K, t, inn, out);
      for (i = 0; i < 9; i++) {
        var u = (w - 60 - i * 45) / 420, q = i * 2.4, z = (15 + fr(i, 8) * 17) * 1.8;
        if (u > 0 && u < 1) dab(gf, spr("star", L.dust[i % 3], 0.8), px + Math.cos(q) * ps * (0.3 + fr(i, 9) * 0.16), py + Math.sin(q) * ps * 0.42, z, z, Math.sin(Math.PI * u));
      }
      gf.globalAlpha = 1;
    }
    /* 입는 이펙트 끝 → 은은한 효과로 */
    function settle() {
      if (done) return;
      done = faded = true; at = 0; t = L.ms;
      opt.old.remove(); opt.avatar.style.opacity = opt.avatar.style.transform = ""; G.classList.add("idle");
    }
    function step(dt) {
      /* 그림이 올 때까지 잠깐: 입을 때는 예전 모습 그대로, 은은할 때는 빈 배경으로 */
      if (need > 0 && waited < (done ? 4000 : ART_WAIT)) { waited += dt; return; }
      if (done) { at += dt; return; }
      t += dt * rate;
      while (cue < L.cues.length && t >= L.cues[cue][0]) { var c = L.cues[cue++]; if (opt.sound) opt.sound.play(c[1], 0, c[2]); }
      if (t >= L.ms) settle();
    }
    function visible() {
      if (document.hidden || (opt.busy && opt.busy())) return false;
      var r = opt.stage.getBoundingClientRect(); return r.bottom > 60 && r.top < (root.innerHeight || 800) - 60;
    }
    /* 입는 동안은 화면 주사율대로, 은은할 때는 초당 30장 이하. 안 보이거나 창이 덮으면 0.4초마다 확인만 */
    function queue(ms) {
      if (dead) return;
      if (ms) tm = setTimeout(function () { raf = root.requestAnimationFrame(tick); }, ms); else raf = root.requestAnimationFrame(tick);
    }
    function tick(now) {
      if (dead) return;
      if (!opt.main.isConnected) return stop();
      if (!visible()) { last = 0; return queue(400); }
      if (done && last && now - last < FPS_MS - 1) return queue(0);
      var dt = last ? Math.min(now - last, 60) : 16, w0 = performance.now(); last = now;
      try { step(dt); draw(); } catch (e) { settle(); return stop(); }
      frames++; work += performance.now() - w0;
      queue(done ? FPS_MS - 16 : 0);
    }
    function still() { try { at = 0; draw(); } catch (e) { stop(); } }
    function skip() { if (dead || done) return false; settle(); draw(); return true; }
    function stop() {
      if (dead) return;
      dead = true; clearTimeout(tm); if (raf) root.cancelAnimationFrame(raf);
      root.removeEventListener("resize", fit);
      if (opt.old) opt.old.remove();
      opt.avatar.style.opacity = opt.avatar.style.transform = ""; opt.stage.classList.remove("fxon");
      [A, G].forEach(function (c) { c.width = c.height = 0; c.remove(); });
      lay = null; masks = {}; tint = {};
    }

    L.art.forEach(function (n) {
      var u = opt.art && opt.art(n);
      if (!u) { need--; return; }
      BF.art(u, function (im) { if (dead) return; arts[n] = im; need--; if (opt.reduce && W) still(); }, function () { need--; });
    });
    root.addEventListener("resize", fit); fit();
    if (done) G.classList.add("idle");
    if (opt.reduce) {   /* 동작 줄이기: 예전 모습이 짧게 옅어지기만 하고, 배경은 움직이지 않는 그림 한 장 */
      if (opt.old) { opt.old.classList.add("fade"); setTimeout(function () { opt.old.remove(); }, 320); }
    } else if (!opt.manual) queue(0);
    return { skip: skip, stop: stop, playing: function () { return !done && !dead; }, dead: function () { return dead; }, time: function () { return t; }, calm: function () { return at; },
      advance: function (ms) { while (ms > 0 && !dead) { step(Math.min(16, ms)); ms -= 16; } if (!dead) draw(); },
      stats: function () { return { frames: frames, work: work / (frames || 1) }; }, canvases: [A, G] };
  }

  /* ───── 장면 ───── back: 팽수 뒤, front: 팽수 앞, calm: 입고 있는 동안.
     s 는 장면 시간(ms), inn 짧은 판이 스며드는 정도, out 끝나며 옅어지는 정도, al 은은한 효과의 진하기 */
  function paint(K, g, n, k, ox, oy) { var im = K.img(n), z = size(im), w = K.W * k, h = w * z[1] / z[0]; g.globalAlpha = 1; g.drawImage(im, (K.W - w) / 2 + ox, oy, w, h); return h; }
  /* 은은할 때 떠다니는 빛가루 몇 알 */
  function motes(K, a, al, n) {
    for (var i = 0; i < n; i++) {
      var p = 5200 + i * 700, u = wrap(a + i * 1900, p) / p, x = K.px + (fr(i, 1) - 0.5) * K.W * 0.84 + Math.sin(a / 1300 + i) * 8, y = K.py + K.ps * (0.5 - u * 0.95), z = (8 + fr(i, 3) * 9) * 1.8;
      K.dab(K.g, K.spr(i % 3 ? "glow" : "star", K.L.dust[i % 3], 0.4), x, y, z, z, al * Math.sin(Math.PI * u) * 0.8);
    }
  }
  /* 가끔 지나감: first 뒤부터 every ms 마다 take ms 동안. 지나간 정도 0~1, 아니면 -1 */
  function pass(a, first, every, take) { var v = a - first; if (v < 0) return -1; v = v % every; return v < take ? v / take : -1; }
  function edge(u) { return ss(0, 0.12, u) * ss(1, 0.88, u); }
  /* 바다 그림. 수평선(그림의 0.555 높이)을 팽수 다리께에 두어 달이 머리 위에 걸림 */
  function sea(K, s, g) { var z = size(K.img("sea")), h = K.W * 0.98 * z[1] / z[0]; paint(K, g, "sea", 0.98, Math.sin(s / 1700) * 4, K.py + K.ps * 0.31 - h * 0.555); }
  /* 배 아래를 덮는 앞 물결 */
  function waterline(K, s, g, y, amp) {
    g.save(); g.beginPath(); g.moveTo(-10, K.H + 10);
    for (var x = -10; x <= K.W + 10; x += 8) g.lineTo(x, y + Math.sin(x / 30 + s / 420) * amp + Math.sin(x / 13 - s / 300) * amp * 0.4);
    g.lineTo(K.W + 10, K.H + 10); g.clip(); sea(K, s + 900, g); g.restore();
  }
  function shipAt(K, g, x, y, w, rot, al) { var im = K.img("ship"), z = size(im), h = w * z[1] / z[0]; if (al <= 0.004) return; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = al; g.drawImage(im, -w / 2, -h * K.SC.SHIP.water, w, h); g.restore(); }
  function ripples(K, s, al) {
    var g = K.g, y = K.py + K.ps * 0.47;
    g.save(); g.lineWidth = 2; g.strokeStyle = K.dark() ? "rgba(196,224,244,.55)" : "rgba(74,130,170,.5)";
    for (var i = 0; i < 3; i++) { var u = wrap(s / 4200 + i / 3, 1), r = K.ps * (0.2 + 0.42 * u); g.globalAlpha = al * Math.sin(Math.PI * u); g.beginPath(); g.ellipse(K.px, y, r, r * 0.17, 0, 0, 7); g.stroke(); }
    g.restore();
  }

  var SCENE = {
    /* 오로라 커튼이 내려오고, 용이 하늘에서 내려와 팽수를 감아 돈 뒤 빛가루가 되어 갑옷에 스며듦 */
    aurora: {
      head: function (s, len) { var u = cl((s - 160) / 1900); return len * 0.93 * (0.35 * u + 0.65 * u * u * (3 - 2 * u)); },
      fly: function (K, s, side, inn) {
        var P = K.path(), len = K.ps * 1.12, im = K.img("dragon"), z = size(im), al = inn * ss(2080, 1820, s);
        if (al > 0 && s > 160) K.bend(side > 0 ? K.f : K.g, im, P, SCENE.aurora.head(s, P.len), len, len * z[1] / z[0], side, al);
      },
      back: function (K, s, inn, out) {
        K.wash("full", inn * (1 - out), function (g) {
          var h = paint(K, g, "aurora", 1.06, Math.sin(s / 800) * 5, -6); g.globalCompositeOperation = "lighter";   /* 커튼이 살랑이는 빛 */
          for (var i = 0; i < 5; i++) K.dab(g, K.spr("haze", [[90, 255, 180], [190, 130, 255]][i % 2], 0.2), K.W * (0.1 + i * 0.2) + Math.sin(s / 430 + i * 1.7) * 20, h * 0.28, K.W * 0.26, h * 0.6, 0.1 + 0.07 * Math.sin(s / 260 + i * 2));
          g.globalCompositeOperation = "source-over";
        }, inn < 1 ? 1 : cl(s / 950), false);
        SCENE.aurora.fly(K, s, -1, inn);
      },
      front: function (K, s, inn) {
        SCENE.aurora.fly(K, s, 1, inn);
        var P = K.path(), hd = SCENE.aurora.head(1850, P.len), len = K.ps * 1.12;
        K.dust(84, 1780, 2420, function (i) { var p = P.at(hd - len * fr(i, 7)); return [p[0] + (fr(i, 8) - 0.5) * 40, p[1] + (fr(i, 9) - 0.5) * 70]; });
      },
      calm: function (K, a, al) {
        K.wash("high", al * (K.dark() ? 0.4 : 0.34) * (0.88 + 0.12 * Math.sin(a / 1500)), function (g) { paint(K, g, "aurora", 1.06, Math.sin(a / 2600) * 9, -6 + Math.sin(a / 3400) * 4); }, 1);
        var u = pass(a, 2600, 15000, 6500);
        if (u >= 0) K.swim(K.g, K.img("dragon"), K.W * (-0.12 + 1.24 * u), K.py - K.ps * (0.3 + 0.1 * Math.sin(u * 5)), K.ps * 0.3, 1, 0.85 * al * edge(u), a);
        motes(K, a, al, 6);
      }
    },
    /* 달밤 바다와 물안개가 차오르고, 거북선이 뒤로 지나가며 포를 쏨. 연기가 걷히며 대장군 */
    sea: {
      ship: function (K, s) { var u = (s - 350) / 2050; return [K.px + K.W * (-0.95 + 1.9 * u), K.py + K.ps * 0.41 + Math.sin(s / 240) * 3, K.ps * 1.16, Math.sin(s / 300) * 0.025]; },
      back: function (K, s, inn, out) {
        var p = SCENE.sea.ship(K, s), SH = K.SC.SHIP, z = size(K.img("ship")), hr = z[1] / z[0];
        K.wash("full", inn * (1 - out), function (g) {
          sea(K, s, g);
          if (s > 350 && s < 2500) shipAt(K, g, p[0], p[1], p[2], p[3], 1);
          waterline(K, s, g, K.py + K.ps * 0.395, 3);
          /* 포: 작은 주황 불빛과 둥근 연기. 번쩍이지 않게 */
          [[900, 2], [1500, 0]].forEach(function (c) {
            var v = (s - c[0]) / 1100; if (v < 0 || v > 1) return;
            var b = SCENE.sea.ship(K, c[0]), gun = SH.guns[c[1]], x = b[0] + (gun[0] - 0.5) * b[2], y = b[1] + (gun[1] - SH.water) * b[2] * hr;
            for (var i = 0; i < 6; i++) { var q = v * (0.75 + fr(i, 1) * 0.5); if (q < 1) K.puff(g, [226, 232, 240], x + (fr(i, 2) - 0.5) * 70 * q, y - 34 * q + (fr(i, 3) - 0.5) * 22, 34 + q * 74, 30 + q * 62, 1.2 * (1 - q) * ss(0, 0.12, q), i); }
            K.dab(g, K.spr("glow", [255, 190, 110], 0.5), p[0] + (gun[0] - 0.5) * p[2], y, 92, 92, 1 - cl(v * 3));
          });
        }, inn < 1 ? 1 : cl(s / 850), true);
        ripples(K, s, inn * ss(500, 1000, s));
      },
      front: function (K, s, inn) {
        K.mist(0.5 * ss(150, 900, s) * ss(2100, 1200, s) * inn, [222, 232, 240], 7);
        /* 바뀔 때 연기가 팽수를 포근히 감쌌다가 걷힘 */
        var w = s - 2080, a = ss(-520, -60, w) * ss(560, 40, w), sp = ss(0, 560, w);
        for (var i = 0; i < 15; i++) {
          var an = i * 2.4, r = K.ps * (0.1 + 0.3 * fr(i, 5)) * (1 + sp * 1.3), z = K.ps * (0.42 + fr(i, 6) * 0.26) * (1 + sp * 0.5);
          K.puff(K.f, i % 2 ? [238, 242, 246] : [214, 226, 238], K.px + Math.cos(an) * r, K.py + K.ps * 0.08 + Math.sin(an) * r * 1.1 - sp * 14, z, z * 0.9, a * 0.95, i);
        }
        K.dust(40, 1800, 2500, function (i) { return [K.px + (fr(i, 7) - 0.5) * K.W * 0.8, K.py + K.ps * (0.5 - fr(i, 8) * 0.5)]; });
      },
      calm: function (K, a, al) {
        K.wash("low", al * (K.dark() ? 0.5 : 0.44), function (g) { sea(K, a * 0.6, g); }, 1);
        var u = pass(a, 2600, 17000, 9500);
        if (u >= 0) shipAt(K, K.g, K.W * (-0.14 + 1.28 * u), K.py + K.ps * 0.35 + Math.sin(a / 520) * 1.5, K.ps * 0.36, Math.sin(a / 700) * 0.03, 0.9 * al * edge(u));
        ripples(K, a, al); motes(K, a, al * 0.7, 4);
      }
    },
    /* 별똥별이 어깨로 모여 망토가 되고 초승달이 걸림 */
    galaxy: {
      moon: function (K, s, al) { var g = K.g, z = K.ps * 0.5; g.globalAlpha = al; g.drawImage(K.SC.crescent(), K.px + K.ps * 0.3, K.py - K.ps * 0.68 + Math.sin(s / 900) * 3, z, z); g.globalAlpha = 1; },
      back: function (K, s, inn, out) {
        K.wash("full", inn * (1 - out), function (g) {
          paint(K, g, "galaxy", 1.06, 0, -40);
          for (var i = 0; i < 18; i++) K.dab(g, K.spr("star", [235, 240, 255], 1), fr(i, 1) * K.W, fr(i, 2) * K.H, 22, 22, 0.5 + 0.5 * Math.sin(s / 190 + i * 2));
        }, inn < 1 ? 1 : cl(s / 900), false);
        K.g.save(); K.g.translate(0, -K.ps * (1 - ss(700, 1800, s))); SCENE.galaxy.moon(K, s, inn * ss(700, 1000, s)); K.g.restore();
      },
      front: function (K, s) {
        for (var i = 0; i < 11; i++) {
          var u = (s - 500 - i * 120) / 620; if (u <= 0 || u >= 1) continue;
          var x0 = K.px + (fr(i, 1) - 0.3) * K.W, y0 = -20, x1 = K.px + (i % 2 ? 1 : -1) * K.ps * 0.17, y1 = K.py + K.ps * 0.06, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, an = Math.atan2(y1 - y0, x1 - x0), al = Math.sin(Math.PI * u);
          K.dab(K.f, K.spr("streak", K.L.dust[i % 3], 0.6), x - Math.cos(an) * 40, y - Math.sin(an) * 40, 84, 8, al, an);
          K.dab(K.f, K.spr("star", K.L.dust[i % 3], 0.8), x, y, 38, 38, al);
        }
        K.dust(60, 1650, 2350, function (i) { var a = i * 2.4; return [K.px + Math.cos(a) * K.ps * 0.6, K.py + Math.sin(a) * K.ps * 0.55]; });
      },
      calm: function (K, a, al) {
        K.wash("high", al * (K.dark() ? 0.4 : 0.3), function (g) { paint(K, g, "galaxy", 1.06, Math.sin(a / 2600) * 6, -40); }, 1);
        SCENE.galaxy.moon(K, a, al * 0.85); motes(K, a, al, 8);
      }
    },
    /* 벚꽃잎이 감아 돌고 학이 내려왔다 날아감 */
    cherry: {
      petals: function (K, s, side, al) {
        var im = K.SC.petal(), g = side > 0 ? K.f : K.g, k = ss(250, 900, s) * ss(2500, 1950, s) * al;
        for (var i = 0; i < 64; i++) {
          var a = i * 0.83 + s / 330 + fr(i, 1), dz = Math.sin(a); if ((dz >= 0 ? 1 : -1) !== side) continue;
          var q = wrap(fr(i, 2) + s / 2600, 1), r = K.ps * (0.36 + 0.22 * fr(i, 3)), z = 9 + fr(i, 4) * 9;
          K.dab(g, im, K.px + Math.cos(a) * r, K.py + K.ps * (-0.55 + 1.05 * q) + dz * 16, z, z * 1.2, k * Math.sin(Math.PI * q), a * 2);
        }
      },
      back: function (K, s, inn, out) {
        K.wash("full", inn * (1 - out), function (g) { paint(K, g, "moon", 1.02, 0, 0); }, inn < 1 ? 1 : cl(s / 900), false);
        var u = cl((s - 300) / 2200), d = u < 0.5 ? 1 - ss(0, 0.5, u) : ss(0.5, 1, u);
        K.swim(K.g, K.img("crane"), K.px + (u < 0.5 ? 1 : -1) * (K.ps * 0.1 + K.W * 0.62 * d), K.py - K.ps * (0.34 + 0.75 * d), K.ps * 0.62, -1, inn * ss(0, 0.06, u) * ss(1, 0.92, u), s);
        SCENE.cherry.petals(K, s, -1, inn);
      },
      front: function (K, s, inn) {
        SCENE.cherry.petals(K, s, 1, inn);
        K.dust(50, 1650, 2350, function (i) { var a = i * 2.4; return [K.px + Math.cos(a) * K.ps * 0.55, K.py + Math.sin(a) * K.ps * 0.5]; });
      },
      calm: function (K, a, al) {
        K.wash("high", al * (K.dark() ? 0.36 : 0.28), function (g) { paint(K, g, "moon", 1.02, Math.sin(a / 2600) * 5, 0); }, 1);
        var im = K.SC.petal(), u = pass(a, 2600, 16000, 7000);
        for (var i = 0; i < 9; i++) { var q = wrap(a / (7000 + i * 600) + fr(i, 1), 1), z = 9 + fr(i, 3) * 6; K.dab(K.g, im, K.W * (0.1 + fr(i, 2) * 0.8) + Math.sin(a / 900 + i) * 18, K.py + K.ps * (-0.6 + 1.1 * q), z, z * 1.2, al * 0.8 * Math.sin(Math.PI * q), a / 900 + i); }
        if (u >= 0) K.swim(K.g, K.img("crane"), K.W * (-0.12 + 1.24 * u), K.py - K.ps * (0.36 + 0.06 * Math.sin(u * 5)), K.ps * 0.24, 1, 0.8 * al * edge(u), a);
      }
    }
  };

  var API = { LIST: LIST, SCENE: SCENE, SHORT: SHORT, GUARD: GUARD, FPS_MS: FPS_MS, has: has, play: play, makePath: makePath };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.WearFx = API;
})(this);
