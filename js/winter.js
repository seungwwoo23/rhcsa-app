/* 기본 모드 배경음 "눈 오는 밤" (v52): 이 앱을 위해 새로 지은 곡. 파일 없이 Web Audio 로 합성.
   - 바장조, 72bpm, 4/4 32마디 (약 107초). 마지막 마디가 첫 마디와 같은 화음(F)이라 이음새 없이 반복.
   - 앞 16마디: 오르골 선율 + 부드러운 패드 + 낮은 베이스. 뒤 16마디: 같은 화음 위에 오르골 분산화음, 글로켄 반짝임, 선율은 띄엄띄엄.
   - schedBar(c, out, bar, t): 한 마디를 t 초에 예약. bgm.js 가 1.5초 앞까지 마디 단위로 예약하고, 미리듣기는 OfflineAudioContext 로 같은 함수를 씀 */
(function (root) {
  "use strict";
  var BPM = 72, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 32;
  /* 화음 16개 (마디마다 하나): 베이스(MIDI), 패드 세 음 */
  var CH = [
    [41, [60, 65, 69]], [45, [60, 64, 69]], [38, [62, 65, 69]], [46, [62, 65, 70]],
    [41, [60, 65, 69]], [40, [60, 64, 67]], [38, [62, 65, 69]], [48, [60, 64, 67]],
    [46, [62, 65, 70]], [48, [60, 64, 67]], [45, [60, 64, 69]], [38, [62, 65, 69]],
    [43, [62, 67, 70]], [48, [60, 64, 67]], [41, [60, 65, 69]], [41, [60, 65, 69]]];
  /* 선율 16마디: [박, MIDI, 길이(박)] */
  var MEL = [
    [[0, 72, 1.5], [1.5, 69, 0.5], [2, 70, 1], [3, 72, 1]],
    [[0, 76, 2], [2, 74, 1], [3, 72, 1]],
    [[0, 74, 1.5], [1.5, 72, 0.5], [2, 69, 2]],
    [[0, 70, 1], [1, 69, 1], [2, 67, 2]],
    [[0, 69, 1], [1, 72, 1], [2, 77, 1.5], [3.5, 76, 0.5]],
    [[0, 74, 2], [2, 72, 1], [3, 67, 1]],
    [[0, 69, 1.5], [1.5, 70, 0.5], [2, 72, 1], [3, 74, 1]],
    [[0, 72, 3]],
    [[0, 74, 1], [1, 77, 1], [2, 74, 1], [3, 70, 1]],
    [[0, 72, 2], [2, 76, 1], [3, 79, 1]],
    [[0, 81, 1.5], [1.5, 79, 0.5], [2, 76, 2]],
    [[0, 77, 1], [1, 76, 1], [2, 74, 2]],
    [[0, 74, 1.5], [1.5, 72, 0.5], [2, 70, 1], [3, 74, 1]],
    [[0, 72, 2], [2, 70, 1], [3, 67, 1]],
    [[0, 69, 1], [1, 72, 1], [2, 65, 2]],
    [[0, 65, 3]]];
  /* 뒤 16마디 반짝임 (글로켄): 마디 → [박, 화음 몇 번째 음] */
  var SPARK = { 1: [[3.5, 2]], 3: [[2.5, 1]], 6: [[3.5, 2]], 9: [[1.5, 2]], 10: [[3, 1]], 13: [[2.5, 2]] };
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function env(c, g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  /* 오르골: 배음 몇 개, 빠른 시작, 천천히 사라짐 */
  function box(c, out, t, m, v, d) {
    [[1, 1, 1], [2, 0.28, 0.55], [3, 0.08, 0.35], [4.1, 0.05, 0.2]].forEach(function (h) {
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hz(m) * h[0]; env(c, g, t, 0.005, v * h[1], (d || 1.8) * h[2]);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + (d || 1.8) * h[2] + 0.05);
    });
  }
  /* 글로켄: 맑은 높은 음 + 금속성 배음 (2.76배) */
  function glock(c, out, t, m, v) {
    [[1, 1, 1.3], [2.76, 0.25, 0.5]].forEach(function (h) {
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = hz(m) * h[0]; env(c, g, t, 0.003, v * h[1], h[2]);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + h[2] + 0.05);
    });
  }
  /* 패드: 음마다 살짝 어긋난 삼각파 둘을 부드럽게. 다음 마디와 겹쳐 이어짐 */
  function pad(c, out, t, notes, v) {
    var lp = c.createBiquadFilter(), g = c.createGain(), d = BAR + 1.6;
    lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 1.2);
    g.gain.setValueAtTime(v, t + BAR - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    notes.forEach(function (m) {
      [-5, 5].forEach(function (ct) {
        var o = c.createOscillator(); o.type = "triangle"; o.frequency.value = hz(m); o.detune.value = ct;
        o.connect(lp); o.start(t); o.stop(t + d + 0.05);
      });
    });
    lp.connect(g); g.connect(out);
  }
  function bass(c, out, t, m, v) {
    var o = c.createOscillator(), g = c.createGain();
    o.frequency.value = hz(m); env(c, g, t, 0.08, v, BAR * 0.95);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + BAR + 0.2);
  }
  /* 한 마디 예약. bar 0~31 */
  function schedBar(c, out, bar, t) {
    bar = ((bar % BARS) + BARS) % BARS;
    var k = bar % 16, ch = CH[k], second = bar >= 16;
    pad(c, out, t, ch[1], 0.016);
    bass(c, out, t, ch[0], 0.05);
    if (!second) {
      MEL[k].forEach(function (n) { box(c, out, t + n[0] * BEAT, n[1], 0.055, Math.max(1.4, n[2] * BEAT * 1.4)); });
    } else {
      var arp = [ch[1][0], ch[1][1], ch[1][2], ch[1][0] + 12, ch[1][2], ch[1][1], ch[1][0] + 12, ch[1][2]];   /* 오르골 분산화음 8분음표 */
      arp.forEach(function (m, i) { box(c, out, t + i * BEAT / 2, m, i % 2 ? 0.022 : 0.03, 1.2); });
      MEL[k].filter(function (n) { return n[0] === 0; }).forEach(function (n) { box(c, out, t, n[1] + 12, 0.035, 2); });   /* 선율은 마디 첫 음만, 한 옥타브 위 */
      (SPARK[k] || []).forEach(function (s) { glock(c, out, t + s[0] * BEAT, ch[1][s[1]] + 24, 0.02); });
    }
  }
  /* 출력: 마른 소리 + 짧은 메아리(눈 내리는 공간감). 돌려줌 { input, master } */
  function bus(c, dest) {
    var input = c.createGain(), master = c.createGain(), dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(), wet = c.createGain();
    master.gain.value = 0;
    dl.delayTime.value = BEAT * 0.75; fb.gain.value = 0.32; lp.type = "lowpass"; lp.frequency.value = 2400; wet.gain.value = 0.35;
    input.connect(master); input.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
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
  var Winter = { BPM: BPM, BEAT: BEAT, BAR: BAR, BARS: BARS, CH: CH, MEL: MEL, schedBar: schedBar, bus: bus, render: render, LOOP: BAR * BARS };
  if (typeof module !== "undefined" && module.exports) module.exports = Winter;
  root.Winter = Winter;
})(this);
