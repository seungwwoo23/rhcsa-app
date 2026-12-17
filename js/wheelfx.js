/* 행운 룰렛 그림 (v34, 수채화). 판은 여기서 칠하고, 테두리·가운데 단추·바늘은 그림(wheel.frame|hub|pointer).
   판만 돌고 테두리(눈·리본·전구)와 바늘은 그대로 있음. 무엇이 나올지는 정하지 않음: app.js 가 이미 저장한 결과 칸에서 멈추기만 함.
   - 자리 값은 테두리 그림 폭의 절반을 1 로 본 비율: HOLE 구멍, RIM 나무 테두리 바깥, BULB 전구 (그림을 바꾸면 다시 잼)
   - slot(i): 옷 그림의 크기와 자리 (구멍 반지름을 1 로). 한 칸 걸러 안쪽 줄에 놓아서 서로 가리지 않고 크게 보임 */
(function (root) {
  "use strict";
  var HOLE = 0.6816, RIM = 0.849, BULB = 0.759, BULBS = 24, HUB = 0.245;
  function slot(i) { return i % 2 ? { size: 0.35, r: 0.425 } : { size: 0.47, r: 0.765 }; }
  /* n 칸 중 i 번째 칸이 바늘(맨 위)에 오는 각도. u 0~1 은 칸 안의 자리 (칸 선에서 20% 넘게 떨어짐) */
  function landing(n, i, u) { var seg = 360 / n; return 360 * 5 + 360 - (i + 0.5) * seg + (u - 0.5) * seg * 0.6; }
  /* 판이 deg 만큼 돌았을 때 바늘이 가리키는 칸 */
  function under(n, deg) { return Math.floor((((-deg) % 360) + 360) % 360 / (360 / n)) % n; }

  function rng(s) { return function () { s = s * 48271 % 2147483647; return s / 2147483647; }; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * k); }); }
  function css(c, a) { return "rgba(" + c.join() + "," + a + ")"; }
  var PAPER = [255, 250, 240], PEN = [92, 66, 46];

  /* 판 칠하기: 칸마다 옅은 등급 색 → 번진 얼룩 → 가장자리에 고인 물감 → 손으로 그은 듯한 펜 선 → 종이 결 */
  function paint(c, size, colors) {
    var g = c.getContext && c.getContext("2d"); c.width = c.height = size;
    if (!g) return c;
    var m = size / 2, R = m, n = colors.length, seg = 2 * Math.PI / n, k = size / 600, r = rng(7);
    function blob(x, y, q, col, a) { var d = g.createRadialGradient(x, y, 0, x, y, q); d.addColorStop(0, css(col, a)); d.addColorStop(0.7, css(col, a * 0.75)); d.addColorStop(1, css(col, 0)); g.fillStyle = d; g.fillRect(x - q, y - q, q * 2, q * 2); }
    function at(a, d) { return [m + Math.sin(a) * d, m - Math.cos(a) * d]; }
    g.save(); g.beginPath(); g.arc(m, m, R, 0, 7); g.clip();
    g.fillStyle = css(PAPER, 1); g.fillRect(0, 0, size, size);
    colors.forEach(function (h, i) {
      var col = rgb(h), a0 = i * seg, j, p;
      g.save(); g.beginPath(); g.moveTo(m, m); g.arc(m, m, R, a0 - Math.PI / 2, a0 + seg - Math.PI / 2); g.closePath(); g.clip();
      g.fillStyle = css(mix(col, PAPER, 0.56), 1); g.fillRect(0, 0, size, size);
      for (j = 0; j < 10; j++) { p = at(a0 + r() * seg, R * (0.25 + r() * 0.75)); blob(p[0], p[1], R * (0.06 + r() * 0.14), mix(col, PAPER, j % 2 ? 0.85 : 0.36), 0.5); }
      g.strokeStyle = css(mix(col, PAPER, 0.15), 0.16);
      [16, 9, 4].forEach(function (w) { g.lineWidth = w * k; g.beginPath(); g.moveTo(m, m); g.arc(m, m, R, a0 - Math.PI / 2, a0 + seg - Math.PI / 2); g.closePath(); g.stroke(); });
      g.restore();
    });
    colors.forEach(function (h, i) {   /* 옆 칸으로 살짝 번짐 */
      var p = at(i * seg + (r() - 0.5) * 0.04, R * (0.45 + r() * 0.5)); blob(p[0], p[1], R * 0.05, mix(rgb(h), PAPER, 0.45), 0.4);
    });
    g.lineCap = "round";
    colors.forEach(function (h, i) {
      var a = i * seg, p = at(a, R * 0.1), d;
      g.strokeStyle = css(PEN, 0.62); g.lineWidth = Math.max(0.8, 1.7 * k); g.beginPath(); g.moveTo(p[0], p[1]);
      for (d = 0.2; d <= 1.01; d += 0.1) { p = at(a + (r() - 0.5) * 0.009, R * d); g.lineTo(p[0], p[1]); }
      g.stroke();
    });
    var t = document.createElement("canvas"), q = t.getContext("2d"), x; t.width = t.height = 160;
    for (x = 0; x < 1800; x++) { q.fillStyle = r() < 0.5 ? "rgba(255,255,255," + r() * 0.16 + ")" : "rgba(90,70,50," + r() * 0.08 + ")"; q.fillRect(r() * 160, r() * 160, 0.8 + r() * 1.4, 0.8 + r()); }
    g.fillStyle = g.createPattern(t, "repeat"); g.fillRect(0, 0, size, size);
    g.restore();
    return c;
  }

  function el(tag, cls, st) { var e = document.createElement(tag); e.className = cls; if (st) e.setAttribute("style", st); return e; }
  /* 룰렛 하나. o: { rim: 나무 테두리 지름(px), colors, pic(id) → 그림 주소, icon(i, px) → 옷 그림(없으면 빈 판), had(i), lights } */
  function make(o) {
    var W = Math.round(o.rim / RIM), half = W / 2, R = half * HOLE, n = o.colors.length, dpr = Math.min(3, root.devicePixelRatio || 1);
    var box = el("div", "wheelbox", "width:" + W + "px;height:" + W + "px"), D = Math.round(R * 2 + 8);   /* 테두리 밑으로 4px 들어감 */
    var wheel = el("div", "wheel", "width:" + D + "px;height:" + D + "px"), labs = [];
    var c = paint(document.createElement("canvas"), Math.round(D * dpr), o.colors); c.className = "wpaint"; wheel.append(c);
    if (o.icon) o.colors.forEach(function (_, i) {
      var s = slot(i), l = el("span", "wlab" + (o.had(i) ? " had" : "") + (i % 2 ? " in" : ""), "--a:" + (i + 0.5) * 360 / n + "deg;--r:" + (s.r * R).toFixed(1) + "px");
      l.append(o.icon(i, Math.round(s.size * R))); wheel.append(l); labs.push(l);
    });
    function pic(id, cls, st) { var u = o.pic("wheel." + id); if (!u) return; var e = el("img", cls, st); e.src = u; e.alt = ""; box.append(e); }
    box.append(wheel, el("span", "wshade", "width:" + D + "px;height:" + D + "px"));
    var hub = Math.round(R * HUB * 2), ph = Math.round(half * 0.36);
    pic("hub", "whub", "width:" + hub + "px;height:" + hub + "px");
    pic("frame", "wframe");
    if (o.lights) for (var i = 0; i < BULBS; i++) if (i !== BULBS / 2) { var a = i * 2 * Math.PI / BULBS; box.append(el("i", "wbulb", "left:" + (50 + Math.sin(a) * BULB * 50).toFixed(2) + "%;top:" + (50 - Math.cos(a) * BULB * 50).toFixed(2) + "%;--d:" + (i * 1.6 / BULBS - 1.6).toFixed(2) + "s")); }
    pic("pointer", "wpin", "height:" + ph + "px;top:" + Math.round(half - R + R * 0.075 - ph) + "px");
    return { el: box, wheel: wheel, win: function (i) { box.classList.add("won"); if (labs[i]) labs[i].classList.add("win"); } };
  }

  /* 배경: 밤하늘에 천천히 내리는 눈과 작은 별 반짝임. 도는 동안 테두리 둘레에서 반짝이고, 멈추면 바늘 쪽에서 퍼짐 */
  function sky(host, box, rim) {
    var c = el("canvas", "wsky"), g = c.getContext && c.getContext("2d"), W = host.clientWidth || 360, H = host.clientHeight || 640, d = Math.min(2, root.devicePixelRatio || 1), ps = [], i, dead = false, mode = 0, last = 0;
    host.prepend(c);
    if (!g) return { spin: function () {}, stop: function () {} };
    c.width = W * d; c.height = H * d; g.scale(d, d);
    var b = box.getBoundingClientRect(), hb = host.getBoundingClientRect(), cx = b.left - hb.left + b.width / 2, cy = b.top - hb.top + b.height / 2, COL = ["#fff6d8", "#ffe39a", "#dcecff", "#ffffff"];
    for (i = 0; i < 46; i++) ps.push({ snow: 1, x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 2.4, v: 10 + Math.random() * 18, p: Math.random() * 6, a: 0.25 + Math.random() * 0.45 });
    for (i = 0; i < 22; i++) ps.push({ tw: 1, x: Math.random() * W, y: Math.random() * H, s: 2 + Math.random() * 4, p: Math.random() * 6, c: COL[i % 4] });
    function spark(a, r, v, s) { ps.push({ x: cx + Math.sin(a) * r, y: cy - Math.cos(a) * r, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, s: s, t: 0, l: 0.6 + Math.random() * 0.6, c: COL[Math.random() * 4 | 0] }); }
    function star(x, y, s, a, col) { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); for (var k = 0; k < 8; k++) { var q = k * Math.PI / 4, z = k % 2 ? s * 0.28 : s; g.lineTo(x + Math.sin(q) * z, y - Math.cos(q) * z); } g.fill(); }
    function frame(t) {
      if (dead || !c.isConnected) return;
      var dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
      g.clearRect(0, 0, W, H);
      if (mode === 1 && Math.random() < 0.5) spark(Math.random() * 6.28, rim / 2, 14 + Math.random() * 24, 3 + Math.random() * 4);
      ps = ps.filter(function (p) {
        if (p.snow) { p.y += p.v * dt; if (p.y > H + 4) { p.y = -4; p.x = Math.random() * W; } g.globalAlpha = p.a; g.fillStyle = "#fff"; g.beginPath(); g.arc(p.x + Math.sin(t / 900 + p.p) * 5, p.y, p.s, 0, 7); g.fill(); return true; }
        if (p.tw) { star(p.x, p.y, p.s, 0.15 + 0.6 * Math.pow(Math.max(0, Math.sin(t / 700 + p.p)), 3), p.c); return true; }
        p.t += dt; if (p.t > p.l) return false;
        p.x += p.vx * dt; p.y += p.vy * dt; star(p.x, p.y, p.s, Math.sin(Math.PI * p.t / p.l), p.c); return true;
      });
      g.globalAlpha = 1; requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { spin: function () { mode = 1; }, stop: function () { mode = 0; for (var j = 0; j < 34; j++) spark((Math.random() - 0.5) * 1.5, rim / 2 * (0.72 + Math.random() * 0.3), 30 + Math.random() * 60, 4 + Math.random() * 6); }, end: function () { dead = true; } };
  }

  var WheelFx = { HOLE: HOLE, RIM: RIM, BULB: BULB, slot: slot, landing: landing, under: under, make: make, sky: sky };
  if (typeof module !== "undefined" && module.exports) module.exports = WheelFx;
  else root.WheelFx = WheelFx;
})(typeof window !== "undefined" ? window : this);
