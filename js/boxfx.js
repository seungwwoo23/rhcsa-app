/* 상자 열기 연출 (v28): <canvas> 한 장 + 작은 입자 엔진. 라이브러리·다운로드 없음.
   흐름: 상자가 톡 튀어나와 통통거리며 기다림 → 한 번 누름 → 빛이 일반 색에서 실제 등급까지 한 단계씩 오름 → 열림 → 옷 → 결과 글
         전설은 그다음 어두워지고, 옷마다 다른 장면(js/boxscenes.js) → 그림자 → 빛과 함께 공개
   - 시간표는 plan(kind, tier, dup, scene) 한 곳. 누른 순간이 0. 단계 시간은 어느 등급이든 똑같아서 미리 짐작할 수 없음.
   - 기다리는 동안 엔진은 등급을 모름 (go 로 받음). 결과 뽑기와 저장은 app.js 가 누르는 순간에 함.
   - 빛은 모두 미리 만든 그림(sprite)을 'lighter' 로 겹침. shadowBlur·filter 는 느려서 안 씀.
   - 안전: 화면 전체 번쩍임은 최대 FLASH_MAX, 1초에 밝아지는 일은 3번까지(plan 의 pulses), 서서히 밝아짐. 동작 줄이기면 app.js 가 아예 안 부름. */
