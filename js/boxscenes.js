/* 전설 전용 등장 장면 (v28). js/boxfx.js 가 부름: 빛이 전설까지 오름 → 어두워짐 → 여기 장면 → 그림자 → 공개.
   - LIST 는 옷 id 로 찾는 표. 표에 없는 전설은 빛기둥 연출로 나옴. 새 장면: 여기 한 줄 + back/front 그리기.
   - 그림: assets/raw/cut.<이름>.png → tools/cutout.py → 바로 쓰임 (코드 수정 없음). 없으면 stand() 가 대신 그림.
     움직이는 것(ship·dragon·crane)은 오른쪽을 보게 그림. 왼쪽을 보는 그림이 오면 FACE 만 -1 로.
     배경(sea·aurora·moon·galaxy)은 화면을 꽉 채우고 넘치는 쪽은 잘림 (세로 그림이 좋음).
   - 장면은 모두 시간 s(ms)만으로 그려짐 (상태 없음) → 건너뛰기·느린 기기에서도 어긋나지 않음 */
(function (root) {
  "use strict";
  var MS = 2250;
  var FACE = { ship: 1, dragon: 1, crane: 1 };
  /* 거북선 그림에서 용 입과 포구멍의 자리, 물에 잠기는 높이 (가로, 세로 0~1). 새 그림에 맞춰 여기만 고치면 됨 */
  var SHIP = { head: [0.965, 0.53], guns: [[0.37, 0.752], [0.529, 0.757], [0.746, 0.742]], water: 0.87 };
  /* art: 쓰는 그림. shots: 포를 쏘는 때. cues: [ms, 소리, 값]. drift: 결과 화면에 떨어지는 것 */
  var LIST = {
    "joseon-general": { name: "조선 대장군", emoji: "⚔️", label: "밤바다와 거북선", draw: "sea", ms: MS, art: ["sea", "ship"], shots: [560, 1400, 1760], drift: "feather", cues: [[0, "sea"], [40, "drum", 0], [400, "drum", 0], [560, "cannon", 0.4], [1100, "drum", 1], [1400, "cannon", 0.8], [1760, "cannon", 1]] },
    "aurora-knight": { name: "오로라 용기사", emoji: "🐉", label: "오로라와 용", draw: "aurora", ms: MS, art: ["aurora", "dragon"], shots: [], jolt: [1640], drift: "snow", cues: [[0, "wind", 2.4], [300, "roar", 0.4], [1250, "roar", 1]] },
    "galaxy-queen": { name: "은하수 여왕", emoji: "🌌", label: "은하수와 초승달", draw: "galaxy", ms: MS, art: ["galaxy"], shots: [], drift: "stardust", cues: [[0, "chime", 0], [700, "chime", 1], [1400, "chime", 2]] },
    "cherry-fairy": { name: "벚꽃 선녀", emoji: "🌸", label: "보름달과 학", draw: "cherry", ms: MS, art: ["moon", "crane"], shots: [], drift: "petal", cues: [[0, "pluck", 0], [750, "pluck", 1], [1300, "wind", 1.4], [1500, "pluck", 2]] }
  };

  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(a, b, x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function outBack(x, k) { x = cl(x) - 1; return 1 + (k + 1) * x * x * x + k * x * x; }
  function fr(i, k) { var v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }   /* 번호마다 정해진 0~1 값 */
  function wrap(x, n) { return ((x % n) + n) % n; }

  /* ───── 대신 쓰는 그림 ───── */
  var DR = {};
  function cv(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function stand(id) {
    if (DR[id]) return DR[id];
    var o = cv.apply(null, { ship: [900, 620], dragon: [1000, 560], crane: [640, 440] }[id] || [540, 1170]), g = o.getContext("2d"), W = o.width, H = o.height, i, k;
    g.lineJoin = g.lineCap = "round";
    function lg(x0, y0, x1, y1, st) { var q = g.createLinearGradient(x0, y0, x1, y1); st.forEach(function (c, n) { q.addColorStop(n / (st.length - 1), c); }); return q; }
    function rg(x, y, r, st) { var q = g.createRadialGradient(x, y, 0, x, y, r); st.forEach(function (c, n) { q.addColorStop(n / (st.length - 1), c); }); return q; }
    function shape(p, fill, line, w) { g.beginPath(); g.moveTo(p[0], p[1]); for (var n = 2; n < p.length; n += 4) g.quadraticCurveTo(p[n], p[n + 1], p[n + 2], p[n + 3]); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w || 6; g.stroke(); } }
    function dot(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    function stars(n, h) { for (var m = 0; m < n; m++) { g.globalAlpha = 0.25 + fr(m, 1) * 0.7; dot(fr(m, 2) * W, fr(m, 3) * h, 0.7 + Math.pow(fr(m, 4), 5) * 2.4, fr(m, 5) < 0.2 ? "#ffe9c0" : "#e4efff"); } g.globalAlpha = 1; }
    function sky(st) { g.fillStyle = lg(0, 0, 0, H, st); g.fillRect(0, 0, W, H); }
    function hills(y, amp, seed, fill) { g.beginPath(); g.moveTo(0, H); for (var x = 0; x <= W; x += 18) g.lineTo(x, y - amp * (0.5 + 0.5 * Math.sin(x * 0.013 + seed)) * (0.6 + 0.4 * Math.sin(x * 0.031 + seed * 2)) - fr(x, seed) * amp * 0.12); g.lineTo(W, H); g.fillStyle = fill; g.fill(); }
    var INK = "#1a1420";
    if (id === "ship") {
      /* 돛 둘 */
      [[300, 0], [520, 1]].forEach(function (m) { var x = m[0]; g.fillStyle = "#3b2416"; g.fillRect(x - 6, 20, 12, 260); shape([x - 78, 44, x, 26, x + 84, 40, x + 96, 130, x + 82, 226, x, 238, x - 74, 222, x - 60, 130, x - 78, 44], lg(x - 80, 0, x + 90, 0, ["#e9d7b0", "#c9a878", "#8f6a45"]), INK, 6); g.strokeStyle = "rgba(60,36,20,.65)"; g.lineWidth = 5; [82, 124, 168].forEach(function (y) { g.beginPath(); g.moveTo(x - 68, y); g.lineTo(x + 88, y - 2); g.stroke(); }); });
      /* 꼬리 */
      shape([120, 360, 60, 330, 34, 262, 92, 300, 150, 318], "#4e7a4a", INK, 7);
      /* 거북 등딱지 지붕과 쇠못 */
      var roof = [108, 400, 130, 276, 420, 262, 700, 258, 770, 400, 440, 424, 108, 400];
      for (i = 0; i < 13; i++) { var sx = 170 + i * 46, sy = 300 - Math.sin((i + 0.6) / 13.2 * Math.PI) * 26; g.beginPath(); g.moveTo(sx - 10, sy + 12); g.lineTo(sx + 3, sy - 36); g.lineTo(sx + 14, sy + 12); g.fillStyle = "#d8dfea"; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); }
      shape(roof, lg(0, 262, 0, 420, ["#6f9c62", "#3d6b4a", "#1f3d33"]), INK, 8);
      g.save(); g.beginPath(); g.moveTo(108, 400); g.quadraticCurveTo(130, 276, 420, 262); g.quadraticCurveTo(700, 258, 770, 400); g.quadraticCurveTo(440, 424, 108, 400); g.clip();
      for (k = 0; k < 4; k++) for (i = 0; i < 15; i++) { var hx = 90 + i * 52 + (k % 2) * 26, hy = 290 + k * 34; g.beginPath(); for (var q = 0; q < 6; q++) { var a = q * Math.PI / 3; g[q ? "lineTo" : "moveTo"](hx + Math.cos(a) * 26, hy + Math.sin(a) * 18); } g.closePath(); g.strokeStyle = "rgba(14,32,28,.7)"; g.lineWidth = 4; g.stroke(); g.fillStyle = "rgba(220,255,200,.1)"; g.fill(); dot(hx, hy - 3, 4, "#e6d9a0"); }
      g.restore();
      /* 배 몸통 */
      shape([84, 396, 440, 428, 812, 380, 800, 520, 690, 566, 420, 590, 190, 562, 104, 510, 84, 396], lg(0, 390, 0, 580, ["#b0713c", "#7a4522", "#3c2012"]), INK, 8);
      g.strokeStyle = "rgba(40,18,8,.5)"; g.lineWidth = 4; [456, 496, 534].forEach(function (y, n) { g.beginPath(); g.moveTo(100 + n * 16, y - 8); g.quadraticCurveTo(430, y + 24, 790 - n * 30, y - 22); g.stroke(); });
      g.strokeStyle = "#e0b04a"; g.lineWidth = 7; g.beginPath(); g.moveTo(90, 412); g.quadraticCurveTo(440, 442, 806, 396); g.stroke();
      SHIP.guns.forEach(function (p) { var x = p[0] * W, y = p[1] * H; dot(x, y, 22, INK); dot(x, y, 16, "#55606e"); dot(x, y, 10, "#0c0e14"); });
      g.strokeStyle = INK; for (i = 0; i < 7; i++) { var ox = 200 + i * 78; g.lineWidth = 12; g.strokeStyle = INK; g.beginPath(); g.moveTo(ox, 500); g.lineTo(ox - 54, 606); g.stroke(); g.lineWidth = 6; g.strokeStyle = "#c58a50"; g.stroke(); }
      /* 용머리 */
      shape([748, 400, 770, 300, 800, 236, 850, 206, 884, 226, 900, 244, 892, 262, 858, 270, 846, 282, 862, 340, 806, 410, 780, 420, 748, 400], lg(760, 210, 880, 400, ["#7fc07a", "#3f8a55", "#235540"]), INK, 7);
      shape([800, 232, 776, 196, 744, 190, 770, 216, 786, 250], "#f0c75a", INK, 5); shape([826, 214, 814, 176, 786, 160, 800, 190, 808, 224], "#f0c75a", INK, 5);
      dot(838, 232, 10, "#fff"); dot(841, 232, 5, "#b3161f"); g.strokeStyle = "#fff4d8"; g.lineWidth = 6; g.beginPath(); g.moveTo(850, 270); g.lineTo(896, 254); g.stroke();
      shape([766, 330, 740, 306, 716, 312, 742, 336, 758, 366], "#e0533a", INK, 4);
    } else if (id === "dragon") {
      var pts = []; for (i = 0; i <= 60; i++) { var u = i / 60; pts.push([60 + u * 760, 320 + Math.sin(u * 7.4 + 0.5) * 92 * (1 - u * 0.35) - u * 60, 8 + Math.sin(Math.pow(u, 0.75) * Math.PI) * 46 + u * 14]); }
      function wing(x, y, s, c) { g.save(); g.translate(x, y); g.scale(s, s); shape([0, 0, -50, -190, -190, -262, -150, -190, -172, -120, -110, -130, -104, -66, -50, -70, 0, 0], c, "#0b2440", 7); g.strokeStyle = "rgba(210,250,255,.6)"; g.lineWidth = 5; [[-190, -262], [-172, -120], [-104, -66]].forEach(function (p) { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-60, -110, p[0], p[1]); g.stroke(); }); g.restore(); }
      wing(560, 240, 0.85, lg(-190, -260, 0, 0, ["#8de8ff", "#2c78b8", "#1b4a86"]));
      [[12, "#0b2440"], [0, 0]].forEach(function (pass) { pts.forEach(function (p, n) { var m = n / 60; dot(p[0], p[1], p[2] + pass[0] * 0.6, pass[1] || "rgb(" + (30 + m * 40 | 0) + "," + (110 + m * 70 | 0) + "," + (170 + m * 50 | 0) + ")"); }); });
      pts.forEach(function (p, n) { if (n % 2) return; g.globalAlpha = 0.8; g.fillStyle = "#c8f4ff"; g.beginPath(); g.ellipse(p[0] + 2, p[1] + p[2] * 0.5, p[2] * 0.3, p[2] * 0.42, 0.3, 0, 7); g.fill(); g.globalAlpha = 1; if (n > 6 && n < 58) { g.fillStyle = "#e6fbff"; g.strokeStyle = "#0b2440"; g.lineWidth = 3; g.beginPath(); g.moveTo(p[0] - 14, p[1] - p[2] + 4); g.lineTo(p[0] - 12, p[1] - p[2] - 22); g.lineTo(p[0] + 12, p[1] - p[2] + 5); g.fill(); g.stroke(); } });
      wing(500, 290, 1.12, lg(-190, -260, 0, 0, ["#bdf6ff", "#49a8dd", "#2460a4"]));
      shape([60, 330, 20, 286, 0, 300, 18, 330, 4, 372, 40, 366, 66, 340], "#bdf6ff", "#0b2440", 5);
      /* 머리 */
      shape([790, 250, 782, 176, 850, 160, 900, 150, 976, 206, 1000, 224, 984, 242, 930, 250, 900, 252, 940, 276, 900, 300, 800, 320, 790, 250], lg(790, 160, 900, 310, ["#8fe6f8", "#3f9fd0", "#235f9c"]), "#0b2440", 7);
      [[840, 168, 770, 100, 690, 88, 752, 136, 800, 190], [872, 160, 826, 78, 762, 46, 804, 110, 836, 168]].forEach(function (p) { shape(p, "#eafcff", "#0b2440", 5); });
      dot(892, 204, 13, "#fff6c0"); dot(897, 204, 6, "#0b1830"); g.fillStyle = "#fff"; for (i = 0; i < 4; i++) { g.beginPath(); g.moveTo(916 + i * 18, 246 - i * 2); g.lineTo(922 + i * 18, 262 - i * 3); g.lineTo(930 + i * 18, 244 - i * 2); g.fill(); }
    } else if (id === "crane") {
      var WH = lg(0, 80, 0, 330, ["#ffffff", "#e3ecf7"]), LN = "#33415e";
      g.strokeStyle = "#2a3348"; g.lineWidth = 8; [[150, 262, 18, 300], [158, 274, 26, 320]].forEach(function (p) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); });
      shape([300, 230, 240, 90, 120, 18, 130, 70, 96, 64, 130, 116, 110, 124, 190, 190, 230, 250, 300, 230], WH, LN, 5);
      [[120, 18, 130, 70, 160, 92], [96, 64, 130, 116, 170, 128], [110, 124, 160, 172, 196, 170]].forEach(function (p) { shape([p[0], p[1], p[2], p[3], p[4], p[5], (p[0] + p[4]) / 2 + 14, (p[1] + p[5]) / 2 - 12, p[0], p[1]], "#222a3c"); });
      shape([130, 262, 200, 210, 320, 206, 420, 210, 440, 240, 400, 292, 260, 296, 170, 296, 130, 262], WH, LN, 5);
      shape([410, 250, 480, 236, 520, 184, 536, 160, 566, 166, 578, 182, 560, 190, 530, 262, 424, 282, 404, 270, 410, 250], WH, LN, 5);
      shape([424, 268, 500, 246, 538, 190, 552, 186, 552, 198, 520, 258, 430, 282, 416, 280, 424, 268], "#222a3c");
      shape([572, 170, 600, 176, 634, 190, 600, 190, 574, 188, 568, 178, 572, 170], "#e2b04a", LN, 4); g.fillStyle = "#d92b3a"; g.beginPath(); g.ellipse(554, 163, 14, 7, 0.2, 0, 7); g.fill(); dot(560, 176, 4, "#141a28");
      shape([330, 236, 330, 100, 250, 14, 262, 70, 226, 60, 250, 122, 224, 124, 270, 190, 290, 254, 330, 236], WH, LN, 5);
      [[250, 14, 262, 70, 288, 92], [226, 60, 250, 122, 284, 130], [224, 124, 262, 178, 292, 172]].forEach(function (p) { shape([p[0], p[1], p[2], p[3], p[4], p[5], (p[0] + p[4]) / 2 + 14, (p[1] + p[5]) / 2 - 12, p[0], p[1]], "#222a3c"); });
    } else if (id === "sea") {
      sky(["#070b22", "#12204a", "#2c4478", "#56709c", "#0d1c38", "#050b1c"]); stars(150, H * 0.5);
      g.fillStyle = rg(390, 250, 230, ["rgba(255,244,210,.6)", "rgba(190,210,255,.18)", "rgba(190,210,255,0)"]); g.fillRect(0, 0, W, 600); dot(390, 250, 56, "#fff6dc"); dot(372, 236, 10, "#efe2bd"); dot(404, 268, 14, "#efe2bd");
      hills(H * 0.565, 70, 1.2, "#1a2b50"); hills(H * 0.57, 40, 3.1, "#101d3a"); g.fillStyle = lg(0, H * 0.56, 0, H, ["#26406c", "#12264a", "#060d20"]); g.fillRect(0, H * 0.56, W, H);
      for (i = 0; i < 60; i++) { g.globalAlpha = 0.1 + fr(i, 7) * 0.35; g.fillStyle = "#ffeec2"; var ry = H * 0.565 + Math.pow(fr(i, 8), 1.5) * 420; g.fillRect(390 + (fr(i, 9) - 0.5) * (50 + (ry - H * 0.56) * 0.5), ry, 20 + fr(i, 6) * 50, 3); } g.globalAlpha = 1;
    } else if (id === "aurora") {
      sky(["#030a1e", "#07203a", "#0b3550", "#16506a", "#0a2238"]); stars(170, H * 0.7); g.globalCompositeOperation = "lighter";
      [[0.2, "70,255,170", 0], [0.34, "60,220,255", 2], [0.45, "170,110,255", 4]].forEach(function (b) { for (var x = -10; x < W; x += 5) { var y = H * b[0] + Math.sin(x * 0.011 + b[2]) * 70 + Math.sin(x * 0.027 + b[2] * 2) * 26, h = 250 + Math.sin(x * 0.05 + b[2]) * 60, a = 0.16 + 0.16 * Math.sin(x * 0.021 + b[2] * 3) + fr(x, b[2]) * 0.08; g.fillStyle = lg(0, y - h, 0, y + 40, ["rgba(" + b[1] + ",0)", "rgba(" + b[1] + "," + (a * 0.6).toFixed(3) + ")", "rgba(" + b[1] + "," + (a * 1.5).toFixed(3) + ")", "rgba(" + b[1] + ",0)"]); g.fillRect(x, y - h, 5.5, h + 40); } });
      g.globalCompositeOperation = "source-over"; hills(H * 0.84, 190, 2.2, "#1c4663"); hills(H * 0.9, 130, 0.4, "#123149"); hills(H * 0.97, 90, 5, "#dcefff");
    } else if (id === "galaxy") {
      sky(["#0a0626", "#1c1050", "#33207a", "#1a1250", "#070518"]); g.globalCompositeOperation = "lighter";
      for (i = 0; i < 90; i++) { var gu = fr(i, 1), off = (fr(i, 2) + fr(i, 3) - 1) * 170, gx = gu * W * 1.2 - 50 + off * 0.6, gy = H * (0.86 - gu * 0.74) + off; g.fillStyle = rg(gx, gy, 70 + fr(i, 4) * 120, [["rgba(255,170,230,.15)", "rgba(140,170,255,.16)", "rgba(190,130,255,.16)"][i % 3], "rgba(90,60,200,0)"]); g.fillRect(gx - 200, gy - 200, 400, 400); }
      g.globalCompositeOperation = "source-over"; stars(240, H); for (i = 0; i < 420; i++) { gu = fr(i, 11); off = (fr(i, 12) + fr(i, 13) + fr(i, 14) - 1.5) * 150; g.globalAlpha = 0.3 + fr(i, 15) * 0.6; dot(gu * W * 1.1 - 20 + off * 0.6, H * (0.86 - gu * 0.74) + off, 0.6 + fr(i, 16) * 1.3, "#fff"); } g.globalAlpha = 1;
    } else {
      sky(["#141033", "#33235e", "#6a4585", "#a8688f", "#3a2450"]); stars(90, H * 0.6);
      g.fillStyle = rg(270, 430, 420, ["rgba(255,240,205,.75)", "rgba(255,200,210,.28)", "rgba(255,190,220,0)"]); g.fillRect(0, 0, W, 900); dot(270, 430, 178, "#fff3d2"); g.globalAlpha = 0.5; [[210, 380, 34], [320, 360, 22], [300, 480, 46], [200, 490, 20], [370, 440, 18]].forEach(function (p) { dot(p[0], p[1], p[2], "#f0dcae"); }); g.globalAlpha = 1;
      g.strokeStyle = "#2a1730"; [[W + 20, 90, 380, 60, 250, 150, 16], [W + 20, 110, 440, 190, 360, 250, 10], [-20, H - 250, 120, H - 300, 220, H - 220, 14]].forEach(function (b) { g.lineWidth = b[6]; g.beginPath(); g.moveTo(b[0], b[1]); g.quadraticCurveTo(b[2], b[3], b[4], b[5]); g.stroke(); });
      [[500, 90], [430, 80], [350, 92], [270, 140], [460, 160], [390, 226], [40, H - 280], [120, H - 280], [200, H - 236], [520, 30]].forEach(function (c, n) { for (var m = 0; m < 26; m++) { g.globalAlpha = 0.9; dot(c[0] + (fr(m, n) - 0.5) * 120, c[1] + (fr(m, n + 20) - 0.5) * 80, 6 + fr(m, n + 40) * 11, ["#ffc3da", "#ff9fc4", "#ffe3ee"][m % 3]); } }); g.globalAlpha = 1; hills(H * 0.96, 110, 4, "#24142f");
    }
    return DR[id] = o;
  }
  /* 꽃잎 */
  function petal() {
    if (DR.petal) return DR.petal;
    var o = cv(40, 48), g = o.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 48); q.addColorStop(0, "#fff0f6"); q.addColorStop(0.6, "#ffb7d3"); q.addColorStop(1, "#f2769f");
    g.fillStyle = q; g.beginPath(); g.moveTo(20, 46); g.bezierCurveTo(-4, 30, 0, 4, 14, 3); g.lineTo(20, 10); g.lineTo(26, 3); g.bezierCurveTo(40, 4, 44, 30, 20, 46); g.fill(); return DR.petal = o;
  }
  /* 초승달 */
  function crescent() {
    if (DR.cres) return DR.cres;
    var o = cv(400, 400), g = o.getContext("2d"), q = g.createLinearGradient(60, 40, 260, 380); q.addColorStop(0, "#fffbe8"); q.addColorStop(0.6, "#ffe29a"); q.addColorStop(1, "#f7b6e0");
    g.fillStyle = q; g.beginPath(); g.arc(200, 200, 180, 0, 7); g.fill(); g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(262, 156, 158, 0, 7); g.fill(); return DR.cres = o;
  }

  /* ───── 그리기 ─────
     K: { g, W, H, q(입자 비율), img(이름), dab, spr, p: 옷 자리 {x, y, s} } */
  function size(im) { return [im.naturalWidth || im.width || 1, im.naturalHeight || im.height || 1]; }
  function cover(K, id, zoom, dx, dy) { var im = K.img(id), z = size(im), k = Math.max(K.W / z[0], K.H / z[1]) * zoom; K.g.globalAlpha = 1; K.g.drawImage(im, (K.W - z[0] * k) / 2 + dx, (K.H - z[1] * k) / 2 + dy, z[0] * k, z[1] * k); }
  /* 밤 장면에 어울리게 어둡게 물들인 그림 (한 번 만들어 둠) */
  var SH = [];
  function shade(im, col) { for (var i = 0; i < SH.length; i++) if (SH[i][0] === im) return SH[i][1]; var z = size(im), o = cv(z[0], z[1]), g = o.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "source-atop"; g.fillStyle = col; g.fillRect(0, 0, z[0], z[1]); SH.push([im, o]); return o; }
  /* 배 앞을 덮는 물: 바다 그림의 아랫부분을 물결 모양으로 오려 조금씩 흔들리게 다시 그림 → 그림 풍이 그대로 이어짐 */
  function swell(K, s, y, amp, len, sp, zoom, dx) {
    var g = K.g, x; function yy(v) { return y + Math.sin(v / len + s * sp) * amp + Math.sin(v / len * 2.3 - s * sp * 1.4) * amp * 0.4; }
    g.save(); g.beginPath(); g.moveTo(-30, K.H + 30); for (x = -30; x <= K.W + 30; x += 10) g.lineTo(x, yy(x)); g.lineTo(K.W + 30, K.H + 30); g.clip();
    cover(K, "sea", zoom, dx + Math.sin(s * sp) * amp * 0.7, Math.cos(s * sp * 1.2) * amp * 0.45); g.restore(); return yy;
  }
  /* 배 둘레의 물거품 */
  function foam(K, s, yy, x, w, a) { for (var i = 0; i < 16 * K.q; i++) { var u = (i + 0.5) / (16 * K.q) * 2 - 1, px = x + u * w * 0.47 + Math.sin(s / 160 + i * 2) * 3, z = w * (0.06 + fr(i, 3) * 0.07); K.dab(K.spr("cloud", [206, 224, 232], 0), px, yy(px) + w * 0.006, z * 1.9, z * 0.6, a * (0.6 + 0.4 * Math.sin(s / 130 + i * 1.7)), 0); } }
  /* 몸이 물결치는 그림 (용): 세로로 잘라 꼬리 쪽일수록 크게 위아래로 흔듦 */
  function swim(K, id, x, y, w, dir, rot, s, amp) {
    var im = K.img(id), z = size(im), h = w * z[1] / z[0], g = K.g, n = 30, i; dir *= FACE[id];
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(dir, 1); g.globalAlpha = 1;
    for (i = 0; i < n; i++) { var u = i / n, e = i < n - 1 ? 0.8 / w : 0; g.drawImage(im, u * z[0], 0, (1 / n + e) * z[0], z[1], (u - 0.5) * w, -h / 2 + Math.sin(u * 4.6 - s / 120) * amp * w * (1.25 - u), (1 / n + e) * w, h); }
    g.restore();
  }
  /* 움직이는 그림. ay: 그림에서 (x, y) 에 놓일 높이 0~1. 돌려주는 함수는 그림 속 자리 → 화면 자리 */
  function put(K, id, x, y, w, dir, rot, ay, alpha, sy) {
    var im = K.img(id), z = size(im), h = w * z[1] / z[0] * (sy || 1), g = K.g; dir *= FACE[id]; if (id === "ship") im = shade(im, "rgba(14,30,52,.3)");
    function at(u, v) { var a = (u - 0.5) * w * dir * FACE[id], b = (v - ay) * h; return [x + a * Math.cos(rot) - b * Math.sin(rot), y + a * Math.sin(rot) + b * Math.cos(rot)]; }
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(dir, 1); g.globalAlpha = alpha == null ? 1 : alpha; g.drawImage(im, -w / 2, -h * ay, w, h); g.restore(); g.globalAlpha = 1; return at;
  }
  function add(K, fn) { K.g.globalCompositeOperation = "lighter"; fn(); K.g.globalCompositeOperation = "source-over"; }
  /* 화면 한가운데를 덮는 연기·얼음 안개. inn: 차오름 0~1, out: 바깥으로 걷힘 0~1 */
  function cover2(K, n, inn, out, s, c1, c2, al) {
    if (inn <= 0 || out >= 1) return;
    n = Math.round(n * K.q);
    K.dab(K.spr("haze", c2, 0), K.W / 2, K.p.y + 60, K.W * 3.2, K.H * 1.5, al * inn * 1.5 * (1 - out) * (1 - out));
    for (var i = 0; i < n; i++) {
      var a = fr(i, 1) * 6.283, r = Math.sqrt(fr(i, 2)) * 0.62 * (1 + out * (1 + fr(i, 5))), z = K.W * (0.5 + fr(i, 3) * 0.55) * (0.5 + 0.5 * inn) * (1 + out * 0.5);
      K.dab(K.spr(i % 3 ? "cloud" : "haze", i % 2 ? c1 : c2, 0), K.W / 2 + Math.cos(a) * r * K.W + Math.sin(s / 700 + i) * 8, K.p.y + 20 + Math.sin(a) * r * K.H * 0.6 - s * 0.006, z, z * 0.85, al * ss(fr(i, 4) * 0.6, fr(i, 4) * 0.6 + 0.4, inn) * Math.pow(1 - out, 1.6), fr(i, 6) * 6 + s / 3000);
    }
  }
  var SMOKE = [186, 194, 208], SMOKE2 = [118, 128, 150], ICE = [214, 246, 255], ICE2 = [128, 206, 240], FIRE = [255, 176, 72];

  var DRAW = {
    sea: {
      back: function (K, s) {
        var W = K.W, H = K.H, g = K.g;
        /* 수평선은 바다 그림의 위에서 0.555. 달과 물결은 그림에 있는 것을 씀 */
        var dx = 10 - s * 0.008, zm = 1.06, im = size(K.img("sea")), k = Math.max(W / im[0], H / im[1]) * zm, hz = (H - im[1] * k) / 2 + im[1] * k * 0.555, yy;
        cover(K, "sea", zm, dx, 0);
        var far = function (v) { return [W * (-0.45 + (v - 20) / 1080 * 1.9), hz + H * 0.058 + Math.sin(v / 210) * 4, W * 0.66, 1, Math.sin(v / 260) * 0.03]; };
        var near = function (v) { return [W * (2.05 - (v - 1080) / 1200 * 2.75), hz + H * 0.225 + Math.sin(v / 230) * 12, W * 1.72, -1, Math.sin(v / 290 + 1) * 0.035]; };
        if (s < 1150) { ship(K, s, far, 0, 1150); yy = swell(K, s, hz + H * 0.055, 2.5, 34, -0.0026, zm, dx); foam(K, s, yy, far(s)[0], W * 0.6, 0.5); }
        if (s > 1060) { ship(K, s, near, 1060, 9999); yy = swell(K, s, hz + H * 0.212, 8, 80, -0.0032, zm, dx); foam(K, s, yy, near(s)[0], W * 1.5, 0.75); }
        /* 포를 쏘는 순간 바다와 하늘이 잠깐 붉게 */
        add(K, function () { LIST["joseon-general"].shots.forEach(function (t0, i) { var u = (s - t0) / 260; if (u < 0 || u > 1) return; K.dab(K.spr("haze", FIRE, 0.3), W / 2, H * 0.55, H * 1.1, H * 0.9, (i ? 0.34 : 0.14) * ss(0, 0.2, u) * (1 - u)); }); });
        g.globalAlpha = 1;
      },
      front: function (K, s, out) { cover2(K, 34, ss(1780, 2250, s), out, s, SMOKE, SMOKE2, 0.85); }
    },
    aurora: {
      back: function (K, s) {
        var W = K.W, H = K.H;
        cover(K, "aurora", 1.1, 14 - s * 0.01, 8 - s * 0.004);
        add(K, function () { for (var i = 0; i < 7; i++) { var c = [[90, 255, 180], [80, 220, 255], [180, 120, 255]][i % 3]; K.dab(K.spr("haze", c, 0.3), W * (i / 6) + Math.sin(s / 520 + i * 1.7) * 34, H * (0.26 + 0.05 * Math.sin(s / 610 + i)), W * 0.4, H * 0.7, (0.16 + 0.12 * Math.sin(s / 300 + i * 2.1)) * (K.has("aurora") ? 0.4 : 1), 0.12 * Math.sin(i + s / 900)); } });
        if (s < 1080) { var u = (s - 40) / 1000, x = W * (-0.35 + 1.7 * u); swim(K, "dragon", x, H * (0.3 - 0.07 * Math.sin(u * 3.1)) + Math.sin(s / 150) * 6, W * 0.56, 1, -0.12 + u * 0.2 + Math.sin(s / 190) * 0.04, s, 0.016); trail(K, s, 1, function (v) { var m = (v - 40) / 1000; return [W * (-0.35 + 1.7 * m) - W * 0.2, H * (0.3 - 0.07 * Math.sin(m * 3.1))]; }, 40, 0.5); }
        if (s > 1060) { var near = function (v) { var m = (v - 1060) / 1150; return [W * (2 - 2.75 * m), H * (0.34 + 0.2 * m - 0.06 * Math.sin(m * 3.1))]; }, p = near(s); trail(K, s, -1, near, 1060, 1.5); swim(K, "dragon", p[0], p[1] + Math.sin(s / 170) * 14, W * 1.8, -1, -0.08 + Math.sin(s / 230) * 0.06, s, 0.014); }
      },
      front: function (K, s, out) {
        var n = Math.round(46 * K.q), k = ss(900, 1900, s) * (1 - out);
        cover2(K, 30, ss(1760, 2250, s), out, s, ICE, ICE2, 0.5);
        add(K, function () { for (var i = 0; i < n; i++) { var sp = 0.35 + fr(i, 1) * 0.75, x = wrap(fr(i, 2) * K.W * 1.6 - s * sp * (0.4 + k), K.W * 1.6) - K.W * 0.3, y = wrap(fr(i, 3) * K.H + s * 0.07 * sp, K.H); if (i % 3) K.dab(K.spr("glow", ICE), x, y, 7 + fr(i, 4) * 11, 7 + fr(i, 4) * 11, 0.75 * (1 - out)); else K.dab(K.spr("streak", ICE2), x, y, 120 + fr(i, 5) * 150, 3 + fr(i, 6) * 4, k * 0.8, Math.PI - 0.08); } });
      }
    },
    galaxy: {
      back: function (K, s) {
        var W = K.W, H = K.H, i, u;
        cover(K, "galaxy", 1.06 + s * 0.00004, 0, -s * 0.006);
        add(K, function () {
          for (i = 0; i < 34 * K.q; i++) { var tw = 0.5 + 0.5 * Math.sin(s / (130 + fr(i, 1) * 200) + i * 2); K.dab(K.spr("star", i % 3 ? [220, 230, 255] : [255, 214, 240]), fr(i, 2) * W, fr(i, 3) * H, 12 + fr(i, 4) * 26, 12 + fr(i, 4) * 26, tw * 0.9); }
          [80, 330, 560, 760, 1010, 1180, 1390, 1640, 1850].forEach(function (t0, n) { u = (s - t0) / (420 + fr(n, 1) * 200); if (u < 0 || u > 1) return; var x = W * (1.1 - fr(n, 2) * 0.7) - u * W * 0.8, y = H * (fr(n, 3) * 0.42 - 0.04) + u * H * 0.3, z = 110 + fr(n, 4) * 110, a = Math.sin(Math.PI * Math.min(1, u * 1.1)), an = Math.atan2(H * 0.3, -W * 0.8); K.dab(K.spr("streak", [190, 214, 255]), x - Math.cos(an) * z / 2, y - Math.sin(an) * z / 2, z, 9, a, an); K.dab(K.spr("star", [235, 242, 255]), x, y, 44, 44, a, 0.3); });
        });
        moon(K, s, 1);
      },
      front: function (K, s, out) { add(K, function () { var n = Math.round(60 * K.q), k = ss(900, 1700, s) * (1 - out * 0.75); for (var i = 0; i < n; i++) { var y = wrap(fr(i, 1) * K.H * 0.9 + s * (0.09 + fr(i, 2) * 0.16), K.H * 0.9) - K.H * 0.05, w = K.W * (0.16 + 0.4 * y / K.H); K.dab(K.spr(i % 4 ? "glow" : "star", i % 2 ? [255, 226, 150] : [214, 190, 255]), K.W / 2 + (fr(i, 3) * 2 - 1) * w + Math.sin(s / 400 + i) * 10, y, i % 4 ? 9 : 22, i % 4 ? 9 : 22, k * (0.4 + 0.6 * Math.abs(Math.sin(s / 180 + i)))); } }); }
    },
    cherry: {
      back: function (K, s) {
        var W = K.W, H = K.H, u;
        cover(K, "moon", 1.06 + s * 0.00003, 0, 0);
        if (s < 1200) [[0, 0, 0.36], [-0.3, -0.06, 0.24], [-0.36, 0.07, 0.2]].forEach(function (c, i) { u = (s - 20) / 1040; put(K, "crane", W * (-0.3 + c[0] + 1.95 * u), H * (0.4 + c[1] - 0.1 * u) + Math.sin(s / 170 + i) * 5, W * c[2], 1, -0.12, 0.5, 1, 1 + Math.sin(s / 105 + i * 1.3) * 0.22); });
        if (s > 940) { u = (s - 940) / 1160; put(K, "crane", W * (1.75 - 2.4 * u), H * (0.5 - 0.16 * Math.sin(u * 2.4)), W * 1.25, -1, -0.14 + 0.1 * u, 0.5, 1, 1 + Math.sin(s / 135) * 0.2); }
      },
      front: function (K, s, out) {
        var n = Math.round(150 * K.q), im = petal(), k = ss(1050, 1900, s), g = K.g;
        for (var i = 0; i < n; i++) {
          var late = fr(i, 9), a0 = fr(i, 1) * 6.283 + s * (0.0026 + fr(i, 2) * 0.003) * k * 1.6, r = (0.1 + 0.48 * fr(i, 3)) * K.W * (1 + out * 2.4), fx = wrap(fr(i, 4) * K.W * 1.3 - s * 0.1, K.W * 1.3) - K.W * 0.15, fy = wrap(fr(i, 5) * K.H + s * (0.1 + fr(i, 6) * 0.12), K.H), x = fx + (K.p.x + Math.cos(a0) * r - fx) * k, y = fy + (K.p.y + Math.sin(a0) * r * 1.15 + 20 - fy) * k, z = 9 + fr(i, 7) * 15 + (i % 7 ? 0 : 20);
          var al = (late < 0.35 ? 1 : ss(late * 1500, late * 1500 + 300, s)) * Math.pow(1 - out, 0.8); if (al <= 0.01) continue;
          g.save(); g.translate(x, y); g.rotate(s / 300 * (fr(i, 8) - 0.3) * 2 + i); g.scale(0.4 + 0.6 * Math.abs(Math.cos(s / 220 + i)), 1); K.dab(im, 0, 0, z, z * 1.2, al); g.restore();
        }
      }
    }
  };
  function ship(K, s, path, from, to) {
    var p = path(s), w = p[2], d = p[3], at = put(K, "ship", p[0], p[1], w, d, p[4] * d, SHIP.water), i, big = w > K.W, z0 = size(K.img("ship")), hr = z0[1] / z0[0];   /* hr: 그림의 세로/가로 */
    /* 용머리에서 뿜는 연기: 뿜은 때의 자리에 남아 흘러감 */
    for (i = 0; i < 12 * K.q; i++) { var age = (s % 70) + i * 70 / K.q, t0 = s - age; if (t0 < from) break; var b = path(t0), hx = b[0] + (SHIP.head[0] - 0.5) * b[2] * d, hy = b[1] + (SHIP.head[1] - SHIP.water) * b[2] * hr, u = age / 850; if (u >= 1) break; K.dab(K.spr("cloud", SMOKE, 0), hx + d * w * 0.05 * Math.sin(u * 2), hy - u * w * 0.1, w * (0.07 + u * 0.22), w * (0.07 + u * 0.2), 0.85 * ss(0, 0.1, u) * (1 - u), i); }
    LIST["joseon-general"].shots.forEach(function (t0, n) {
      if (t0 < from || t0 > to || s < t0) return; var v = (s - t0) / 900; if (v > 1) return;
      var head = n === 1, spots = head ? [SHIP.head] : big ? SHIP.guns : [SHIP.guns[1]], b0 = path(t0);
      spots.forEach(function (sp, m) {
        var q = at(sp[0], sp[1]), bx = b0[0] + (sp[0] - 0.5) * w * d, by = b0[1] + (sp[1] - SHIP.water) * w * hr, f = (s - t0 - m * 34) / 240; if (f < 0) return;
        for (i = 0; i < 7; i++) { var u = v * (0.8 + fr(i, m + n) * 0.5); if (u < 1) K.dab(K.spr("cloud", i % 2 ? SMOKE : SMOKE2, 0), bx + (head ? d * w * 0.3 * u * (0.4 + fr(i, 3)) : (fr(i, 4) - 0.5) * w * 0.3 * u), by + (head ? 0 : w * 0.06 * u) - u * u * w * 0.1 + (fr(i, 5) - 0.5) * w * 0.1 * u, w * (0.1 + u * 0.36), w * (0.1 + u * 0.34), 1.3 * (1 - u), i); }
        if (f < 1) add(K, function () { var a = (1 - f) * (1 - f), z = w * (0.2 + 0.2 * f); K.dab(K.spr("glow", FIRE), q[0], q[1], z * 2.2, z * 2.2, a * 1.2); K.dab(K.spr("glow", [255, 226, 150]), q[0], q[1], z * 1.1, z * 1.1, a * 1.2); K.dab(K.spr("star", [255, 226, 150]), q[0], q[1], z * 2.6, z * 2.6, a * 1.2, m + 0.4); if (head) K.dab(K.spr("wedge", FIRE, 1), q[0] + d * z * 0.9, q[1], z * 2, z * 0.8, a, d > 0 ? 0 : Math.PI); });
      });
    });
  }
  /* 용이 지나간 자리의 얼음 빛 */
  function trail(K, s, dir, path, from, k) { add(K, function () { for (var i = 0; i < 16 * K.q; i++) { var age = i * 34 / K.q; if (s - age < from) break; var p = path(s - age), u = age / 560; if (u >= 1) break; K.dab(K.spr(i % 3 ? "haze" : "star", i % 2 ? ICE2 : ICE), p[0] + Math.sin(i * 2.4) * 14 * k, p[1] + Math.cos(i * 1.7) * 26 * k, (40 + u * 70) * k, (40 + u * 70) * k, 0.5 * (1 - u)); } }); }
  function moon(K, s, a) {
    var u = ss(620, 2000, s), y = -K.H * 0.25 + (K.p.y + K.H * 0.25) * outBack(u, 0.7), z = K.p.s * 1.4; if (u <= 0) return;
    add(K, function () { K.dab(K.spr("haze", [255, 222, 160], 0.4), K.p.x, y, z * 1.8, z * 1.8, 0.3 * a); K.dab(K.spr("haze", [255, 226, 170], 0.3), K.p.x, y - z * 0.3, z * 0.8, K.H * 1.1, 0.14 * a * u); });
    K.g.globalAlpha = a; K.g.drawImage(crescent(), K.p.x - z / 2, y - z / 2, z, z); K.g.globalAlpha = 1;
  }
  /* 장면에 쓰는 그림·색을 미리 만들 일 목록 (한 장면에 하나씩) */
  function prep(id, spr, art) {
    var L = LIST[id], j = L.art.filter(function (a) { return !(art && art(a)); }).map(function (a) { return function () { stand(a); }; });
    function c(list) { list.forEach(function (x) { j.push(function () { spr(x[0], x[1], x[2]); }); }); }
    if (L.draw === "sea") c([["cloud", SMOKE, 0], ["cloud", SMOKE2, 0], ["haze", SMOKE, 0], ["haze", SMOKE2, 0], ["haze", FIRE, 0.3], ["cloud", [206, 224, 232], 0], ["glow", FIRE], ["wedge", FIRE, 1], ["star", [255, 226, 150]], ["glow", [255, 226, 150]]]);
    if (L.draw === "aurora") c([["haze", [90, 255, 180], 0.3], ["haze", [80, 220, 255], 0.3], ["haze", [180, 120, 255], 0.3], ["cloud", ICE, 0], ["cloud", ICE2, 0], ["haze", ICE, 0], ["haze", ICE2, 0], ["haze", ICE], ["haze", ICE2], ["star", ICE], ["star", ICE2], ["glow", ICE], ["streak", ICE2]]);
    if (L.draw === "galaxy") { j.push(crescent); c([["star", [220, 230, 255]], ["star", [255, 214, 240]], ["streak", [190, 214, 255]], ["star", [235, 242, 255]], ["haze", [255, 222, 160], 0.4], ["haze", [255, 226, 170], 0.3], ["glow", [255, 226, 150]], ["glow", [214, 190, 255]], ["star", [255, 226, 150]], ["star", [214, 190, 255]]]); }
    if (L.draw === "cherry") j.push(petal);
    return j;
  }

  var API = { LIST: LIST, FACE: FACE, SHIP: SHIP, DRAW: DRAW, stand: stand, petal: petal, crescent: crescent, prep: prep, has: function (id) { return Object.prototype.hasOwnProperty.call(LIST, id); } };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.BoxScenes = API;
})(this);
