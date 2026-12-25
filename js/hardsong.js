/* 하드 모드 배경음 "얼어붙은 왕좌" (v64): 이 앱을 위해 새로 지은 곡. 파일 없이 Web Audio 로 합성 (winter.js 와 같은 방식).
   - 하드 곡 파일(assets/bgm/hard.mp3)이 없을 때의 대체곡이자, 하드 시작 이야기의 분위기 음악.
   - 사단조, 6/8박자, 점4분음표 = 54, 32마디 (약 71초). 전투곡(모두 4/4)보다 느리고 넓게: 오래 들어도 지치지 않게.
   - 앞 16마디: 낮은 현 반복 + 외로운 첼로풍 선율 + 먼 종소리. 뒤 16마디: 어두운 합창, 낮은 금관이 선율을 겹치고 큰북이 받침.
   - 마지막 마디의 딸림화음(D)이 첫 마디(Gm)로 풀리며 이음새 없이 반복. */
(function (root) {
  "use strict";
  var EI = 60 / 54 / 3, BAR = EI * 6, BARS = 32;   /* EI = 8분음표 길이(초) */
  /* 화음 16개: [베이스(MIDI), 합창 세 음] */
  var CH = [
    [43, [58, 62, 67]], [39, [58, 63, 67]], [36, [60, 63, 67]], [38, [57, 62, 66]],
    [43, [58, 62, 67]], [46, [58, 62, 65]], [44, [60, 63, 68]], [38, [57, 62, 66]],
    [39, [58, 63, 67]], [41, [57, 60, 65]], [43, [58, 62, 67]], [43, [58, 62, 67]],
    [36, [60, 63, 67]], [44, [60, 63, 68]], [38, [57, 62, 66]], [38, [57, 62, 66]]];
  /* 선율 16마디: [8분음표 자리, MIDI, 길이(8분음표)] */
  var MEL = [
    [[0, 62, 2], [2, 67, 1], [3, 70, 3]],
    [[0, 69, 1], [1, 67, 1], [2, 63, 1], [3, 67, 3]],
    [[0, 60, 2], [2, 63, 1], [3, 67, 2], [5, 65, 1]],
    [[0, 66, 4], [4, 62, 2]],
    [[0, 62, 2], [2, 67, 1], [3, 74, 3]],
    [[0, 72, 1], [1, 70, 1], [2, 65, 1], [3, 70, 3]],
    [[0, 68, 2], [2, 72, 1], [3, 75, 2], [5, 72, 1]],
    [[0, 74, 3], [3, 69, 3]],
    [[0, 75, 3], [3, 74, 1], [4, 72, 1], [5, 70, 1]],
    [[0, 72, 3], [3, 69, 2], [5, 65, 1]],
    [[0, 70, 2], [2, 69, 1], [3, 67, 3]],
    [[0, 62, 1], [1, 67, 1], [2, 70, 1], [3, 74, 3]],
    [[0, 75, 2], [2, 74, 1], [3, 72, 2], [5, 67, 1]],
    [[0, 68, 3], [3, 63, 2], [5, 60, 1]],
    [[0, 62, 2], [2, 66, 1], [3, 69, 2], [5, 72, 1]],
    [[0, 69, 3], [3, 66, 3]]];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /* 여러 겹 음: 천천히 부풀었다 사라짐. dets = 겹마다 어긋남(센트) */
  function voice(c, out, t, m, v, d, type, cut, atk, dets, vib) {
    var f = c.createBiquadFilter(), g = c.createGain();
    f.type = "lowpass"; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + atk);
    g.gain.exponentialRampToValueAtTime(v * 0.6, t + Math.max(atk + 0.02, d * 0.75));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
    dets.forEach(function (ct) {
      var o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = ct;
      if (vib && d > 0.6) { var lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 4.8; lg.gain.value = vib; lf.connect(lg); lg.connect(o.detune); lf.start(t + 0.3); lf.stop(t + d + 0.3); }
      o.connect(f); o.start(t); o.stop(t + d + 0.3);
    });
    f.connect(g); g.connect(out);
  }
  function cello(c, out, t, m, v, d) { voice(c, out, t, m, v, d, "sawtooth", 1300, 0.09, [-4, 4], 9); }
  function brass(c, out, t, m, v, d) { voice(c, out, t, m, v, d, "sawtooth", 620, 0.12, [-7, 0, 7], 0); }
  function choir(c, out, t, ms, v) { ms.forEach(function (m) { voice(c, out, t, m, v, BAR * 0.95, "sawtooth", 780, 0.7, [-10, 10], 0); }); }
  function low(c, out, t, m, v, d) { voice(c, out, t, m, v, d, "triangle", 500, 0.03, [0], 0); }
  /* 먼 종: 어긋난 배음 몇 개가 길게 울림 */
  function bell(c, out, t, m, v) {
    [[0.5, 0.5, 4.5], [1, 1, 3.6], [1.19, 0.45, 2.6], [2, 0.35, 1.8], [2.74, 0.18, 1.1]].forEach(function (h) {
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hz(m) * h[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * h[1], t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + h[2]);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + h[2] + 0.05);
    });
  }
  /* 큰북: 낮은 사인이 살짝 내려앉음 */
  function drum(c, out, t, v) {
    var o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.8);
  }
  /* 한 마디 예약. bar 0~31 */
  function schedBar(c, out, bar, t) {
    bar = ((bar % BARS) + BARS) % BARS;
    var k = bar % 16, ch = CH[k], b = ch[0], big = bar >= 16;
    voice(c, out, t, b - 12, 0.05, BAR * 0.97, "sine", 400, 0.15, [0], 0);
    /* 낮은 현 반복: 근음-5음-옥타브 (작은 스피커에서도 들리게 한 옥타브 위) */
    [0, 7, 12, 7, 12, 7].forEach(function (iv, i) { low(c, out, t + i * EI, b + iv + 12, (i % 3 ? 0.02 : 0.032) * (big ? 1.2 : 1), EI * 0.8); });
    choir(c, out, t, ch[1], big ? 0.0095 : 0.0045);
    MEL[k].forEach(function (n) {
      var at = t + n[0] * EI, d = n[2] * EI * 0.96;
      cello(c, out, at, n[1], big ? 0.026 : 0.032, d);
      if (big) brass(c, out, at, n[1] - 12, 0.022, d);
    });
    if (bar % 8 === 0 || bar === 12 || bar === 28) bell(c, out, t, 67, 0.032);
    if (big) { drum(c, out, t, 0.11); drum(c, out, t + 3 * EI, 0.06); if (k % 4 === 3) { drum(c, out, t + 4 * EI, 0.07); drum(c, out, t + 5 * EI, 0.09); } }
    else if (k % 2 === 0) drum(c, out, t, 0.06);
  }
  /* 출력: 마른 소리 + 넓은 돌방 울림(긴 메아리 둘). 돌려줌 { input, master } */
  function bus(c, dest) {
    var input = c.createGain(), master = c.createGain();
    master.gain.value = 0; input.connect(master);
    [[0.29, 0.42], [0.43, 0.36]].forEach(function (x) {
      var dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(), wet = c.createGain();
      dl.delayTime.value = x[0]; fb.gain.value = x[1]; lp.type = "lowpass"; lp.frequency.value = 1700; wet.gain.value = 0.26;
      input.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
    });
    master.connect(dest || c.destination);
    return { input: input, master: master };
  }
  /* 미리듣기·검사용: sec 초를 렌더링 (브라우저 OfflineAudioContext). Promise<AudioBuffer> */
  function render(sec, rate) {
    var O = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!O) return null;
    rate = rate || 22050;
    var c = new O(1, Math.ceil(sec * rate), rate), b = bus(c);
    b.master.gain.value = 1;
    for (var i = 0, t = 0.05; t < sec; i++, t += BAR) schedBar(c, b.input, i, t);
    return c.startRendering();
  }
  var HardSong = { name: "hardsynth", BAR: BAR, BARS: BARS, CH: CH, MEL: MEL, VOL: 4, schedBar: schedBar, bus: bus, render: render, LOOP: BAR * BARS };
  if (typeof module !== "undefined" && module.exports) module.exports = HardSong;
  root.HardSong = HardSong;
})(this);