(function (root) {
  "use strict";

  /* ───── 시간표와 세기 ───── */
  var FLASH_MAX = 0.5, MAX_P = 350, SKIP_AFTER = 400, SCENE_GUARD = 300, SLOW_MS = 24, SLOW_N = 20;
  /* 누르기: POP 튀어나오는 시간, PRESS 눌리는 시간. 단계: STEP[i] 는 i 번째 등급 빛에 머무는 시간, LV 는 그때 세기 */
  var POP = 360, PRESS = 120, STEP = [340, 360, 400, 460, 540], LV = [0.44, 0.56, 0.7, 0.85, 1], SIL = 500, CAROL = 1700;   /* CAROL: 크리스마스 선물은 첫 단계 전에 캐럴이 흐르는 시간 (등급과 상관없이 같음) */
  var SC = root.BoxScenes || (typeof require === "function" ? require("./boxscenes.js") : null);
  /* 상자 그림(512 칸)에서 잰 자리. rim 은 닫힌 상자의 뚜껑과 몸통 사이 틈(왼쪽 → 앞 모서리 → 오른쪽), mouth 는 열린 입구의 [가운데 x, y, 너비, 기울기], col 은 빛기둥 폭.
     그림을 바꾸면 여기만 다시 재면 됨. rate 는 모여드는 빛의 수, bg 바탕 어둡기. 시간은 상자 종류와 상관없음 */
  var KINDS = {
    normal: { bg: 0.9, pal: ["#d3ebf8", "#86c0e4", "#ffffff"], curl: [250, 248, 242], bits: ["flake", "flake", "curl"], rim: [[86, 290], [264, 344], [426, 290]], mouth: [257, 297, 296, 0], col: 150, rate: 30 },
    gold: { bg: 0.92, pal: ["#ffe6a3", "#f3b74a", "#fff6dc"], curl: [222, 62, 58], bits: ["star5", "star5", "curl", "bell"], rim: [[86, 292], [262, 345], [426, 292]], mouth: [257, 296, 296, 0], col: 150, rate: 40 },
    hidden: { bg: 0.94, pal: ["#dccbf7", "#a98ae0", "#fff1c9"], curl: [214, 220, 234], bits: ["star5", "moon", "flake", "curl"], rim: [[90, 291], [261, 347], [422, 291]], mouth: [257, 297, 290, 0], col: 150, rate: 34 },
    gift: { bg: 0.9, pal: ["#ffb3a8", "#e2574f", "#ffffff"], curl: [74, 158, 92], bits: ["flake", "flake", "curl", "berry"], rim: [[86, 292], [262, 345], [426, 292]], mouth: [257, 297, 296, 0], col: 150, rate: 48 },
    bok: { bg: 0.9, pal: ["#ffc9d6", "#e0335e", "#fff3c4"], curl: [240, 190, 60], bits: ["star5", "curl", "star5"], rim: [[152, 205], [256, 222], [358, 205]], mouth: [256, 160, 250, 0], col: 140, rate: 40 },
    none: { bg: 0.9, pal: ["#dfe8f5", "#9fb4d0", "#ffffff"], curl: [255, 214, 140], bits: ["star5", "curl"], rim: [], mouth: [256, 306, 300, 0], col: 190, rate: 90 }
  };
  /* sparks 빛가루·stars 반짝임·bits 눈송이와 별과 리본 조각·embers 떠오르는 빛, 터질 때 입자 수, rings 퍼지는 고리 수, flash 번쩍임, ray 터질 때/결과 화면 빛살 세기, drift 결과 화면에 초당 떠다니는 수, end 옷이 떠올라 글이 나올 때까지 */
  var TIERS = {
    common: { pal: ["#e6f0fc", "#93b4de", "#ffffff"], sparks: 26, stars: 12, bits: 10, embers: 8, rings: 1, flash: 0.24, ray: [0.7, 0.26], drift: 2.5, end: 360 },
    adv: { pal: ["#9bf5b0", "#2fbf5b", "#f0fff3"], sparks: 40, stars: 15, bits: 16, embers: 12, rings: 1, flash: 0.27, ray: [0.8, 0.42], drift: 4, end: 420 },
    rare: { pal: ["#8fd0ff", "#2f7dff", "#eef8ff"], sparks: 56, stars: 20, bits: 24, embers: 16, rings: 1, flash: 0.34, ray: [0.9, 0.55], drift: 6, end: 520 },
    hero: { pal: ["#d3a6ff", "#8f3ff0", "#fbf0ff"], sparks: 78, stars: 26, bits: 40, embers: 22, rings: 2, flash: 0.42, ray: [1, 0.72], drift: 9, hush: 240, beam: 1, end: 820 },
    legend: { pal: ["#ffdc73", "#ff9d1c", "#fffbe6"], sparks: 110, stars: 34, bits: 54, embers: 40, rings: 3, flash: FLASH_MAX, ray: [1, 0.85], drift: 20, dark: 350, pillar: 1, end: 660 }
  };
  var ORDER = Object.keys(TIERS);
  function plan(kind, tier, dup, scene) {
    var T = TIERS[tier] || TIERS.common, big = !!T.pillar && !dup, box = kind !== "none" && !!KINDS[kind], ti = Math.max(0, ORDER.indexOf(tier)), i, at;
    var sc = big && scene && SC && SC.has(scene) ? SC.LIST[scene] : null, p = { kind: kind, tier: tier, dup: !!dup, box: box, ti: ti, scene: sc ? scene : null, land: box ? PRESS : 0, steps: [] };
    if (box) { for (i = 0, at = PRESS + (kind === "gift" ? CAROL : kind === "bok" ? CAROL + 1000 : 0); i <= ti; i++) { p.steps.push(Math.round(at)); at += STEP[i] * (dup ? 0.5 : 1); } p.charge = Math.round(at); }
    else { p.steps.push(0); p.charge = big ? 1050 : Math.round(420 * (dup ? 0.7 : 1)); }
    p.dark = big ? (sc ? 260 : T.dark) : 0;
    p.sceneAt = sc ? p.charge + p.dark : 0; p.sceneEnd = sc ? p.sceneAt + sc.ms : 0;
    /* 전설은 열리기 전에 거의 캄캄해지고, 영웅은 잠깐 숨을 멈춤 */
    p.burst = sc ? p.sceneEnd + SIL : p.charge + (big ? p.dark : box && !dup ? T.hush || 0 : 0);
    p.reveal = sc ? p.sceneAt : p.burst + (big ? 500 : 90);
    p.total = Math.round(sc ? p.burst + 620 : p.reveal + T.end * (dup ? 0.7 : 1));
    p.flash = dup ? 0.12 : T.flash;
    p.pulses = dup ? [p.burst] : (box ? p.steps : []).concat(sc ? sc.shots.map(function (s) { return p.sceneAt + s; }) : [], [p.burst]);
    p.mul = dup ? 0.35 : 1; p.rings = dup ? 0 : T.rings; p.pillar = big; p.beam = !dup && box && !!T.beam;
    p.ray = dup ? [0.3, 0.12] : T.ray; p.drift = dup ? 1.5 : T.drift;
    return p;
  }

  /* ───── 곡선 ───── */
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(a, b, x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function outCubic(x) { x = 1 - cl(x); return 1 - x * x * x; }
  function outExpo(x) { return x >= 1 ? 1 : 1 - Math.pow(2, -10 * cl(x)); }
  function outBack(x, k) { x = cl(x) - 1; k = k == null ? 1.7 : k; return 1 + (k + 1) * x * x * x + k * x * x; }
  function bump(x) { return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) * (1 - x * 0.4); }
  /* 감쇠 용수철: 0 초에 1, 흔들리며 0 으로 (t 초) */
  function spring(t, f, d) { return t < 0 ? 0 : Math.exp(-t * d) * Math.cos(t * f); }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function hue(h) { function f(n) { var k = (n + h * 12) % 12; return Math.round(255 * (0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); } return [f(0), f(8), f(4)]; }
  function css(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ───── 빛 그림 (픽셀로 한 번 만들어 두고 계속 씀) ─────
     밝은 속은 흰색, 가장자리는 색 → 단색 동그라미처럼 보이지 않게 */
  function cv(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  var MAPS = {}, SPR = {};
  function map(id, w, h, fn) {
    if (MAPS[id]) return MAPS[id];
    var d = new Float32Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) d[y * w + x] = cl(fn((x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1, (x + 0.5) / w, (y + 0.5) / h));
    return MAPS[id] = { w: w, h: h, d: d };
  }
  /* 부드러운 잡음: 안개·빛기둥 결에 씀 */
  function noise(seed) {
    var r = rng(seed), g = []; for (var i = 0; i < 1024; i++) g.push(r());
    function at(x, y) { return g[((x & 31) + (y & 31) * 32)]; }
    return function (x, y) { var a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v; };
  }
  function fbm(n, x, y) { return n(x, y) * 0.55 + n(x * 2.1, y * 2.1) * 0.28 + n(x * 4.3, y * 4.3) * 0.17; }
  function rayMap(id, seed, count) {
    if (MAPS[id]) return MAPS[id];
    var r = rng(seed), rays = [];
    for (var i = 0; i < count; i++) rays.push([(i + (r() - 0.5) * 0.9) / count * Math.PI * 2, 0.018 + Math.pow(r(), 2) * 0.12, 0.28 + r() * 0.72, 0.5 + r() * 0.5]);
    return map(id, 360, 360, function (x, y) {
      var d = Math.sqrt(x * x + y * y), a = Math.atan2(y, x), v = 0;
      if (d >= 1) return 0;
      for (var k = 0; k < count; k++) {
        var q = rays[k], da = Math.abs(a - q[0]); if (da > Math.PI) da = Math.PI * 2 - da; if (da > Math.PI) da = Math.PI * 2 - da;
        if (da > q[1] * 3 || d > q[3]) continue;
        var f = 1 - d / q[3]; v += Math.exp(-da * da / (q[1] * q[1])) * q[2] * f * Math.sqrt(f);
      }
      return v * 0.95 * ss(0, 0.12, d);
    });
  }
  function getMap(t) {
    if (MAPS[t]) return MAPS[t];
    var n;
    switch (t) {
      case "glow": return map(t, 96, 96, function (x, y) { var d = 1 - Math.sqrt(x * x + y * y); return d <= 0 ? 0 : d * d * d * 0.75 + Math.pow(d, 9) * 0.6; });
      case "haze": return map(t, 96, 96, function (x, y) { var d = 1 - Math.sqrt(x * x + y * y); return d <= 0 ? 0 : d * d * (3 - 2 * d) * 0.6; });
      case "star": return map(t, 112, 112, function (x, y) { var ax = Math.abs(x), ay = Math.abs(y), d = Math.sqrt(x * x + y * y), e = cl(1 - d); return (Math.exp(-ay * 46 * (0.4 + ax)) * Math.pow(cl(1 - ax), 2.2) + Math.exp(-ax * 46 * (0.4 + ay)) * Math.pow(cl(1 - ay), 2.2)) * 0.95 + Math.exp(-d * 13) * 0.9 + e * e * e * 0.12; });
      case "streak": return map(t, 128, 24, function (x, y, u) { var w = 0.12 + 0.5 * u; return Math.exp(-y * y / (w * w) * 3.2) * Math.pow(u, 1.7) * ss(1, 0.9, u) * 1.15; });
      case "wedge": return map(t, 200, 64, function (x, y, u) { var w = 0.07 + 0.7 * u; return Math.exp(-y * y / (w * w) * 2.6) * Math.pow(1 - u, 1.5) * ss(0, 0.03, u); });
      case "ring": n = noise(5); return map(t, 256, 256, function (x, y) { var d = Math.sqrt(x * x + y * y), a = Math.atan2(y, x); if (d > 1) return 0; var e = 0.92, f = n(9 + Math.cos(a) * 5, 9 + Math.sin(a) * 5), k = d < e ? Math.exp(-(e - d) * 34) * 0.9 + Math.exp(-(e - d) * 7) * 0.3 * f : Math.exp(-(d - e) * 75); return k * (0.3 + 0.95 * f); });
      case "cloud": n = noise(11); return map(t, 160, 160, function (x, y) { var d = cl(1 - Math.sqrt(x * x + y * y)); return d * d * (3 - 2 * d) * ss(0.25, 0.85, fbm(n, x * 3 + 8, y * 3 + 8)); });
      case "pillar": n = noise(23); return map(t, 128, 256, function (x, y, u, v) { var c = Math.exp(-x * x * 26) * 0.9, s = Math.exp(-x * x * 5) * Math.pow(n(u * 16, 3), 2) * 1.1; return c + s * (0.65 + 0.35 * n(u * 9, Math.sin(v * Math.PI * 2) * 2 + 8)) + Math.exp(-x * x * 5) * 0.12; });
      case "rayA": return rayMap(t, 7, 17);
      case "rayB": return rayMap(t, 91, 11);
    }
  }
  /* 색 입힌 그림. tone "rainbow" 는 각도에 따라 색이 바뀜 (히든) */
  function spr(t, c, hot) {
    var rb = c === "rainbow", q = rb ? "r" : [c[0] >> 3, c[1] >> 3, c[2] >> 3].join(), key;
    if (hot == null) hot = 1;
    key = t + "|" + q + "|" + hot; if (SPR[key]) return SPR[key];
    var m = getMap(t), o = cv(m.w, m.h), g = o.getContext("2d"), im = g.createImageData(m.w, m.h), p = im.data, H = hot;
    for (var i = 0, n = m.w * m.h; i < n; i++) {
      var v = m.d[i]; if (v <= 0.002) continue;
      var k = v * v * H, b = c;
      if (rb) { var x = (i % m.w) / m.w - 0.5, y = (i / m.w | 0) / m.h - 0.5; b = hue((Math.atan2(y, x) / Math.PI / 2 + 1 + Math.sqrt(x * x + y * y) * 0.5) % 1); }
      p[i * 4] = b[0] + (255 - b[0]) * k; p[i * 4 + 1] = b[1] + (255 - b[1]) * k; p[i * 4 + 2] = b[2] + (255 - b[2]) * k; p[i * 4 + 3] = v * 255;
    }
    g.putImageData(im, 0, 0);
    return SPR[key] = o;
  }
  /* 선물 상자에서 나오는 조각들: 수채화 스티커처럼 둥글고 부드럽게. flake 눈송이, star5 둥근 별, moon 초승달, curl 꼬불꼬불한 리본, bell 금방울, berry 빨간 열매 */
  function bitSpr(k, c) {
    var key = k + "|" + c.map(function (v) { return v >> 4; }); if (SPR[key]) return SPR[key];
    var o = cv(64, 64), g = o.getContext("2d"), W = [255, 255, 255], i, hi = css(mix(c, W, 0.75), 1), md = css(mix(c, W, 0.3), 1), ink = css(mix(c, [70, 60, 90], 0.45), 0.75);
    g.lineCap = g.lineJoin = "round";
    if (k === "flake") {
      g.translate(32, 32);
      [[7, css(mix(c, W, 0.2), 0.45)], [3.4, css(mix(c, W, 0.88), 1)]].forEach(function (s) { g.lineWidth = s[0]; g.strokeStyle = s[1]; for (i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -25); g.moveTo(-7, -21); g.lineTo(0, -14); g.lineTo(7, -21); g.stroke(); g.restore(); } });
    } else if (k === "star5") {
      var q = g.createLinearGradient(14, 8, 48, 56); q.addColorStop(0, hi); q.addColorStop(1, md); star(g, 32, 34, 23, 12, 5); g.lineWidth = 11; g.strokeStyle = ink; g.stroke(); g.lineWidth = 7; g.strokeStyle = g.fillStyle = q; g.stroke(); g.fill();
      g.fillStyle = "rgba(255,255,255,.7)"; g.beginPath(); g.ellipse(25, 27, 5, 3, -0.7, 0, 7); g.fill();
    } else if (k === "moon") {
      g.beginPath(); g.arc(30, 32, 23, 0.9, 5.4); g.quadraticCurveTo(22, 30, 30 + 23 * Math.cos(0.9), 32 + 23 * Math.sin(0.9)); g.closePath(); g.lineWidth = 5; g.strokeStyle = ink; g.stroke(); g.lineWidth = 1.5; g.fillStyle = hi; g.fill();
    } else if (k === "berry") {
      g.fillStyle = "#4a9e5c"; g.strokeStyle = "#2c5c3a"; g.lineWidth = 2.5; [[16, 18, 0.7], [48, 18, -0.7]].forEach(function (p) { g.save(); g.translate(p[0], p[1]); g.rotate(p[2]); g.beginPath(); g.ellipse(0, 0, 15, 8, 0, 0, 7); g.fill(); g.stroke(); g.restore(); });
      [[22, 34], [42, 34], [32, 49]].forEach(function (p) { var q = g.createRadialGradient(p[0] - 4, p[1] - 4, 1, p[0], p[1], 12); q.addColorStop(0, "#ffc2b8"); q.addColorStop(0.35, "#e8463f"); q.addColorStop(1, "#a81f26"); g.fillStyle = q; g.strokeStyle = "#7c1a20"; g.beginPath(); g.arc(p[0], p[1], 11, 0, 7); g.fill(); g.stroke(); });
    } else if (k === "bell") {
      g.fillStyle = ink; g.beginPath(); g.arc(32, 35, 23, 0, 7); g.fill(); var b = g.createRadialGradient(24, 26, 2, 32, 35, 24); b.addColorStop(0, "#fff8dc"); b.addColorStop(0.4, "#ffd873"); b.addColorStop(1, "#d99a2b"); g.fillStyle = b; g.beginPath(); g.arc(32, 35, 20, 0, 7); g.fill();
      g.strokeStyle = "#8a5a1c"; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 37); g.quadraticCurveTo(32, 44, 50, 37); g.moveTo(32, 42); g.lineTo(32, 51); g.stroke(); g.strokeStyle = "#d99a2b"; g.lineWidth = 4; g.beginPath(); g.arc(32, 11, 5, 0, 7); g.stroke();
    } else {
      [[12, ink], [8.5, md], [3, hi]].forEach(function (s, n) { g.lineWidth = s[0]; g.strokeStyle = s[1]; g.beginPath(); g.moveTo(12, 8 + (n === 2 ? -1 : 0)); g.bezierCurveTo(58, 10, 52, 28, 30, 30); g.bezierCurveTo(6, 33, 8, 52, 52, 56); g.stroke(); });
    }
    return SPR[key] = o;
  }
  function featherSpr() {
    if (SPR.feather) return SPR.feather;
    var o = cv(48, 112), g = o.getContext("2d"), q = g.createLinearGradient(0, 4, 0, 108);
    q.addColorStop(0, "#fffbe0"); q.addColorStop(0.45, "#ffd45c"); q.addColorStop(1, "#e88a0c");
    g.fillStyle = q; g.beginPath(); g.moveTo(26, 4); g.bezierCurveTo(50, 28, 44, 72, 25, 92); g.bezierCurveTo(2, 74, 4, 30, 26, 4); g.fill();
    g.globalCompositeOperation = "destination-out"; g.lineWidth = 1.6;
    for (var i = 0; i < 9; i++) { var y = 24 + i * 7.5, s = i % 2 ? 1 : -1; g.beginPath(); g.moveTo(25 + s * 4, y); g.lineTo(25 + s * 26, y - 13 + i); g.stroke(); }
    g.globalCompositeOperation = "source-over"; g.strokeStyle = "#fff6cf"; g.lineWidth = 2; g.beginPath(); g.moveTo(26, 8); g.quadraticCurveTo(29, 54, 22, 110); g.stroke();
    return SPR.feather = o;
  }
  function star(g, x, y, R, r, n) { g.beginPath(); for (var i = 0; i < n * 2; i++) { var a = i * Math.PI / n - Math.PI / 2, q = i % 2 ? r : R; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
  /* 히든 상자 밑의 별 고리: 가는 동그라미 하나에 크고 작은 별 */
  function runeSpr() {
    if (SPR.rune) return SPR.rune;
    var o = cv(512, 512), g = o.getContext("2d"), i;
    g.translate(256, 256); g.strokeStyle = g.fillStyle = "#e8d4ff"; g.lineJoin = "round"; g.lineWidth = 3; g.globalAlpha = 0.6; g.beginPath(); g.arc(0, 0, 216, 0, 7); g.stroke(); g.globalAlpha = 1;
    for (i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8); if (i % 2) { g.beginPath(); g.arc(0, -216, 7, 0, 7); } else star(g, 0, -216, 24, 12, 5); g.lineWidth = 6; g.stroke(); g.fill(); g.restore(); }
    return SPR.rune = o;
  }
  /* 그림을 한 가지 색 실루엣으로. size 를 작게 주면 늘여 그릴 때 저절로 흐려져 후광이 됨 */
  function tintOf(src, c, w, h) { var o = cv(w, h), g = o.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h); g.globalCompositeOperation = "source-in"; g.fillStyle = css(c, 1); g.fillRect(0, 0, w, h); return o; }
  function auraOf(src, c) { var a = tintOf(src, c, 40, 40), o = cv(56, 56), g = o.getContext("2d"); g.globalAlpha = 0.16; for (var i = 0; i < 12; i++) { var t = i * Math.PI / 6; g.drawImage(a, 8 + Math.cos(t) * 2.6, 8 + Math.sin(t) * 2.6); } return o; }

  /* ───── 대신 쓰는 상자 그림 (512 칸, 바닥 y 492). 진짜 그림 box.<종류>.webp 가 생기면 안 씀 ───── */
  var INK = "#1b2338", LOOK = {
    normal: { gift: 1, a: "#5aa9ff", b: "#1f66d6", hi: "#a9d6ff", r: "#ffffff", r2: "#c9dcf2" },
    gift: { gift: 1, a: "#ef4b4b", b: "#a3161f", hi: "#ff9c93", r: "#3fb964", r2: "#1d7a3c", snow: 1 },
    bok: { gift: 1, a: "#e0335e", b: "#9c1238", hi: "#ff9db4", r: "#f4c542", r2: "#b88a12" },
    gold: { a: "#ffcf3f", b: "#c97a06", hi: "#fff2b0", r: "#8d4a12", r2: "#5c2c08", gem: "#e0344b" },
    hidden: { a: "#6b3fd6", b: "#2c1470", hi: "#b79bff", r: "#cfe9ff", r2: "#7fa9d8", gem: "#5ff0ff" }
  };
  var DRAWN = {};
  function drawnBox(kind, open) {
    var key = kind + (open ? ".open" : ""); if (DRAWN[key]) return DRAWN[key];
    var o = cv(512, 512), g = o.getContext("2d"), L = LOOK[kind] || LOOK.normal;
    g.lineJoin = g.lineCap = "round";
    function lg(x0, y0, x1, y1, st) { var q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(function (s, i) { q.addColorStop(i / (st.length - 1), s); }); return q; }
    function poly(p, r) { g.beginPath(); var n = p.length; for (var i = 0; i < n; i++) { var a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) g.moveTo(m[0], m[1]); else g.lineTo(m[0], m[1]); g.arcTo(b[0], b[1], (b[0] + p[(i + 2) % n][0]) / 2, (b[1] + p[(i + 2) % n][1]) / 2, r); } g.closePath(); }
    function paint(fill, w) { g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = w || 6; g.stroke(); }
    function clip(fn, draw) { g.save(); fn(); g.clip(); draw(); g.restore(); }
    function giftLid() {
      var side = function () { poly([[74, 214], [438, 214], [432, 286], [80, 286]], 12); }, top = function () { poly([[84, 216], [132, 166], [380, 166], [428, 216]], 8); };
      top(); paint(lg(84, 166, 428, 216, [L.hi, L.a])); clip(top, function () { g.fillStyle = L.r; g.beginPath(); g.moveTo(222, 220); g.lineTo(236, 162); g.lineTo(276, 162); g.lineTo(290, 220); g.fill(); });
      side(); paint(lg(74, 0, 438, 0, [L.hi, L.a, L.a, L.b])); clip(side, function () { g.fillStyle = lg(222, 0, 290, 0, [L.r, L.r, L.r2]); g.fillRect(220, 210, 72, 80); g.fillStyle = "rgba(255,255,255,.4)"; g.fillRect(74, 214, 364, 9); g.fillStyle = "rgba(10,16,40,.18)"; g.fillRect(74, 270, 364, 16); });
      if (L.snow) { g.fillStyle = "#fff"; g.strokeStyle = "#b9cfe6"; g.lineWidth = 3; g.beginPath(); g.moveTo(88, 214); g.quadraticCurveTo(110, 160, 150, 168); g.quadraticCurveTo(190, 152, 214, 176); g.quadraticCurveTo(222, 206, 196, 208); g.quadraticCurveTo(186, 238, 168, 212); g.quadraticCurveTo(150, 246, 130, 214); g.quadraticCurveTo(108, 232, 88, 214); g.fill(); g.stroke(); }
      /* 리본 */
      [-1, 1].forEach(function (s) { g.save(); g.translate(256, 170); g.scale(s, 1); g.beginPath(); g.moveTo(4, 2); g.bezierCurveTo(30, -92, 128, -86, 112, -26); g.bezierCurveTo(104, 6, 50, 12, 4, 2); paint(lg(0, -80, 110, 0, [L.r, L.r, L.r2])); g.beginPath(); g.moveTo(16, -6); g.bezierCurveTo(40, -54, 90, -56, 86, -28); g.bezierCurveTo(78, -8, 44, -4, 16, -6); g.fillStyle = "rgba(10,16,40,.3)"; g.fill(); g.restore(); });
      poly([[230, 144], [282, 144], [286, 190], [226, 190]], 14); paint(lg(228, 144, 286, 190, [L.r, L.r2]));
    }
    function chestLid(inside) {
      var f = function () { g.beginPath(); g.moveTo(72, 300); g.lineTo(72, 236); g.bezierCurveTo(76, 140, 168, 128, 256, 128); g.bezierCurveTo(344, 128, 436, 140, 440, 236); g.lineTo(440, 300); g.closePath(); };
      f(); paint(inside ? lg(0, 130, 0, 300, [L.b, INK]) : lg(72, 128, 440, 300, [L.hi, L.a, L.a, L.b]), 7);
      clip(f, function () {
        if (inside) { g.strokeStyle = L.a; g.lineWidth = 30; f(); g.stroke(); g.strokeStyle = L.hi; g.lineWidth = 8; f(); g.stroke(); return; }
        g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(190, 168, 110, 18, -0.16, 0, 7); g.fill();
        g.fillStyle = "rgba(20,10,40,.2)"; g.fillRect(72, 262, 368, 40);
        [112, 358].forEach(function (x) { g.fillStyle = lg(x, 0, x + 42, 0, [L.r, L.r, L.r2]); g.fillRect(x, 120, 42, 190); g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(x, 118, 42, 200); [172, 220, 268].forEach(function (y) { g.fillStyle = L.hi; g.beginPath(); g.arc(x + 21, y, 5.5, 0, 7); g.fill(); g.lineWidth = 2; g.stroke(); }); });
      });
      if (!inside) { poly([[64, 276], [448, 276], [446, 310], [66, 310]], 10); paint(lg(64, 0, 448, 0, [L.hi, L.a, L.b])); }
    }
    function body() {
      var y = L.gift ? 280 : 304, f = function () { poly([[88, y], [424, y], [408, 490], [104, 490]], 16); };
      f(); paint(lg(88, y, 424, 490, L.gift ? [L.a, L.a, L.b] : [L.hi, L.a, L.b, L.b]), 7);
      clip(f, function () {
        if (L.gift) {
          g.fillStyle = "rgba(255,255,255,.22)"; [[138, 340], [190, 420], [126, 450], [346, 346], [394, 410], [336, 452]].forEach(function (p, i) { star(g, p[0], p[1], i % 2 ? 15 : 20, i % 2 ? 5 : 7, 6); g.fill(); });
          g.fillStyle = lg(226, 0, 286, 0, [L.r, L.r, L.r2]); g.fillRect(226, 270, 60, 230); g.strokeStyle = "rgba(20,30,60,.35)"; g.lineWidth = 3; g.strokeRect(226, 262, 60, 240);
          g.fillStyle = lg(0, 280, 0, 322, ["rgba(8,14,40,.45)", "rgba(8,14,40,0)"]); g.fillRect(80, 280, 350, 44);
        } else {
          g.strokeStyle = "rgba(30,10,40,.28)"; g.lineWidth = 4; [366, 428].forEach(function (yy) { g.beginPath(); g.moveTo(80, yy); g.lineTo(430, yy); g.stroke(); });
          [118, 354].forEach(function (x) { g.fillStyle = lg(x, 0, x + 40, 0, [L.r, L.r, L.r2]); g.fillRect(x, 296, 40, 200); g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(x, 290, 40, 210); [340, 396, 452].forEach(function (yy) { g.fillStyle = L.hi; g.beginPath(); g.arc(x + 20, yy, 5.5, 0, 7); g.fill(); g.lineWidth = 2; g.stroke(); }); });
          g.fillStyle = lg(0, 304, 0, 344, ["rgba(12,6,30,.5)", "rgba(12,6,30,0)"]); g.fillRect(80, 300, 350, 44);
        }
        g.fillStyle = lg(0, 440, 0, 490, ["rgba(8,10,30,0)", "rgba(8,10,30,.38)"]); g.fillRect(80, 440, 350, 54);
      });
    }
    function lock() {
      poly([[220, 272], [292, 272], [286, 358], [256, 376], [226, 358]], 12); paint(lg(220, 272, 292, 376, [L.r === "#cfe9ff" ? "#ffffff" : "#fff2b0", L.r === "#cfe9ff" ? "#a9c8ee" : "#e8a318"]), 6);
      g.beginPath(); g.moveTo(256, 290); g.lineTo(278, 316); g.lineTo(256, 350); g.lineTo(234, 316); g.closePath(); paint(lg(234, 290, 278, 350, ["#ffffff", L.gem, L.gem]), 4);
      g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.moveTo(254, 296); g.lineTo(240, 315); g.lineTo(252, 316); g.fill();
    }
    if (open) {
      if (L.gift) { body(); g.save(); g.translate(118, -42); g.rotate(0.42); g.scale(0.8, 0.8); giftLid(); g.restore();
        poly([[88, 272], [128, 246], [384, 246], [424, 272], [384, 304], [128, 304]], 8); paint(lg(0, 246, 0, 304, [INK, L.b]), 6); }
      else { g.save(); g.translate(0, -34); chestLid(true); g.restore(); body(); poly([[84, 300], [122, 268], [390, 268], [428, 300], [400, 322], [112, 322]], 8); paint(lg(0, 268, 0, 322, [INK, L.b]), 6); poly([[84, 298], [428, 298], [426, 324], [86, 324]], 8); paint(lg(64, 0, 448, 0, [L.hi, L.a, L.b])); }
    } else if (L.gift) { body(); giftLid(); }
    else { body(); chestLid(false); lock(); }
    return DRAWN[key] = o;
  }

  /* ───── 엔진 ─────
     opt: { host, kind, tier, dup, scene 전설 장면(옷 id), pic 옷 그림 주소, emoji, closed·open 상자 그림 주소(없으면 대신 그림), art(이름) 장면 그림 주소,
            wait 참이면 상자가 통통거리며 기다리고 go({tier, dup, pic, emoji, scene}) 에서 시작,
            onReveal() → 옷이 놓일 자리 요소, onDone(), sound: Sfx, seed, manual(검사용: advance 로 직접 진행) }
     2D 캔버스를 못 쓰면 null → app.js 가 연출 없이 결과를 보여 줌 */
  function play(opt) {
    var host = opt.host, c = cv(1, 1), g = c.getContext && c.getContext("2d");
    if (!g) return null;
    c.className = "boxfx"; c.setAttribute("aria-hidden", "true"); host.prepend(c);
    var P = null, K = KINDS[opt.kind] || KINDS.none, T = null, tp = null, LP = null;   /* P·T·tp 는 누른 뒤(go)에만 있음. LP: 단계마다 쓸 색 */
    var rnd = rng(opt.seed || (Math.random() * 1e9 | 0)), kp = K.pal.map(rgb), WHITE = [255, 255, 255], TP = ORDER.map(function (k) { return TIERS[k].pal.map(rgb); });
    var wt = 0, hold = 0, pressK = 0, pressed = false, off0 = 0, jobs = [], arts = {}, dsil = null;
    var W = 0, H = 0, dpr = 1, cx = 0, B = 0, F = 0, my = 0, prize = null, dead = false, raf = 0, last = 0, t = 0;
    var ps = [], q = 1, done = {}, shake = 0, shakeT = 0, swirlAt = 0, rings = [], emit = {}, dts = [], slow = false, hist = [], work = 0, frames = 0, riser = null;
    var pic = null, sil = null, aura = null, closed = null, openI = null;
    var isBox = opt.kind !== "none" && !!KINDS[opt.kind], KIT = null;

    function load(src, fn, bad) { var im = new Image(); im.onload = function () { if (!dead) fn(im); }; im.onerror = function () { if (!dead && bad) bad(); }; im.src = src; }
    function setPic(im) { pic = im; try { sil = tintOf(im, mix(tp[0], WHITE, 0.6), 288, 288); aura = auraOf(im, tp[1]); if (P.scene) dsil = tintOf(im, [9, 10, 24], 360, 360); } catch (e) { sil = aura = dsil = null; } }
    /* 시작: 누르는 순간 (상자 없는 길은 바로). 이때 처음으로 등급을 앎 */
    function go(o) {
      if (P || dead) return false; if (isBox && !closed) shutBox();
      ["tier", "dup", "pic", "emoji", "scene"].forEach(function (k) { if (o && k in o) opt[k] = o[k]; });
      T = TIERS[opt.tier] || TIERS.common; P = plan(opt.kind, opt.tier, opt.dup, opt.scene); tp = T.pal.map(rgb); LP = TP.slice();
      function dull(x) { return mix(x, [170, 182, 198], 0.55); }
      if (P.dup) { tp = tp.map(dull); LP = LP.map(function (l) { return l.map(dull); }); }
      off0 = wt ? pose().y : 0; t = 0; ps = []; rings = [];
      if (opt.pic) load(opt.pic, setPic);
      else if (opt.emoji) { var ec = cv(256, 256), eg = ec.getContext("2d"); eg.font = "180px sans-serif"; eg.textAlign = "center"; eg.textBaseline = "middle"; eg.fillText(opt.emoji, 128, 140); setPic(ec); }
      if (P.scene) { SC.LIST[P.scene].art.forEach(function (a) { var u = opt.art && opt.art(a); if (u) artImg(u, function (im) { arts[a] = im; }); }); jobs = SC.prep(P.scene, spr, opt.art).concat(jobs); }
      if (!isBox || P.dup) ready(); else jobs = endJobs().concat(jobs);
      place(); if (isBox && opt.sound && !pressed) opt.sound.play("boxtap"); pressed = false;
      if ((opt.kind === "gift" || opt.kind === "bok") && opt.sound) riser = opt.sound.play(opt.kind === "bok" ? "arirang" : "carol", 0, (P.scene ? P.sceneAt : P.burst) / 1000);   /* 마지막 종 = 상자가 열리는 순간 */
      return true;
    }
    /* 손가락이 닿은 동안 상자가 눌려 있음 */
    function press(on) { if (P || dead || pressed === !!on) return; pressed = !!on; if (pressed && opt.sound) opt.sound.play("boxtap"); }
    /* 진짜 그림이 있으면 그것이 올 때까지 기다림 (waitStep). 대신 그린 상자가 먼저 번쩍 보이지 않게 */
    function shutBox() { closed = drawnBox(opt.kind); } function openBox() { openI = drawnBox(opt.kind, true); }
    if (isBox) { if (opt.closed) load(opt.closed, function (i) { closed = i; if (!opt.open) openI = i; }, shutBox); else shutBox(); if (opt.open) load(opt.open, function (i) { openI = i; }, openBox); else if (!opt.closed) openBox(); }

    function fit() {
      var r = host.getBoundingClientRect(); dpr = Math.min(slow ? 1.25 : 2, root.devicePixelRatio || 1);
      W = r.width || root.innerWidth; H = r.height || root.innerHeight; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      cx = W / 2; B = Math.min(294, W * 0.73, H * 0.4); F = H * 0.64; my = F - B * (492 - K.mouth[1]) / 512;
      place();
    }
    function place() { if (!done.reveal || !done.el) { prize = { x: cx, y: H * 0.36, s: 264 }; return; } var r = done.el.getBoundingClientRect(), h = host.getBoundingClientRect(); prize = { x: r.left - h.left + r.width / 2, y: r.top - h.top + r.height / 2, s: r.width || 264 }; }

    /* 입자: k 종류, 앞(front)·뒤. 움직임은 시간 기준 (화면 주사율과 무관) */
    function add(k, o) { if (ps.length >= MAX_P * q) return; o.k = k; o.age = 0; o.a = o.a == null ? 1 : o.a; o.g = o.g || 0; o.drag = o.drag || 0; o.rot = o.rot || 0; o.vr = o.vr || 0; o.vx = o.vx || 0; o.vy = o.vy || 0; ps.push(o); }
    function many(n, fn) { n = Math.round(n * q); for (var i = 0; i < n; i++) fn(i, n); }
    /* 지금 몇 번째 등급 빛인지. k: 앞 단계 색 → 지금 색, e: 세기. 단계 끝마다 멈출 듯 잦아들었다가 다음 단계로 (마지막 단계도 똑같이 잦아들어서 끝인지 알 수 없음) */
    function level() {
      if (!P.box) { var l = cl(t / P.charge); return { i: P.ti, from: P.ti, k: 1, x: l, e: l }; }
      var i = 0; while (i < P.ti && t >= P.steps[i + 1]) i++;
      var x = cl((t - P.steps[i]) / ((i < P.ti ? P.steps[i + 1] : P.charge) - P.steps[i])), lo = i ? LV[i - 1] * 0.62 : 0;
      return { i: i, from: i ? i - 1 : 0, k: i ? ss(0, 110, t - P.steps[i]) : 1, x: x, e: (lo + (LV[i] - lo) * outCubic(x / 0.3)) * (1 - 0.38 * ss(0.5, 0.95, x)) };
    }
    function pick(a) { return a[rnd() * a.length | 0]; }
    function R(a, b) { return a + rnd() * (b - a); }
    function ring(x, y, r, o) { rings.push({ x: x, y: y, r: r, t0: t + (o.at || 0), d: o.d || 520, c: o.c, flat: o.flat || 1, a: o.a || 1, rb: o.rb }); }
    function jolt(a) { if (a > shake) { shake = a; shakeT = t; } }

    /* 눈송이·별·리본 조각 n 개를 퐁 하고 던짐. 처음엔 빠르게, 그다음엔 살랑살랑 내려옴 */
    function toss(n, x, y, v0, v1, c) {
      many(n, function () { var a = -Math.PI / 2 + R(-1.5, 1.5), v = R(v0, v1), k = pick(K.bits); add("bit", { b: k, x: x + R(-30, 30), y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 250, drag: 2, life: R(1100, 2200), s: R(15, 30), c: k === "curl" ? rnd() < 0.6 ? K.curl : pick(c) : pick(c), rot: rnd() * 6, vr: R(-3, 3), ph: rnd() * 6, front: rnd() < 0.6 }); });
    }
    function landFx() {
      many(10, function (i) { var s = i % 2 ? 1 : -1; add("dust", { x: cx + s * B * R(0.2, 0.4), y: F - R(0, 6), vx: s * R(40, 150), vy: -R(8, 36), drag: 3, life: R(320, 620), s: R(16, 36), c: mix(kp[0], WHITE, 0.4), a: 0.18, grow: 1.4 }); });
      ring(cx, F, B * 0.7, { flat: 0.26, c: kp[0], d: 380, a: 0.4 });
    }
    /* 한 단계 오름: 그 등급 색으로 퍼지는 고리 + 톡 튀는 눈송이와 별. 높을수록 많이 */
    function rungFx(i) {
      var c = LP[i], m = P.dup ? 0.4 : 1;
      jolt((1 + i * 0.7) * m); if (!P.dup) toss(2 + i * 2, cx, my, 120, 260 + i * 60, [c[0], c[1], c[2], kp[0]]); ring(cx, my, (120 + i * 42) * (P.dup ? 0.7 : 1), { c: c[1], d: 420 + i * 40, a: (0.5 + i * 0.11) * m }); if (i > 1) ring(cx, F, B * (0.7 + i * 0.16), { c: c[0], flat: 0.26, d: 460, a: 0.7 * m });
      many((8 + i * 8) * m, function () { var a = -Math.PI / 2 + R(-1.3, 1.3), v = R(140, 330 + i * 90); add("spark", { x: cx + R(-B, B) * 0.3, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 760, drag: 1.6, life: R(320, 640), s: R(8, 13 + i * 2), c: pick(c), front: rnd() < 0.6 }); });
      many((3 + i * 3) * m, function () { var a = rnd() * 6.283, v = R(60, 200 + i * 40); add("star", { x: cx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, drag: 2.6, life: R(360, 760), s: R(12, 22 + i * 5), c: pick(c), tw: 12, front: 1 }); });
      if (opt.sound && opt.kind !== "gift" && opt.kind !== "bok") { opt.sound.play("rung", 0, P.dup ? i * 0.5 : i); }
    }
    function burstFx() {
      var x = cx, y = my, m = P.mul, big = P.pillar, fl = P.scene ? prize.y + prize.s * 0.46 : F, sc = H / 844, pal = [tp[0], tp[1], tp[2]], both = isBox ? [tp[0], tp[1], tp[2], kp[0], kp[1]] : pal;
      if (big) y = P.scene ? prize.y : my;
      jolt(P.dup ? 1 : big ? 5 : opt.tier === "hero" ? 4 : 2);
      many(T.sparks * m, function () { var a = -Math.PI / 2 + (rnd() + rnd() - 1) * 2.1, v = R(160, 860) * (big ? 1.15 : 0.95); add("spark", { x: x + R(-B, B) * 0.2, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * sc, g: 900, drag: 1.5, life: R(420, 1050), s: R(9, 22), c: pick(both), front: rnd() < 0.6 }); });
      many(T.stars * m, function () { var a = rnd() * 6.283, v = Math.sqrt(rnd()) * 420; add("star", { x: x, y: y - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, drag: 3.2, g: 60, life: R(500, 1300), s: R(16, 54), c: pick(pal), tw: R(9, 18), vr: R(-1.5, 1.5), front: rnd() < 0.5 }); });
      if (!P.scene) toss(T.bits * m, x, y, 180, big || P.beam ? 760 : 560, both);
      many(T.embers * m, function () { add("ember", { x: x + R(-B, B) * 0.6, y: y + R(-30, 40), vx: R(-70, 70), vy: -R(60, 260), drag: 1.1, g: -20, life: R(900, 2000), s: R(5, 13), c: pick(pal), ph: rnd() * 6, front: rnd() < 0.4 }); });
      var nr = P.rings; for (var i = 0; i < nr; i++) ring(x, y, (big ? 360 : 250) - i * 36, { at: i * 110, d: 560 + i * 90, c: i % 2 ? tp[0] : opt.tier === "common" && isBox ? kp[1] : tp[1], a: 1 - i * 0.2 });
      if (P.dup) return;
      if (P.scene) return many(16, feather);
      if (opt.kind === "gold") ring(x, y, 310, { d: 800, c: kp[1], a: 0.6 });
      if (opt.kind === "hidden") { ring(x, y, 340, { d: 900, rb: 1, a: 0.8 }); ring(x, F, 260, { d: 720, rb: 1, flat: 0.28, a: 0.6 }); }
      if (opt.kind === "gift") toss(18, x, y, 240, 780, both);
      if (big) { ring(cx, fl, 330, { flat: 0.24, d: 760, c: tp[0], a: 1 }); ring(cx, fl, 240, { flat: 0.24, at: 130, d: 700, c: tp[1], a: 0.9 });
        many(26, function () { var s = rnd() < 0.5 ? -1 : 1, v = R(160, 620); add("spark", { x: cx + s * R(0, 50), y: fl, vx: s * v, vy: -R(40, 420), g: 1100, drag: 1, life: R(400, 900), s: R(9, 18), c: pick(pal), front: 1 }); });
        many(16, feather); }
      if (P.beam) ring(cx, F, 280, { flat: 0.24, d: 700, c: tp[0], a: 0.9 });
    }
    function feather() {
      var d = P.scene ? SC.LIST[P.scene].drift : "feather";
      if (d === "snow") return add("snow", { x: R(0, W), y: -R(6, H * 0.4), vx: R(-40, -8), vy: R(50, 110), life: 9000, s: R(4, 10), ph: rnd() * 6, front: rnd() < 0.5 });
      if (d === "stardust") return add("ember", { x: R(0, W), y: R(0, H * 0.7), vx: R(-8, 8), vy: R(14, 44), life: R(1800, 3600), s: R(5, 11), c: pick([[255, 226, 150], [214, 190, 255], [235, 242, 255]]), ph: rnd() * 6, front: rnd() < 0.5 });
      add(d === "petal" ? "petal" : "feather", { x: R(0, W), y: -R(10, H * 0.5), vx: R(-14, 14), vy: R(46, 92), life: 9000, s: R(16, 30), rot: R(-0.8, 0.8), ph: rnd() * 6, a: 0.95, front: rnd() < 0.45 });
    }
    /* 힘 모으기: 상자로 빨려 드는 빛 */
    function gatherFx(dt, p) {
      var lp = LP[level().i];
      emit.g = (emit.g || 0) + dt / 1000 * K.rate * (0.5 + p) * q * (P.dup ? 0.6 : 1);
      while (emit.g > 1) { emit.g--; add("orbit", { r0: R(130, 260), a0: rnd() * 6.283, w: 2.2 * (opt.kind === "hidden" ? -1 : 1), life: R(420, 780), s: R(4, 9), c: pick(lp), front: rnd() < 0.5, fl: R(0.5, 0.9) }); }
      if (opt.kind === "gift") { emit.s = (emit.s || 0) + dt / 1000 * 26 * q; while (emit.s > 1) { emit.s--; add("snow", { x: R(0, W), y: -6, vx: R(-16, 16), vy: R(70, 150), life: 6000, s: R(3, 8), ph: rnd() * 6, front: rnd() < 0.5 }); } }
    }
    /* 결과 화면에 계속 떠다니는 빛 */
    function idleFx(dt) {
      emit.i = (emit.i || 0) + dt / 1000 * P.drift * q;
      while (emit.i > 1) {
        emit.i--;
        if (P.pillar && rnd() < 0.2 && ps.filter(function (p) { return p.k === "feather" || p.k === "petal"; }).length < 16) feather();
        else if (rnd() < 0.28) { var a = rnd() * 6.283, r = prize.s * R(0.3, 0.62); add("star", { x: prize.x + Math.cos(a) * r, y: prize.y + Math.sin(a) * r, life: R(500, 900), s: R(12, P.pillar ? 34 : 24), c: pick(tp), tw: 0, front: rnd() < 0.6 }); }
        else if (isBox && !P.dup && rnd() < 0.3) add("bit", { b: pick(K.bits.slice(0, 2)), x: R(0, W), y: -10, vx: R(-14, 14), vy: R(34, 70), life: 9000, s: R(10, 18), c: pick([kp[0], tp[0], WHITE]), ph: rnd() * 6, vr: R(-0.8, 0.8), a: 0.8 });
        else if (opt.kind === "gift" && rnd() < 0.4) add("snow", { x: R(0, W), y: -6, vx: R(-12, 12), vy: R(40, 90), life: 9000, s: R(3, 7), ph: rnd() * 6 });
        else add("ember", { x: prize.x + R(-0.8, 0.8) * prize.s, y: prize.y + R(0.1, 0.7) * prize.s, vx: R(-10, 10), vy: -R(18, 60), life: R(1600, 3200), s: R(4, 10), c: pick(tp), ph: rnd() * 6, a: 0.85 });
      }
    }

    /* 그리기 도우미 */
    function dab(s, x, y, w, h, a, rot) { if (a <= 0.004 || !s) return; g.globalAlpha = a > 1 ? 1 : a; if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(s, -w / 2, -h / 2, w, h); g.restore(); } else g.drawImage(s, x - w / 2, y - h / 2, w, h); }
    /* C = [앞 색, 뒤 색, 섞는 정도]. 중간색마다 그림을 새로 만들면 화면이 멈칫해서, 이미 있는 두 그림을 겹쳐 바꿈 */
    function dabc(ty, C, hot, x, y, w, h, a, rot) { if (C[2] < 1) dab(spr(ty, C[0], hot), x, y, w, h, a * (1 - C[2]), rot); if (C[2] > 0) dab(spr(ty, C[1], hot), x, y, w, h, a * C[2], rot); }
    function drawP(front) {
      for (var i = 0; i < ps.length; i++) {
        var p = ps[i]; if (!!p.front !== front) continue;
        var u = p.age / p.life, f, a = p.a;
        switch (p.k) {
          case "spark": f = 1 - u * u; dab(spr("glow", p.c), p.x, p.y, p.s * 1.7 * (0.5 + 0.5 * f), p.s * 1.7 * (0.5 + 0.5 * f), a * f); break;
          case "star": f = p.tw ? (1 - u) * (0.65 + 0.35 * Math.sin(p.age / 1000 * p.tw * 2)) : Math.sin(Math.PI * u); dab(spr("star", p.c), p.x, p.y, p.s * 2 * (0.4 + 0.6 * f), p.s * 2 * (0.4 + 0.6 * f), a * f * 1.1, p.rot); break;
          case "ember": f = ss(0, 0.12, u) * (1 - u) * (0.7 + 0.3 * Math.sin(p.age / 70 + p.ph)); dab(spr("glow", p.c), p.x + Math.sin(p.age / 420 + p.ph) * 9, p.y, p.s * 2.6, p.s * 2.6, a * f * 1.3); break;
          case "orbit": for (f = 0; f < 4; f++) { var v = u - f * 0.035; if (v < 0) break; var o = orb(p, v); dab(spr("glow", p.c), o[0], o[1], p.s * (2.6 - f * 0.45), p.s * (2.6 - f * 0.45), a * ss(0, 0.2, v) * (1 - f * 0.22)); } break;
        }
      }
      g.globalCompositeOperation = "source-over";
      for (i = 0; i < ps.length; i++) {
        p = ps[i]; if (!!p.front !== front) continue; u = p.age / p.life; a = p.a;
        if (p.k === "dust") dab(spr("haze", p.c, 0), p.x, p.y, p.s * (1 + p.grow * u), p.s * (1 + p.grow * u) * 0.7, a * (1 - u) * 1.4);
        else if (p.k === "bit") { f = Math.sin(p.age / 420 + p.ph); g.save(); g.translate(p.x + f * 9, p.y); g.rotate(p.rot); g.scale(p.b === "curl" ? 0.45 + 0.55 * Math.abs(Math.cos(p.age / 300 + p.ph)) : 1, 1); dab(bitSpr(p.b, p.c), 0, 0, p.s * ss(0, 0.06, u + 0.02), p.s * ss(0, 0.06, u + 0.02), a * ss(1, 0.7, u)); g.restore(); }
        else if (p.k === "feather" || p.k === "petal") { f = Math.sin(p.age / 620 + p.ph); g.save(); g.translate(p.x + f * 24, p.y); g.rotate(p.rot + f * 0.55); g.scale(0.55 + 0.45 * Math.abs(Math.cos(p.age / 900 + p.ph)), 1); dab(p.k === "petal" ? SC.petal() : featherSpr(), 0, 0, p.s * (p.k === "petal" ? 0.8 : 1), p.s * (p.k === "petal" ? 1 : 2.33), a * ss(0, 0.04, u) * ss(H + 20, H * 0.75, p.y)); g.restore(); }
        else if (p.k === "snow") dab(spr("haze", WHITE, 1), p.x + Math.sin(p.age / 500 + p.ph) * 8, p.y, p.s * 2.4, p.s * 2.4, a * 1.5);
      }
      g.globalCompositeOperation = "lighter";
    }
    function orb(p, u) { var e = u * u * (2.2 - 1.2 * u), r = p.r0 * (1 - e), a = p.a0 + p.w * u * (0.6 + u); return [cx + Math.cos(a) * r, my + B * 0.12 + Math.sin(a) * r * p.fl]; }
    function drawRings() {
      for (var i = rings.length - 1; i >= 0; i--) {
        var r = rings[i], u = (t - r.t0) / r.d; if (u < 0) continue; if (u >= 1) { rings.splice(i, 1); continue; }
        var R2 = r.r * outExpo(u * 0.9 + 0.04) * 2, a = r.a * Math.pow(1 - u, 1.5);
        dab(spr("ring", r.rb ? "rainbow" : r.c, 0.8), r.x, r.y, R2, R2 * r.flat, a); dab(spr("ring", r.rb ? "rainbow" : r.c, 0.8), r.x, r.y, R2 * 0.86, R2 * 0.86 * r.flat, a * 0.4);
      }
    }

    /* 한 장면 */
    function draw() {
      if (!P) return drawWait();
      var lv = level(), b = t - P.burst, rv = t - P.reveal, ch = t < P.land ? 0 : lv.e, burst = b >= 0, legendDark = P.pillar && t >= P.charge && b < 0;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
      /* 바탕: 남색 어둠 + 색 안개. 전설은 터지기 직전 거의 캄캄하게 */
      var dk = Math.max(isBox ? 0.945 : K.bg, 0.965 * ss(-60, 300, rv)) * (isBox ? 1 : ss(0, 200, t)); if (legendDark) dk = K.bg + (0.985 - K.bg) * ss(P.charge, P.charge + 110, t);
      var tone = mix([7, 10, 24], mix([7, 10, 24], LP[lv.i][1], P.dup ? 0.03 : 0.075), legendDark ? 0 : burst ? 0.4 + 0.6 * ss(0, 300, b) : ch * 0.4); g.fillStyle = css(tone, dk.toFixed(3)); g.fillRect(0, 0, W, H);
      var lc = [LP[lv.from][1], LP[lv.i][1], lv.k], lh = [LP[lv.from][0], LP[lv.i][0], lv.k];   /* 새는 빛: 앞 단계 색 → 지금 단계 색 */
      var sx = 0, sy = 0; if (shake) { var st = (t - shakeT) / 1000, am = shake * Math.exp(-st * 6.5); if (am < 0.2) shake = 0; sy = -Math.abs(Math.sin(st * 13)) * am * 1.5; }
      g.save(); g.translate(sx, sy);
      if (P.scene && t >= P.sceneAt) { if (scene(b)) { g.restore(); return; } }
      g.globalCompositeOperation = "lighter";

      var gate = legendDark ? 1 - ss(P.charge, P.charge + 90, t) : 1, hush = !P.pillar && t > P.charge && b < 0 ? (t - P.charge) / (P.burst - P.charge) : 0, noBox = P.scene && t >= P.sceneAt;
      var px = cx, py = my, k = 0; if (rv > 0) { k = P.scene ? 1 : outCubic(rv / 420); py = my + (prize.y - my) * k; px = cx + (prize.x - cx) * k; }
      var ml = P.mul < 1 ? 0.5 : 1, tq = t / 1000;
      /* 안개 두 겹이 천천히 돎 */
      var fog = burst ? 0.3 * ml : 0.12 + 0.2 * ch; fog *= gate * (1 - hush * 0.7);
      dabc("haze", lc, 0.3, px, py, 640, 640, fog * 1.1); dabc("cloud", lh, 1, px, py, 620, 620, fog, tq * 0.12); dabc("cloud", lh, 1, px, py, 460, 460, fog * 0.6, 2 - tq * 0.17);

      /* 빛살: 크기가 다른 두 겹이 반대로 돎 */
      if (burst) {
        var ra = P.ray[1] + (P.ray[0] - P.ray[1]) * Math.exp(-b / 480), rs = (0.35 + 0.65 * outBack(b / 420, 1.2)) * Math.max(W, H * 0.55) * 1.75, rb = opt.kind === "hidden" && !P.dup && !P.pillar;   /* 무지개 빛살은 히든에서 전설 아닌 것 */
        ra *= ss(0, 70, b) * (P.pillar ? 1 - 0.35 * ss(0, 60, b) * ss(500, 250, b) : 1);
        dab(spr("rayA", rb ? "rainbow" : tp[1], 0.7), px, py, rs, rs, ra * 0.85, tq * 0.16 + 0.4); dabc("rayB", [kp[1], tp[0], isBox && !P.pillar ? ss(300, 1100, b) : 1], 0.8, px, py, rs * 0.82, rs * 0.82, ra * 0.85, -tq * 0.23);
      } else { var rp = (isBox ? ch * (0.08 + 0.09 * lv.i) * (P.dup ? 0.4 : 1) : ss(0.45, 1, ch) * 0.28) * gate * (1 - hush), gz = isBox && !P.dup ? (0.18 + 0.1 * lv.i) * Math.exp(-Math.max(0, t - P.steps[lv.i]) / 170) * (t < P.land ? 0 : 1) : 0;
        dab(spr("haze", LP[lv.i][1], 0.5), cx, my, W * (1.1 + lv.i * 0.24), W * (1.1 + lv.i * 0.24), gz * gate); dabc("rayB", lh, 0.8, cx, my, 430 + lv.i * 60, 430 + lv.i * 60, rp, -tq * 0.5); }
      drawP(false);

      /* 바닥: 그림자, 빛 웅덩이, 히든의 문양 고리 */
      if (noBox) { /* 장면 뒤에는 상자가 없음 */ }
      else if (isBox) {
        var away = burst ? awayAt() : 1, dropY = off0 * (1 - ss(0, 90, t));
        g.globalCompositeOperation = "source-over"; dab(spr("haze", [0, 0, 6], 0), cx, F, B * 1.15 * (1 + dropY / H * 0.5), B * 0.22, 1.5 * away * (1 + dropY / H)); g.globalCompositeOperation = "lighter";
        dabc("haze", lc, 0.5, cx, F, B * 2.1, B * 0.62, (0.2 + 0.5 * ch) * gate * away);
        if (opt.kind === "hidden") {
          var rn = Math.max(ss(0.02, 0.3, ch), 0.5) * away * (1 - 0.5 * hush) * gate, rr = B * 1.3 * (burst ? 1 + outExpo(b / 500) * 0.5 : 1);
          g.save(); g.translate(cx, F - 2); g.scale(1, 0.3); g.rotate(tq * 0.9); rune2(lh, rr, rn * (burst ? 1 : 0.85)); g.restore();
          g.save(); g.translate(cx, F - 2); g.scale(1, 0.3); g.rotate(-tq * 0.6); rune2(lc, rr * 0.66, rn * 0.55); g.restore();
          if (!burst) { for (var n = 0; n < 9; n++) { var aa = n * 0.698 + tq * 1.6, dep = Math.sin(aa), rx = B * (0.82 - 0.2 * hush), yy = F - B * (0.2 + 0.07 * ((n * 5) % 9)) * 1.1 * ss(0, 0.4, ch) + dep * 18 + Math.sin(tq * 3 + n) * 5; if (dep < 0) starAt(cx + Math.cos(aa) * rx, yy, 13 + n % 3 * 5, aa, rn * 0.75, n); } }
        }
        drawBox(b, ch, hush, dropY, away, gate, lc, lh);
        if (opt.kind === "hidden" && !burst) for (n = 0; n < 9; n++) { aa = n * 0.698 + tq * 1.6; dep = Math.sin(aa); if (dep >= 0) starAt(cx + Math.cos(aa) * B * (0.82 - 0.2 * hush), F - B * (0.2 + 0.07 * ((n * 5) % 9)) * 1.1 * ss(0, 0.4, ch) + dep * 18 + Math.sin(tq * 3 + n) * 5, 16 + n % 3 * 6, aa, rn, n); }
        /* 히든: 빛방울이 원을 그리며 돎 */
        if (opt.kind === "hidden" && !burst) for (n = 0; n < 5; n++) for (var tr = 9; tr >= 0; tr--) { var cc = tq - tr * 0.014, oa = n * 1.2566 + cc * (2.6 + cc), or = 205 - ch * 95; if (cc < 0.05) continue; dabc("glow", lh, 1, cx + Math.cos(oa) * or, my + 20 + Math.sin(oa) * or * 0.62, 50 - tr * 4, 50 - tr * 4, ss(0.05, 0.4, cc) * (1 - tr * 0.095) * gate * (1 - hush) * 0.8); }
      } else if (!burst) { var gg = ss(0, 1, ch) * gate; dabc("glow", lh, 1, cx, my, 60 + 170 * gg, 60 + 170 * gg, gg); dabc("star", lh, 1, cx, my, 120 * gg, 120 * gg, gg, tq); }

      /* 전설: 캄캄한 가운데 금빛 점 하나 → 하늘에서 빛기둥 */
      if (legendDark) { var d = cl((t - P.charge) / P.dark), z = ss(0.15, 0.6, d) * (1 - 0.55 * ss(0.85, 1, d)); dab(spr("star", tp[0]), cx, my, 30 + 150 * z, 30 + 150 * z, z, 0); dab(spr("streak", tp[0]), cx + 60 * z, my, 130 * z, 5, z * 0.7); dab(spr("streak", tp[0]), cx - 60 * z, my, 130 * z, 5, z * 0.7, Math.PI); }
      if ((P.pillar || P.beam) && burst && b < 1250) { if (P.scene || !isBox) pillar(b, 1, P.scene ? prize.y + prize.s * 0.5 : F); else pillar(b, P.beam ? 0.62 : 1, F + sink(b) - B * boxScale(b) * (492 - K.mouth[1]) / 512, K.col); }

      if (opt.kind === "gift" && !burst && !noBox) jingle(tq, ss(0, 260, t) * gate);
      drawRings();
      if (P.scene) { if (burst) drawPrize(b, tq); } else if (rv > 0) drawPrize(rv, tq);
      if (noBox) { g.globalCompositeOperation = "source-over"; SC.DRAW[SC.LIST[P.scene].draw].front(kit(), t - P.sceneAt, cl((t - P.sceneEnd) / (SIL + 420))); g.globalCompositeOperation = "lighter"; }
      drawP(true);
      g.restore();

      /* 번쩍임: 가운데가 밝고 가장자리로 옅어지는 색 빛. 70ms 동안 차오름, 화면 전체가 하얘지지 않음 */
      if (burst) { var fl = P.flash * ss(0, 75, b) * Math.exp(-Math.max(0, b - 75) / 150); if (fl > 0.01) { g.globalCompositeOperation = "lighter"; dab(spr("haze", mix(tp[0], WHITE, 0.2), 0.6), px, py, H * 1.7, H * 1.7, fl * 1.5); } }
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    /* 크리스마스 선물: 상자 위 양쪽에서 흔들리는 작은 금종 둘 */
    function jingle(tq, a) {
      g.save(); g.globalCompositeOperation = "source-over";
      [-1, 1].forEach(function (d) {
        g.save(); g.globalAlpha = a; g.translate(cx + d * B * 0.42, my - B * 0.84); g.rotate(Math.sin(tq * 7.5 + d) * 0.32); g.scale(B / 290, B / 290);
        g.fillStyle = "#c9871a"; g.beginPath(); g.arc(0, 45, 7, 0, 6.3); g.fill();
        var l = g.createLinearGradient(-26, 0, 26, 0); l.addColorStop(0, "#ffe9a3"); l.addColorStop(0.45, "#ffc93d"); l.addColorStop(1, "#d98f16");
        g.fillStyle = l; g.beginPath(); g.moveTo(0, -8); g.bezierCurveTo(24, -8, 16, 26, 29, 40); g.lineTo(-29, 40); g.bezierCurveTo(-16, 26, -24, -8, 0, -8); g.fill();
        g.fillStyle = "#3fa55c"; g.beginPath(); g.arc(-8, -9, 7, 0, 6.3); g.arc(8, -9, 7, 0, 6.3); g.fill(); g.fillStyle = "#e2574f"; g.beginPath(); g.arc(0, -9, 6, 0, 6.3); g.fill();
        g.restore();
      });
      g.restore();
    }
    /* ───── 기다림 ───── 상자 종류의 색만 씀. 등급은 아직 정해지지도 않음 */
    function pose() {
      var u = wt / POP, o = { y: 0, sy: 1, s: 1, rot: 0 };
      if (u < 1) { o.s = 0.25 + 0.75 * outBack(u, 2.2); o.y = -Math.sin(Math.PI * cl(u * 1.02)) * 92 + (1 - cl(u * 3)) * 50; o.sy = 1 + 0.16 * Math.sin(Math.PI * u); }
      else { var v = (wt - POP) % 1500, n = Math.floor((wt - POP) / 1500), w0 = wt - POP;
        o.sy = 1 - 0.2 * spring(w0 / 1000, 25, 8);
        [[560, 340, 20], [900, 240, 9]].forEach(function (h) { var x = (v - h[0]) / h[1]; if (x > 0 && x < 1) { o.y -= Math.sin(Math.PI * x) * h[2]; o.sy += 0.06 * Math.sin(Math.PI * x); o.rot += (n % 2 ? 1 : -1) * 0.05 * Math.sin(Math.PI * 2 * x); } });
        o.sy -= 0.07 * (bump((v - 440) / 130) + bump((v - 890) / 110) + bump((v - 1130) / 190)); }
      o.sy *= 1 - 0.2 * pressK; return o;
    }
    function drawWait() {
      var o = pose(), a = ss(0, 220, wt), tq = wt / 1000, pu = 0.5 + 0.5 * Math.sin(tq * 2.4), im = closed;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
      g.fillStyle = css([7, 10, 24], (0.945 * a).toFixed(3)); g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter";
      dab(spr("haze", kp[1], 0.3), cx, my + 20, 560, 560, a * (0.2 + 0.07 * pu)); dab(spr("haze", kp[1], 0.5), cx, F, B * 2, B * 0.6, a * 0.34); drawP(false); drawRings();
      if (opt.kind === "hidden") { g.save(); g.translate(cx, F - 2); g.scale(1, 0.3); g.rotate(tq * 0.5); dab(tintRune(kp[0]), 0, 0, B * 1.3, B * 1.3, a * 0.55); g.restore(); }
      g.globalCompositeOperation = "source-over"; dab(spr("haze", [0, 0, 6], 0), cx, F, B * 1.15 * (1 + o.y / 300) * o.s, B * 0.22, 1.5 * a * (1 + o.y / 200));
      g.save(); g.translate(cx, F + o.y); g.rotate(o.rot); g.scale(o.s / Math.sqrt(o.sy), o.s * o.sy); g.globalAlpha = cl(wt / 90); if (im) g.drawImage(im, -B / 2, -B * 492 / 512, B, B); g.restore();
      g.globalCompositeOperation = "lighter"; drawP(true); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    function waitStep(dt) {
      if (!closed) { hold += dt; if (hold < 700) return; shutBox(); }   /* 상자 그림이 아직 안 옴 */
      wt += dt; pressK += ((pressed ? 1 : 0) - pressK) * Math.min(1, dt / 45);
      if (!done.pop) { done.pop = 1; if (opt.sound) opt.sound.play("boxpop"); }
      if (!done.hop && wt >= POP) { done.hop = 1; landFx(); if (opt.sound) opt.sound.play("boxland"); }
      emit.w = (emit.w || 0) + dt / 1000 * 5 * q; while (emit.w > 1 && wt > POP) { emit.w--; add("star", { x: cx + R(-0.62, 0.62) * B, y: F - R(0, 1.05) * B, life: R(600, 1100), s: R(9, 19), c: pick(kp), tw: 0, front: rnd() < 0.6 }); }
      emit.f = (emit.f || 0) + dt / 1000 * 3 * q; while (emit.f > 1) { emit.f--; add("bit", { b: "flake", x: R(0, W), y: -12, vx: R(-12, 12), vy: R(40, 80), life: 12000, s: R(9, 18), c: kp[0], ph: rnd() * 6, vr: R(-0.6, 0.6), a: R(0.35, 0.75), front: rnd() < 0.3 }); }
    }
    /* ───── 전설 장면 ───── true 를 돌려주면 이 장면만 그리고 끝 (공개 전) */
    function kit() { if (!KIT) KIT = { g: g, dab: dab, spr: spr, has: function (id) { return !!arts[id]; }, img: function (id) { return arts[id] || SC.stand(id); } }; KIT.W = W; KIT.H = H; KIT.q = q; KIT.p = prize; return KIT; }
    function scene(b) {
      var D = SC.DRAW[SC.LIST[P.scene].draw], s = t - P.sceneAt, z = cl((t - P.sceneEnd) / SIL), k = kit();
      if (b > 420) return false;
      D.back(k, s); g.globalCompositeOperation = "source-over";
      /* 장막: 어둠에서 서서히 밝아지고, 그림자가 나올 때 다시 어두워지고, 공개되면 사라짐 */
      g.globalAlpha = Math.max(1 - ss(0, 280, s), 0.66 * ss(0, 0.6, z), ss(0, 420, b) * 0.965); g.fillStyle = css(b > 0 ? mix([7, 10, 24], tp[1], 0.075) : [5, 7, 20], 1); g.fillRect(-30, -30, W + 60, H + 60); g.globalAlpha = 1;
      if (b >= 0) return false;
      if (z > 0) {
        var x = prize.x, y = prize.y, w = prize.s * (0.94 + 0.06 * z), a = ss(0.02, 0.4, z);
        g.globalCompositeOperation = "lighter"; dab(spr("haze", tp[1], 0.6), x, y, w * 2.5, w * 2.5, a * 0.8); dab(spr("rayA", tp[1], 0.7), x, y, w * 3, w * 3, a * 0.5, t / 5000); dab(spr("glow", tp[0]), x, y + 8, w * 1.9, w * 1.9, a * 0.85);
        if (aura) dab(aura, x, y, w * 1.42, w * 1.42, a);
        g.globalCompositeOperation = "source-over"; if (dsil || pic) dab(dsil || pic, x, y, w, w, a);
      }
      g.globalCompositeOperation = "source-over"; D.front(k, s, cl((t - P.sceneEnd) / (SIL + 420))); drawP(true); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      return true;
    }
    /* 열린 상자가 물러나는 정도: 빛기둥 밑동이 입구를 따라감 */
    function awayAt() { return 1 - ss(P.reveal + (P.total - P.reveal) * 0.35, P.total, t); }
    function sink() { return Math.pow(1 - awayAt(), 2) * H * 0.2; }
    function boxScale() { return (0.55 + 0.45 * awayAt()) * (P.dup ? 1 : 1 + 0.035 * P.ti); }
    var rune = {};
    function rune2(C, s, a) { if (C[2] < 1) dab(tintRune(C[0]), 0, 0, s, s, a * (1 - C[2])); if (C[2] > 0) dab(tintRune(C[1]), 0, 0, s, s, a * C[2]); }
    function tintRune(cc) { var k = cc.map(function (v) { return v >> 5; }).join(); if (!rune[k]) { var o = cv(512, 512), x = o.getContext("2d"), s = tintOf(runeSpr(), cc, 512, 512), bl = tintOf(runeSpr(), cc, 72, 72); x.globalAlpha = 0.75; x.drawImage(bl, 0, 0, 512, 512); x.globalAlpha = 1; x.drawImage(s, 0, 0); rune[k] = o; } return rune[k]; }
    function starAt(x, y, s, a, al, n) { dab(spr("glow", kp[0]), x, y, s * 2.6, s * 2.6, al * 0.35); g.globalCompositeOperation = "source-over"; dab(bitSpr(n % 3 ? "star5" : "moon", n % 2 ? kp[2] : kp[0]), x, y, s * 1.2, s * 1.2, al, Math.sin(a) * 0.4 + 0.1); g.globalCompositeOperation = "lighter"; }
    function pillar(b, m, F, col) {
      var dn = outCubic(b / 95), k = col ? 0.62 : 1, w = (col || 190) * outBack(b / 190, 2.4) * (1 - (col ? 0.35 : 0.88) * ss(380, 950, b)) * m, a = ss(0, col ? 120 : 60, b) * (1 - ss(col ? 350 : 700, col ? 950 : 1250, b)) * Math.sqrt(m) * (col ? 0.72 : 1), h = (F + 8) * dn, im = spr("pillar", tp[1], 1.1), im2 = spr("pillar", tp[0], 1.4), off = (b * 1.4) % 420;
      g.save(); g.beginPath(); g.rect(cx - 260, -20, 520, h + 20); g.clip();
      for (var y = -420 + off; y < h; y += 420) { g.globalAlpha = a * 0.95; g.drawImage(im, cx - w / 2 * 1.5, y, w * 1.5, 421); g.globalAlpha = a * (col ? 0.45 : 0.9); g.drawImage(im2, cx - w * 0.32, y, w * 0.64, 421); }
      g.restore();
      dab(spr("haze", tp[1], 0.6), cx, h * 0.5, w * 3.4, h * 1.5, a * 0.6);
      dab(spr("glow", tp[0]), cx, F, w * 3.4 * k, w * 0.95 * k, a); dab(spr("glow", tp[2]), cx, F, w * 1.7 * k, w * 0.5 * k, a);
    }
    /* 틈을 따라 v(0~1) 만큼 간 자리. 상자 너비 1, 가운데가 0 */
    function rimAt(v) { var r = K.rim, L = [], sum = 0, i; for (i = 1; i < r.length; i++) sum += L[i] = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); v *= sum; for (i = 1; i < r.length - 1 && v > L[i]; i++) v -= L[i]; v /= L[i]; return [(r[i - 1][0] + (r[i][0] - r[i - 1][0]) * v - 256) / 512, (r[i - 1][1] + (r[i][1] - r[i - 1][1]) * v) / 512]; }
    function drawBox(b, ch, hush, dropY, away, gate, lc, lh) {
      if (away <= 0) return;
      var burst = b >= 0, lv = level(), y = F + dropY, rot = 0, sy = 1;
      if (!burst) {
        if (t < P.land) sy = 1 - 0.2 * Math.sin(Math.PI * cl(t / P.land));
        /* 단계가 오를 때마다 통통 튀고 갸우뚱거리다가, 멈출 듯 잦아듦 */
        var at = t - P.steps[lv.i], hop = t < P.land ? 0 : bump(at / 230), amp = ch * (0.16 + 0.21 * lv.i) * (1 - ss(0.45, 0.9, lv.x) * 0.85) * (1 - hush) * gate * (P.dup ? 0.5 : 1);
        y -= (hop * (9 + 7 * lv.i) + Math.abs(Math.sin(t * 0.0135)) * 7 * amp) * (P.dup ? 0.5 : 1); sy *= 1 + 0.13 * hop - 0.14 * bump((at - 230) / 150);
        rot = Math.sin(t * 0.0135) * 0.07 * amp + (lv.i % 2 ? 1 : -1) * 0.06 * hop;
        /* 터지기 직전 움츠림 */
        var sq = ss(P.burst - 110, P.burst - 10, t); sy *= 1 - 0.17 * sq;
      } else { sy = 1 + 0.3 * spring(b / 1000, 21, 8); y -= bump(b / 260) * 26; y += Math.pow(1 - away, 2) * H * 0.2; }
      var sx = 1 / Math.sqrt(sy), im = burst ? openI || closed : closed, dim = P.pillar && gate < 1 && !burst ? gate : 1;
      g.save(); g.translate(cx, y); g.rotate(rot); var sm = (0.55 + 0.45 * away) * (P.dup ? 1 : 1 + 0.035 * (lv.from + (lv.i - lv.from) * lv.k));   /* 단계마다 조금씩 커짐 */ g.scale(sx * sm, sy * sm);
      var s = B, top = -s * 492 / 512, M = K.mouth, seam = top + s * M[1] / 512, mx = (M[0] - 256) / 512 * s, mw = M[2] / 512 * s;
      /* 뚜껑 뒤로 새는 넓은 빛 */
      if (!burst) { var lk = ss(0.12, 0.95, ch) * (1 - hush * 0.75) * gate, fk = 0.88 + 0.12 * Math.sin(t * 0.009); dabc("haze", lc, 0.7, 0, seam, s * 2, s * 1.5, lk * 0.7 * fk); }
      g.globalCompositeOperation = "source-over"; g.globalAlpha = cl(away * 2.2) * Math.max(0.05, dim); if (im) g.drawImage(im, -s / 2, top, s, s);
      g.globalCompositeOperation = "lighter";
      if (!burst) {
        /* 틈으로 새는 빛줄기: 길이와 밝기가 저마다 다르게 떨림 */
        var nb = 9;
        for (var i = 0; i < nb; i++) { var u = i / (nb - 1) * 2 - 1, st = ss(0.1 + ((i * 4) % nb) / nb * 0.42, 0.92, ch) * (1 - hush) * gate, len = s * (0.4 + 0.75 * st) * (0.75 + 0.25 * Math.sin(t * 0.013 + i * 2.3)); if (st <= 0) continue; var an = -Math.PI / 2 + u * 1.15 + Math.sin(t * 0.004 + i) * 0.06, rp = rimAt(0.06 + 0.88 * i / (nb - 1)); g.save(); g.translate(rp[0] * s, top + rp[1] * s); g.rotate(an); dabc("wedge", i % 3 ? lh : lc, 1, len / 2, 0, len, len * 0.5, cl(st * (0.36 + 0.14 * Math.sin(t * 0.008 + i * 1.7)))); g.restore(); }
        /* 틈 자체: 가는 흰 선 + 색 번짐 */
        for (i = 1; i < K.rim.length; i++) { var r0 = K.rim[i - 1], r1 = K.rim[i], rl = Math.hypot(r1[0] - r0[0], r1[1] - r0[1]) / 512 * s, ra = Math.atan2(r1[1] - r0[1], r1[0] - r0[0]), rx = ((r0[0] + r1[0]) / 2 - 256) / 512 * s, ry = top + (r0[1] + r1[1]) / 1024 * s;
          dabc("glow", lh, 1, rx, ry, rl * 1.25 * (0.4 + 0.6 * ch), s * 0.13 * (0.5 + ch), lk * 1.1 * fk, ra); dabc("glow", lh, 2, rx, ry, rl * 1.2 * ss(0.1, 0.7, ch), s * 0.035, lk * 1.2, ra); }
        if (hush && P.box) { var pin = Math.sin(hush * Math.PI); rp = rimAt(0.5); dab(spr("star", WHITE), rp[0] * s, top + rp[1] * s, 90 * pin, 90 * pin, pin, 0.4); }
      } else {
        /* 열린 입구에서 솟는 빛 */
        var op = ss(0, 60, b) * away * (P.mul < 1 ? 0.45 : 0.72); dab(spr("glow", tp[0]), mx, seam, mw * 1.85, s * 0.42, op, M[3]); dab(spr("glow", tp[2], 1.5), mx, seam, mw * 1.25, s * 0.2, op, M[3]);
        for (i = 0; i < 7; i++) { u = i / 3 - 1; len = s * (1.5 - Math.abs(u) * 0.5) * (0.85 + 0.15 * Math.sin(t * 0.011 + i * 2)); g.save(); g.translate(mx + u * mw * 0.36, seam + u * mw * 0.36 * M[3]); g.rotate(-Math.PI / 2 + u * 0.5); g.globalAlpha = cl(op * 0.5); g.drawImage(spr("wedge", i % 2 ? tp[1] : tp[0], 1), 0, -len * 0.2, len, len * 0.4); g.restore(); }
      }
      g.restore(); g.globalAlpha = 1;
    }
    function drawPrize(rv, tq) {
      if (!pic) return;
      var D = P.scene ? P.total - P.burst : Math.max(250, P.total - P.reveal), u = cl(rv / D), e = outBack(u, 1.5), y = my + (prize.y - my) * e, x = cx + (prize.x - cx) * outCubic(u), s = prize.s * (0.22 + 0.78 * outBack(u, P.pillar ? 1.2 : 2));
      if (P.scene) { x = prize.x; y = prize.y; s = prize.s * (1 + 0.1 * bump(u * 1.6)); }   /* 그림자가 서 있던 자리에서 그대로 밝아짐 */
      if (u >= 1) y += Math.sin((rv - D) / 900) * 3.5;
      var white = P.scene ? 1 - ss(0.12, 0.85, u) : 1 - ss(0.5, 1, u), glow = 0.5 + 0.5 * white;
      if (aura) { var as = s * 1.4, au = (P.dup ? 0.35 : 1) * ss(0, 0.2, u) * (glow + 0.08 * Math.sin(tq * 2.4)); dab(aura, x, y, as, as, au); }
      dab(spr("haze", tp[1], 0.4), x, y + s * 0.44, s * 1.15, s * 0.2, 0.55 * u);
      var inn = P.scene ? 1 : ss(0, 0.15, u);
      g.globalCompositeOperation = "source-over"; dab(pic, x, y, s, s, inn);
      if (sil && white > 0.6) dab(sil, x, y, s, s, (white - 0.6) / 0.4 * inn);
      g.globalCompositeOperation = "lighter"; if (sil && white > 0) dab(sil, x, y, s, s, white * inn * (white > 0.6 ? 0.35 : 0.8));
      /* 빛이 걷히는 순간 모서리에서 한 번 반짝 */
      var gl = bump((rv - D * 0.82) / 420); if (gl > 0 && !P.dup) { dab(spr("star", tp[2]), x + s * 0.2, y - s * 0.3, 130 * gl, 130 * gl, gl, rv / 500); }
    }

    /* 시간 진행 */
    function step(dt) {
      if (jobs.length) jobs.shift()();
      if (P) t += dt; else waitStep(dt);
      if (P) {
      if (!isBox && !done.land) { done.land = 1; if (opt.sound) riser = opt.sound.play("charge", 0, P.charge / 1000); }
      while (isBox && (done.rung || 0) <= P.ti && t >= P.steps[done.rung || 0] && t < P.charge) { rungFx(done.rung || 0); done.rung = (done.rung || 0) + 1; }
      if (t >= P.land && t < P.charge) gatherFx(dt, level().e);
      if (P.scene && t >= P.sceneAt) { var S0 = SC.LIST[P.scene]; if (!done.scene) { done.scene = 1; done.cue = 0; ps = []; rings = []; shake = 0; }
        while (done.cue < S0.cues.length && t >= P.sceneAt + S0.cues[done.cue][0]) { var cu = S0.cues[done.cue++]; if (opt.sound) opt.sound.play(cu[1], 0, cu[2]); }
        S0.shots.concat(S0.jolt || []).forEach(function (s) { if (t >= P.sceneAt + s && t - dt < P.sceneAt + s) jolt(s > 1000 ? 9 : 3); }); }
      /* 영웅 빛부터는 반짝이는 별이 리본처럼 감아 오름. 전설까지 갈 상자도 여기선 똑같음 */
      if (!P.dup && (isBox && t < P.charge && level().i >= 3 || T.beam && t > P.burst && t < P.burst + 900) && t >= swirlAt) {
        swirlAt = t + 34; var sw = t / 1000 * 5.2, on = t > P.burst, up = on ? cl((t - P.burst) / 900) : (t / 900) % 1, rr = B * (on ? 0.5 + up * 0.25 : 0.56), cy = F - B * (on ? 0.1 + up * 1.6 : 0.06 + up * 0.85);
        for (var n = 0; n < 2; n++) { var an = sw + n * Math.PI; add("star", { x: cx + Math.cos(an) * rr, y: cy + Math.sin(an) * rr * 0.24, vy: -14, life: R(520, 820), s: R(12, 21), c: pick(LP[level().i]), tw: 0, front: Math.sin(an) > 0 }); if (rnd() < 0.2) add("bit", { b: pick(K.bits), x: cx + Math.cos(an) * rr, y: cy, vx: Math.cos(an) * 50, vy: -60, g: 130, drag: 1, life: 1000, s: R(13, 21), c: pick(LP[level().i]), rot: rnd() * 6, vr: R(-2, 2), ph: rnd() * 6, front: Math.sin(an) > 0 }); }
      }
      if (!done.burst && t >= P.burst) { done.burst = 1; ps = ps.filter(function (p) { return p.k === "snow"; }); burstFx(); if (opt.sound) { if (opt.kind !== "gift" && opt.kind !== "bok" || P.scene) opt.sound.play(P.pillar ? "legendhit" : P.dup ? "boxdup" : "burst", 0, opt.tier); if (P.scene) opt.sound.play("sparkle", 0.3, opt.tier); } }
      if (!done.reveal && t >= P.reveal) reveal();
      if (!done.done && t >= P.total) finish();
      if (done.done) idleFx(dt);
      }
      for (var i = ps.length - 1, s = dt / 1000; i >= 0; i--) {
        var p = ps[i]; p.age += dt; if (p.age >= p.life || p.y > H + 40) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
        if (p.k === "orbit") continue;
        var dr = Math.exp(-p.drag * s); p.vx *= dr; p.vy = p.vy * dr + p.g * s; p.x += p.vx * s; p.y += p.vy * s; p.rot += p.vr * s;
      }
    }
    function reveal() { done.reveal = 1; done.el = opt.onReveal && opt.onReveal(); place(); if (opt.sound && !P.dup && !P.scene) opt.sound.play("sparkle", 0.12, opt.tier); }
    function finish() { done.done = 1; place(); if (opt.onDone) opt.onDone(); }
    /* 누르면 결과로 바로. 누른 뒤 0.4초, 장면이 시작된 뒤 0.3초는 무시 (상자를 누른 손가락이 두 번 닿거나 놀라서 눌러도 안 넘어가게) */
    function skip() {
      if (dead || !P || done.done || t < SKIP_AFTER || P.scene && t >= P.charge && t < P.sceneAt + SCENE_GUARD) return false;
      if (riser) { try { riser(); } catch (e) {} riser = null; }
      ps = []; rings = []; shake = 0; t = P.total; done.land = done.burst = 1; done.rung = 9; done.cue = 99; done.scene = 1;
      if (!done.reveal) reveal(); finish();
      many(P.drift * 1.5, function () { add("ember", { x: prize.x + R(-0.8, 0.8) * prize.s, y: prize.y + R(-0.5, 0.6) * prize.s, vx: R(-10, 10), vy: -R(18, 50), life: R(1200, 2600), s: R(4, 10), c: pick(tp), ph: rnd() * 6, a: 0.85 }); }); if (P.pillar) many(10, feather);
      return true;
    }
    function slowCheck(dt) { dts.push(dt); if (dts.length > SLOW_N) dts.shift(); if (!slow && dts.length === SLOW_N && dts.reduce(function (a, b) { return a + b; }, 0) / SLOW_N > SLOW_MS) { slow = true; q = 0.5; ps = ps.filter(function (p, i) { return i % 2; }); fit(); } }
    function tick(now) {
      if (dead) return; raf = root.requestAnimationFrame(tick);
      var dt = last ? now - last : 16; last = now; if (dt > 400) dt = 16;   /* 다른 앱에 다녀옴 */
      slowCheck(dt); if (hist.length < 2000) hist.push(dt);
      var w0 = root.performance ? performance.now() : 0; try { step(Math.min(dt, 50)); if (!dead) draw(); } catch (e) { stop(); if (opt.onError) opt.onError(e); return; }
      if (!dead) { work += (root.performance ? performance.now() : 0) - w0; frames++; }
    }
    function stop() { if (dead) return; dead = true; if (raf) root.cancelAnimationFrame(raf); root.removeEventListener("resize", fit); if (riser) { try { riser(); } catch (e) {} } ps = []; rings = []; c.width = c.height = 0; c.remove(); }
    /* 빛 그림 준비. 기다리는 동안 다섯 등급 것을 모두 한 장면에 하나씩 만들어 둠 (도중에 한꺼번에 만들면 멈칫함) */
    function level1(x, out) { ["glow", "star", "wedge", "cloud", "streak"].forEach(function (k) { out.push(function () { spr(k, x); }); }); [0.3, 0.5, 0.7].forEach(function (z) { out.push(function () { spr("haze", x, z); }); }); out.push(function () { spr("glow", x, 2); }, function () { spr("ring", x, 0.8); }); if (opt.kind === "hidden") out.push(function () { tintRune(x); }); return out; }
    function waitJobs() { var o = []; TP.forEach(function (l) { level1(l[0], o); level1(l[1], o); o.push(function () { spr("rayB", l[0], 0.8); }, function () { spr("star", l[2]); spr("streak", l[2]); }, function () { spr("rayB", l[1], 0.8); }); }); return o; }
    function endJobs() {
      var o = [function () { spr("rayA", opt.kind === "hidden" && !P.dup && !P.pillar ? "rainbow" : tp[1], 0.7); }, function () { spr("rayB", kp[1], 0.8); }, function () { spr("glow", tp[2]); spr("glow", tp[2], 1.5); }, function () { spr("haze", mix(tp[0], WHITE, 0.2), 0.6); }];
      if (P.pillar || P.beam) o.push(function () { spr("pillar", tp[1], 1.1); }, function () { spr("pillar", tp[0], 1.4); }, function () { featherSpr(); spr("haze", tp[1], 0.6); });
      if (opt.kind === "hidden") { o.push(function () { spr("ring", "rainbow", 0.8); }); }
      return o;
    }
    function ready() { if (!P.dup) K.bits.forEach(function (k) { tp.concat(kp, [K.curl]).forEach(function (c) { bitSpr(k, c); }); }); level1(tp[0], level1(tp[1], endJobs())).concat([function () { spr("rayB", tp[0], 0.8); }]).forEach(function (j) { j(); }); }
    if (isBox) { [0, 1].forEach(function (i) { spr("haze", kp[i], 0.3); spr("haze", kp[i], 0.5); }); kp.forEach(function (c) { spr("star", c); }); spr("ring", kp[0], 0.8); jobs = artJobs(opt.art).concat(waitJobs()); }
    fit(); if (!opt.wait) go(); root.addEventListener("resize", fit);
    if (!opt.manual) raf = root.requestAnimationFrame(tick);
    return { plan: P, canvas: c, go: function (o) { if (!go(o)) return false; this.plan = P; return true; }, press: press, waited: function () { return wt; }, skip: skip, stop: stop, time: function () { return t; }, count: function () { return ps.length; },
      advance: function (ms) { while (ms > 0 && !dead) { step(Math.min(16, ms)); ms -= 16; } if (!dead) draw(); }, slowCheck: slowCheck, quality: function () { return q; },
      stats: function () { return { frames: hist.length, avg: hist.reduce(function (a, b) { return a + b; }, 0) / (hist.length || 1), work: work / (frames || 1), slow: slow }; } };
  }
  /* 장면 그림 미리 불러오기. 어느 등급이 나올지와 상관없이 있는 것을 모두 (기다리는 동안 한 장면에 하나씩, 룰렛은 도는 동안) */
  var ART = {};
  function artImg(u, fn, bad) {
    var a = ART[u] || (ART[u] = { ok: false, f: [], im: null });
    if (a.ok) { if (fn) fn(a.im); return; } if (fn) a.f.push(fn); if (a.im) return;
    var im = a.im = new Image(); function ok() { a.ok = true; a.f.splice(0).forEach(function (f) { f(im); }); }
    im.onload = function () { if (im.decode) im.decode().then(ok, ok); else ok(); }; im.onerror = function () { delete ART[u]; }; im.src = u;
  }
  function artJobs(art) { var l = {}, o = []; if (art && SC) Object.keys(SC.LIST).forEach(function (k) { SC.LIST[k].art.forEach(function (n) { var u = art(n); if (u && !l[u]) { l[u] = 1; o.push(function () { artImg(u); }); } }); }); return o; }
  function preload(art) { try { artJobs(art).forEach(function (j) { j(); }); } catch (e) {} }
  /* 큰 빛살 그림은 처음 만들 때 수십 ms 걸림 → 장비 화면이 한가할 때 미리 */
  function warm() { try { getMap("rayA"); getMap("rayB"); getMap("pillar"); getMap("ring"); getMap("cloud"); } catch (e) {} }

  var BoxFx = { KINDS: KINDS, TIERS: TIERS, FLASH_MAX: FLASH_MAX, MAX_P: MAX_P, SKIP_AFTER: SKIP_AFTER, SCENE_GUARD: SCENE_GUARD, PRESS: PRESS, STEP: STEP, SLOW_MS: SLOW_MS, plan: plan, play: play, warm: warm, preload: preload, spr: spr, art: artImg, drawn: drawnBox };
  if (typeof module !== "undefined" && module.exports) module.exports = BoxFx;
  else root.BoxFx = BoxFx;
})(this);
