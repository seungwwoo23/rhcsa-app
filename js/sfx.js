/* 효과음: 오디오 파일 없이 Web Audio 로 합성. 첫 탭에서 AudioContext 를 만들거나 깨움.
   어떤 이유로든 실패하면 조용히 넘어감 (모든 호출 try/catch) */
(function (root) {
  "use strict";
  var ctx = null;
  var Sfx = { enabled: function () { return true; } };

  function ac() {
    try {
      if (!ctx) {
        var C = root.AudioContext || root.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === "suspended" && ctx.resume) ctx.resume().catch(function () {});
      return ctx;
    } catch (e) { return null; }
  }
  /* 음 하나: 시작 주파수 f, (선택) 끝 주파수 f2, 길이 d 초, 음색, 볼륨 */
  function tone(c, at, f, d, type, vol, f2) {
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + d + 0.02);
  }
  /* 잡음 한 번: 걸러서 '펑'·'쉭' 소리. f → f2 로 걸러 내는 높이가 움직임 */
  var nbuf = null;
  function hiss(c, at, d, type, f, f2, vol, out) {
    if (!nbuf) { nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate); var a = nbuf.getChannelData(0); for (var i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    var s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = nbuf; s.loop = true; q.type = type; q.Q.value = type === "bandpass" ? 1.2 : 0.7;
    q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(q); q.connect(g); g.connect(out || c.destination); s.start(t); s.stop(t + d + 0.02);
  }
  /* 캐럴 첫 소절 (v34, 전통곡 "We Wish You a Merry Christmas"): [MIDI 음, 박]. 사장조 3/4.
     end 초에 G 장조 화음 종이 "댕~" 울리며 끝. 빠르기는 약 150(140~180)에서 맞추고, 남는 앞부분은 썰매 방울만. 돌려주는 함수를 부르면 0.3초 안에 멈춤 */
  var CAROL = [[74, 1], [79, 1], [79, 0.5], [81, 0.5], [79, 0.5], [78, 0.5], [76, 1], [76, 1]], CHIME = [55, 67, 71, 74, 79], carolOff = null;
  /* 아리랑 첫 소절 (전통 민요, 목소리 없이): "아리랑 아리랑 아라리요" 사장조 5음계. 새해 복주머니에서 은은하게 */
  var ARI = [[74, 1.5], [76, 0.5], [74, 0.5], [76, 0.5], [79, 1.5], [81, 0.5], [79, 0.5], [81, 0.5], [83, 1], [81, 0.5], [79, 0.5], [76, 0.5], [79, 0.5]], ARI_END = [55, 62, 67, 74, 79];
  var TUNES = { carol: { n: CAROL, end: CHIME, vol: 0.1, bells: 1 }, arirang: { n: ARI, end: ARI_END, vol: 0.06, bells: 0 } };
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function carolPlan(end, tune) {
    var T = (TUNES[tune] || TUNES.carol).n, beats = T.reduce(function (a, n) { return a + n[1]; }, 0), b = Math.max(0.33, Math.min(0.43, end / beats)), at = Math.max(0, end - beats * b), o = { beat: b, start: at, end: Math.max(end, at + beats * b), notes: [] };
    T.forEach(function (n) { o.notes.push({ m: n[0], at: at, d: n[1] * b }); at += n[1] * b; });
    return o;
  }
  function carol(c, end, tune) {
    if (carolOff) carolOff();
    var U = TUNES[tune] || TUNES.carol, p = carolPlan(end || 2.4, tune), out = c.createGain(), t0 = c.currentTime, all = [], i;
    out.gain.value = 1; out.connect(c.destination);
    function bell(at, f, d, vol) {
      [[1, 1, 1], [2, 0.4, 0.6], [3, 0.14, 0.4], [5.4, 0.1, 0.18]].forEach(function (h) {   /* 오르골: 배음 + 작은 종의 높은 배음 */
        var o = c.createOscillator(), g = c.createGain(), t = t0 + at;
        o.frequency.value = f * h[0]; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * h[1], t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d * h[2]);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d * h[2] + 0.02); all.push(o);
      });
    }
    p.notes.forEach(function (n) { bell(n.at, hz(n.m), U.bells ? 0.8 : Math.max(0.9, n.d * 1.6), U.vol); });
    U.end.forEach(function (m, k) { bell(p.end + k * (U.bells ? 0.012 : 0.06), hz(m), U.bells ? 1.1 : 1.8, U.vol * 0.65); });
    if (U.bells) for (i = p.end; i > -0.01; i -= p.beat) hiss(c, Math.max(0, i), 0.07, "highpass", 7000, 9000, 0.02, out);   /* 썰매 방울 */
    function off() {
      if (carolOff === off) carolOff = null;
      try { var n = c.currentTime; out.gain.setValueAtTime(1, n); out.gain.linearRampToValueAtTime(0, n + 0.2); setTimeout(function () { try { all.forEach(function (o) { o.stop(); }); out.disconnect(); } catch (e) {} }, 260); } catch (e) {}
    }
    return (carolOff = off);
  }
  Sfx.carolPlan = carolPlan; Sfx.carol = carol;   /* 검사용 (OfflineAudioContext) */
  try { root.document.addEventListener("visibilitychange", function () { if (root.document.hidden && carolOff) carolOff(); }); } catch (e) {}
  /* 등급별 화음 (터질 때와 반짝이) */
  var CHORD = { common: [523, 784], adv: [523, 659, 784], rare: [587, 740, 880], hero: [466, 587, 698, 932], legend: [523, 659, 784, 988, 1175] };
  var SOUNDS = {
    /* ── 상자 열기 (v28): 톡 튀어나옴, 눌림, 단계마다 높아지는 소리 ── */
    carol: carol,
    /* 번개 (v44): 찢어지는 소리 + 낮은 우르릉 */
    thunder: function (c) { hiss(c, 0, 0.22, "highpass", 3200, 900, 0.08); hiss(c, 0.04, 1.5, "lowpass", 480, 80, 0.15); tone(c, 0.02, 62, 0.9, "sine", 0.07, 38); },
    arirang: function (c, end) { return carol(c, end, "arirang"); },
    boxpop: function (c) { tone(c, 0, 240, 0.16, "sine", 0.09, 620); hiss(c, 0, 0.08, "bandpass", 900, 2200, 0.03); },
    boxtap: function (c) { tone(c, 0, 330, 0.09, "triangle", 0.12, 150); tone(c, 0.01, 1240, 0.05, "sine", 0.04); },
    /* i 번째 등급 빛 (0 일반 ~ 4 전설): 높이·크기·울림이 같이 커짐 */
    rung: function (c, i) {
      i = i || 0; var f = [392, 494, 587, 740, 988][Math.floor(i)], v = 0.05 + i * 0.012;
      tone(c, 0, f, 0.3 + i * 0.06, "triangle", v); tone(c, 0.02, f * 1.5, 0.26 + i * 0.06, "sine", v * 0.6); if (i >= 2) tone(c, 0.05, f * 2, 0.4, "sine", v * 0.5);
      hiss(c, 0, 0.12 + i * 0.04, "bandpass", 800 + i * 500, 2000 + i * 700, 0.02 + i * 0.012); tone(c, 0, 80 + i * 8, 0.14 + i * 0.05, "sine", 0.06 + i * 0.022, 46);
    },
    /* ── 전설 장면 (v28) ── */
    sea: function (c) { hiss(c, 0, 1.5, "lowpass", 300, 900, 0.07); hiss(c, 1.2, 1.5, "lowpass", 900, 260, 0.07); },
    drum: function (c, big) { tone(c, 0, big ? 120 : 98, 0.42, "sine", 0.18, 44); hiss(c, 0, 0.07, "lowpass", 900, 200, 0.05); },
    cannon: function (c, v) { v = v || 1; tone(c, 0, 130, 0.7, "sine", 0.22 * v, 30); hiss(c, 0, 0.75, "lowpass", 2400, 90, 0.2 * v); hiss(c, 0, 0.08, "highpass", 1800, 900, 0.06 * v); },
    wind: function (c, d) { d = d || 1.4; hiss(c, 0, d, "bandpass", 420, 1700, 0.07); hiss(c, d * 0.4, d * 0.6, "bandpass", 1900, 700, 0.05); },
    roar: function (c, v) { v = v || 1; tone(c, 0, 92, 0.95, "sawtooth", 0.05 * v, 48); tone(c, 0.03, 139, 0.8, "sawtooth", 0.03 * v, 62); hiss(c, 0, 0.95, "lowpass", 900, 180, 0.12 * v); },
    chime: function (c, i) { [[784, 988, 1175], [880, 1175, 1480], [988, 1319, 1760]][i || 0].forEach(function (f, n) { tone(c, n * 0.09, f, 0.9, "sine", 0.04); tone(c, n * 0.09 + 0.03, f * 2, 0.5, "sine", 0.015); }); },
    pluck: function (c, i) { [[440, 523, 659], [523, 659, 784], [659, 880, 1047, 1319]][i || 0].forEach(function (f, n) { tone(c, n * 0.11, f, 0.5, "triangle", 0.06); tone(c, n * 0.11, f * 2, 0.22, "sine", 0.02); }); },
    boxland: function (c) { tone(c, 0, 150, 0.16, "sine", 0.14, 62); hiss(c, 0, 0.09, "lowpass", 700, 200, 0.06); },
    /* 힘 모으기: 길이 d 초에 맞춰 높아짐. 돌려주는 함수를 부르면 바로 잦아듦 (건너뛰기) */
    charge: function (c, d) {
      d = Math.max(0.3, d || 1);
      var t = c.currentTime, out = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), lp = c.createBiquadFilter();
      o.type = "sawtooth"; o2.type = "triangle"; lp.type = "lowpass"; lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(2600, t + d);
      o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(90 * Math.pow(2, 1 + Math.min(1.6, d)), t + d);
      o2.frequency.setValueAtTime(181, t); o2.frequency.exponentialRampToValueAtTime(181 * Math.pow(2, 1 + Math.min(1.6, d)), t + d);
      v.frequency.setValueAtTime(6, t); v.frequency.linearRampToValueAtTime(19, t + d); vg.gain.value = 0.012;
      out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.045, t + d * 0.92); out.gain.exponentialRampToValueAtTime(0.0001, t + d);
      v.connect(vg); vg.connect(out.gain); o.connect(lp); o2.connect(lp); lp.connect(out); out.connect(c.destination);
      [o, o2, v].forEach(function (x) { x.start(t); x.stop(t + d + 0.03); });
      return function () { try { var n = c.currentTime; vg.disconnect(); out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0.0001, n, 0.03); } catch (e) {} };
    },
    burst: function (c, tier) {
      hiss(c, 0, 0.42, "bandpass", 2600, 420, 0.13); tone(c, 0, 170, 0.3, "sine", 0.13, 48);
      (CHORD[tier] || CHORD.common).forEach(function (f, i) { tone(c, 0.05 + i * 0.045, f, 0.5 + i * 0.08, "triangle", 0.05); });
    },
    boxdup: function (c) { hiss(c, 0, 0.2, "bandpass", 1400, 500, 0.05); tone(c, 0.03, 392, 0.24, "triangle", 0.05); },
    sparkle: function (c, tier) { var h = CHORD[tier] || CHORD.common, n = { common: 3, adv: 4, rare: 6, hero: 8, legend: 12 }[tier] || 3; for (var i = 0; i < n; i++) tone(c, i * 0.075, h[i * 2 % h.length] * (i % 3 === 2 ? 4 : 2), 0.26, "sine", 0.03 * (1 - i / n * 0.6)); },
    /* 전설: 깊은 한 방 + 밝은 화음이 길게 */
    legendhit: function (c) {
      tone(c, 0, 98, 1.1, "sine", 0.2, 33); tone(c, 0, 196, 0.35, "triangle", 0.07, 60); hiss(c, 0, 0.9, "lowpass", 3200, 160, 0.13);
      [262, 392, 523, 659, 784, 988].forEach(function (f, i) { tone(c, 0.16 + i * 0.05, f, 1.7 - i * 0.1, "triangle", 0.042); });
      [1047, 1319, 1568].forEach(function (f, i) { tone(c, 0.55 + i * 0.11, f, 0.8, "sine", 0.035); });
    },
    tap: function (c) { tone(c, 0, 620, 0.05, "triangle", 0.05); },                                   /* 0.05초 */
    ok: function (c) { tone(c, 0, 660, 0.1, "sine", 0.09); tone(c, 0.09, 990, 0.16, "sine", 0.09); },   /* 0.25초 */
    bad: function (c) { tone(c, 0, 240, 0.22, "triangle", 0.09, 150); },                               /* 0.22초 */
    hint: function (c) { tone(c, 0, 880, 0.09, "sine", 0.05); tone(c, 0.07, 1320, 0.12, "sine", 0.05); }, /* 0.19초 */
    heart: function (c) { tone(c, 0, 520, 0.28, "sine", 0.07, 260); },                                 /* 0.28초 */
    fanfare: function (c) {                                                                            /* 0.58초 */
      [523, 659, 784].forEach(function (f, i) { tone(c, i * 0.1, f, 0.12, "triangle", 0.08); });
      tone(c, 0.3, 1047, 0.28, "triangle", 0.09); tone(c, 0.3, 784, 0.28, "sine", 0.05);
    }
  };
  /* 소리 내기. delay 초 뒤에 (하트 잃음은 오답 소리 다음에) */
  Sfx.play = function (name, delay, arg) {
    try {
      if (!Sfx.enabled() || !SOUNDS[name]) return;
      var c = ac();
      if (!c) return;
      if (delay) setTimeout(function () { try { SOUNDS[name](c, arg); } catch (e) {} }, delay * 1000);
      else return SOUNDS[name](c, arg);   /* charge 는 멈추는 함수를 돌려줌 */
    } catch (e) {}
  };
  /* 첫 사용자 탭·키에서 오디오를 깨움 (샌드박스 iframe 의 자동 재생 제한 대응) */
  function unlock() {
    try { if (Sfx.enabled()) ac(); } catch (e) {}
    if (ctx && ctx.state === "running") {
      root.removeEventListener("pointerdown", unlock, true);
      root.removeEventListener("keydown", unlock, true);
    }
  }
  try {
    root.addEventListener("pointerdown", unlock, true);
    root.addEventListener("keydown", unlock, true);
  } catch (e) {}
  root.Sfx = Sfx;
})(this);
