/* 보스전 배경음 (v56, v70 에서 8곡으로): 이 앱을 위해 새로 지은 전투곡. 파일 없이 Web Audio 로 합성 (winter.js 와 같은 방식).
   - 보스마다 곡이 다름 (Battle.of(보스 번호 1~8) = s1~s8). 조·선율·화성·리듬이 모두 다르고, 뒤로 갈수록 빠르고 북이 촘촘해짐.
     s1 A "물범 행진"       라단조 132bpm: 사각파 짧은 리드, 통통 튀는 베이스, 행진 북
     s2 E "쌍검의 춤"       가단조 142bpm: 셋잇단(12/8) 춤곡, 두 칼처럼 주고받는 리드
     s3 B "상어 질주"       마단조 152bpm: 톱니파 두 겹 리드, 8분 베이스 질주
     s4 F "도끼 내려치기"   나 프리지안 158bpm: 3+3+2 로 내려찍는 낮은 북과 베이스
     s5 G "성문을 부숴라"   내림나단조 164bpm: 쿵쿵 끊는 저음, 성문 종소리, 8분 킥
     s6 H "방패의 벽"       올림바단조 170bpm: 16분 분산화음 벽, 묻고 답하는 리드
     s7 C "범고래 폭풍"     다단조 178bpm: 8마디마다 반음씩 올라가는 전조, 크래시
     s8 D "검은 성의 왕"    바단조 112bpm 대마왕: 낮은 금관, 초저음 드론(약 29~46Hz), 팀파니, 합창.
          1부 느리고 무겁게 → 2부 8분으로 몰아침 → 3부 16분 베이스와 두 배 빠른 북, 높은 금관 (v70)
   - 크기: VOL·JVOL 은 미리 렌더한 소리 세기를 재서, 크기 최대에서도 꼭짓값 0.9 아래로 맞춤.
   - fanfare(c, out, t): 승리 짧은 팡파르 (약 2.6초), fall(c, out, t): 패배 하강음 (약 1.7초). 둘 다 길이(초)를 돌려줌 */
(function (root) {
  "use strict";
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /* 잡음 (북·하이햇용): 컨텍스트마다 한 번 만들어 둠 */
  function noise(c) {
    if (c._nz) return c._nz;
    var n = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), s = 22222;
    for (var i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    return (c._nz = b);
  }
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(c, out, t, m, v, d, type, cut) {
    var o = c.createOscillator(), g = c.createGain(), f = cut ? c.createBiquadFilter() : null;
    o.type = type || "square"; o.frequency.value = hz(m); env(g, t, 0.006, v, d);
    if (f) { f.type = "lowpass"; f.frequency.value = cut; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(out); o.start(t); o.stop(t + d + 0.05);
    return o;
  }
  /* 리드: 사각파 + 살짝 떨림, 저역 필터로 날카로움을 조금 깎음 */
  function lead(c, out, t, m, v, d) {
    var o = tone(c, out, t, m, v, d, "square", 3400);
    if (d > 0.3) { var lf = c.createOscillator(), lg = c.createGain(); lf.frequency.value = 5.5; lg.gain.value = 6; lf.connect(lg); lg.connect(o.detune); lf.start(t + 0.15); lf.stop(t + d + 0.05); }
  }
  function kick(c, out, t, v) {
    var o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env(g, t, 0.003, v, 0.18); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.25);
  }
  function hiss(c, out, t, v, d, type, f, q) {
    var s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise(c); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7;
    env(g, t, 0.002, v, d); s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.05);
  }
  function snare(c, out, t, v) { hiss(c, out, t, v, 0.16, "bandpass", 1900, 0.8); tone(c, out, t, 50, v * 0.5, 0.08, "triangle"); }
  function hat(c, out, t, v) { hiss(c, out, t, v, 0.035, "highpass", 7500); }
  /* 어두운 합창 화음: 톱니파 두 겹(살짝 어긋남) + 저역 필터, 천천히 커짐 */
  function choir(c, out, t, ms, v, d) {
    ms.forEach(function (m) { [-9, 9].forEach(function (dt) {
      var o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = dt; f.type = "lowpass"; f.frequency.value = 850;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05); }); });
  }
  /* 팀파니풍 낮은 북: 음높이가 살짝 내려앉는 사인 + 낮은 잡음 */
  function timp(c, out, t, m, v) {
    var o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(hz(m) * 1.4, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.06);
    env(g, t, 0.004, v, 0.9); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1);
    hiss(c, out, t, v * 0.35, 0.25, "lowpass", 260);
  }
  /* 곡 데이터: 화음 = [베이스 근음, 찌르기·합창 화음], 선율 = 마디마다 [박, MIDI, 길이(박)] */
  var SONGS = {
    A: { name: "물범 행진", key: 2, scale: [2, 4, 5, 7, 9, 10, 0, 1, 11],
      CH: [[38, [62, 65, 69]], [43, [62, 67, 70]], [36, [60, 64, 67]], [41, [60, 65, 69]], [46, [62, 65, 70]], [43, [62, 67, 70]], [45, [61, 64, 69]], [45, [61, 64, 69]],
        [38, [62, 65, 69]], [43, [62, 67, 70]], [36, [60, 64, 67]], [41, [60, 65, 69]], [46, [62, 65, 70]], [45, [61, 64, 69]], [38, [62, 65, 69]], [45, [61, 64, 69]]],
      MEL: [
        [[0, 74, 0.75], [0.75, 74, 0.25], [1, 77, 0.5], [1.5, 74, 0.5], [2, 81, 1], [3, 77, 1]],
        [[0, 79, 0.75], [0.75, 77, 0.25], [1, 74, 0.5], [1.5, 79, 0.5], [2, 82, 1.5], [3.5, 79, 0.5]],
        [[0, 76, 0.75], [0.75, 76, 0.25], [1, 79, 0.5], [1.5, 76, 0.5], [2, 72, 1], [3, 76, 1]],
        [[0, 77, 2], [2, 72, 0.5], [2.5, 74, 0.5], [3, 76, 1]],
        [[0, 74, 0.75], [0.75, 74, 0.25], [1, 77, 0.5], [1.5, 82, 0.5], [2, 81, 1], [3, 77, 1]],
        [[0, 79, 0.5], [0.5, 77, 0.5], [1, 74, 0.5], [1.5, 70, 0.5], [2, 74, 1], [3, 79, 1]],
        [[0, 73, 0.75], [0.75, 76, 0.25], [1, 81, 1], [2, 79, 0.5], [2.5, 77, 0.5], [3, 76, 1]],
        [[0, 73, 2], [2, 69, 0.5], [2.5, 71, 0.5], [3, 73, 1]],
        [[0, 74, 0.75], [0.75, 74, 0.25], [1, 77, 0.5], [1.5, 74, 0.5], [2, 81, 1], [3, 77, 1]],
        [[0, 79, 0.5], [0.5, 82, 0.5], [1, 86, 1], [2, 84, 0.5], [2.5, 82, 0.5], [3, 79, 1]],
        [[0, 84, 0.75], [0.75, 84, 0.25], [1, 79, 0.5], [1.5, 76, 0.5], [2, 79, 1], [3, 84, 1]],
        [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1], [3, 72, 1]],
        [[0, 82, 0.75], [0.75, 81, 0.25], [1, 77, 0.5], [1.5, 74, 0.5], [2, 77, 1], [3, 82, 1]],
        [[0, 81, 1], [1, 79, 0.5], [1.5, 77, 0.5], [2, 76, 1], [3, 73, 1]],
        [[0, 74, 0.5], [0.5, 77, 0.5], [1, 81, 0.5], [1.5, 86, 0.5], [2, 74, 1], [3, 69, 1]],
        [[0, 73, 0.5], [0.5, 76, 0.5], [1, 81, 0.5], [1.5, 76, 0.5], [2, 73, 1], [3, 69, 1]]] },
    B: { name: "상어 질주", key: 4, scale: [4, 6, 7, 9, 11, 0, 2, 3],
      CH: [[40, [64, 67, 71]], [40, [64, 67, 71]], [36, [64, 67, 72]], [38, [62, 66, 69]], [40, [64, 67, 71]], [40, [64, 67, 71]], [45, [64, 69, 72]], [47, [63, 66, 71]],
        [36, [64, 67, 72]], [38, [62, 66, 69]], [40, [64, 67, 71]], [40, [64, 67, 71]], [45, [64, 69, 72]], [36, [64, 67, 72]], [47, [63, 66, 71]], [47, [63, 66, 71]]],
      MEL: [
        [[0, 76, 0.5], [0.5, 71, 0.5], [1, 76, 0.5], [1.5, 78, 0.5], [2, 79, 0.5], [2.5, 78, 0.5], [3, 76, 0.5], [3.5, 71, 0.5]],
        [[0, 76, 0.5], [0.5, 71, 0.5], [1, 76, 0.5], [1.5, 78, 0.5], [2, 79, 0.5], [2.5, 81, 0.5], [3, 83, 0.5], [3.5, 79, 0.5]],
        [[0, 84, 0.5], [0.5, 79, 0.5], [1, 76, 0.5], [1.5, 79, 0.5], [2, 84, 0.5], [2.5, 83, 0.5], [3, 81, 0.5], [3.5, 79, 0.5]],
        [[0, 78, 0.5], [0.5, 74, 0.5], [1, 78, 0.5], [1.5, 81, 0.5], [2, 86, 0.5], [2.5, 84, 0.5], [3, 83, 0.5], [3.5, 81, 0.5]],
        [[0, 83, 1], [1, 79, 0.5], [1.5, 83, 0.5], [2, 88, 1], [3, 86, 0.5], [3.5, 83, 0.5]],
        [[0, 83, 0.5], [0.5, 81, 0.5], [1, 79, 0.5], [1.5, 78, 0.5], [2, 76, 0.5], [2.5, 78, 0.5], [3, 79, 0.5], [3.5, 81, 0.5]],
        [[0, 84, 1.5], [1.5, 83, 0.5], [2, 81, 1], [3, 76, 1]],
        [[0, 75, 1], [1, 78, 0.5], [1.5, 81, 0.5], [2, 83, 2]],
        [[0, 84, 0.5], [0.5, 83, 0.5], [1, 84, 0.5], [1.5, 88, 0.5], [2, 86, 1], [3, 84, 1]],
        [[0, 86, 0.5], [0.5, 84, 0.5], [1, 86, 0.5], [1.5, 90, 0.5], [2, 88, 1], [3, 86, 1]],
        [[0, 88, 2], [2, 83, 1], [3, 79, 1]],
        [[0, 76, 0.5], [0.5, 79, 0.5], [1, 83, 0.5], [1.5, 88, 0.5], [2, 83, 0.5], [2.5, 79, 0.5], [3, 76, 0.5], [3.5, 71, 0.5]],
        [[0, 81, 0.5], [0.5, 76, 0.5], [1, 72, 0.5], [1.5, 76, 0.5], [2, 81, 0.5], [2.5, 84, 0.5], [3, 88, 0.5], [3.5, 84, 0.5]],
        [[0, 84, 0.5], [0.5, 79, 0.5], [1, 76, 0.5], [1.5, 79, 0.5], [2, 84, 0.5], [2.5, 88, 0.5], [3, 91, 0.5], [3.5, 88, 0.5]],
        [[0, 87, 1], [1, 83, 0.5], [1.5, 87, 0.5], [2, 90, 1], [3, 87, 1]],
        [[0, 83, 0.5], [0.5, 81, 0.5], [1, 79, 0.5], [1.5, 78, 0.5], [2, 75, 1], [3, 71, 1]]] },
    C: { name: "범고래 폭풍", key: 0, scale: [0, 2, 3, 5, 7, 8, 10, 11],
      CH: [[36, [60, 63, 67]], [44, [60, 63, 68]], [46, [62, 65, 70]], [43, [59, 62, 67]], [36, [60, 63, 67]], [44, [60, 63, 68]], [41, [60, 65, 68]], [43, [59, 62, 67]]],
      MEL: [
        [[0, 79, 1.5], [1.5, 80, 0.5], [2, 79, 1], [3, 75, 1]],
        [[0, 72, 1], [1, 75, 1], [2, 80, 2]],
        [[0, 82, 1.5], [1.5, 80, 0.5], [2, 79, 1], [3, 77, 1]],
        [[0, 79, 3], [3, 74, 1]],
        [[0, 84, 1.5], [1.5, 82, 0.5], [2, 80, 1], [3, 79, 1]],
        [[0, 80, 1], [1, 84, 1], [2, 87, 2]],
        [[0, 89, 1.5], [1.5, 87, 0.5], [2, 84, 1], [3, 80, 1]],
        [[0, 83, 2], [2, 86, 1], [3, 83, 1]]] },
    D: { name: "검은 성의 왕", key: 5, scale: [5, 7, 8, 10, 0, 1, 3, 4, 6],
      CH: [[29, [53, 56, 60]], [29, [53, 56, 60]], [25, [53, 56, 61]], [25, [53, 56, 61]], [34, [53, 58, 61]], [34, [53, 58, 61]], [36, [55, 60, 64]], [36, [55, 60, 64]],
        [29, [53, 56, 60]], [25, [53, 56, 61]], [30, [54, 58, 61]], [36, [55, 60, 64]], [29, [53, 56, 60]], [34, [53, 58, 61]], [30, [54, 58, 61]], [36, [55, 60, 64]]],
      MEL: [
        [[0, 53, 2], [2, 56, 2]], [[0, 55, 1], [1, 56, 1], [2, 53, 2]], [[0, 49, 2], [2, 53, 1], [3, 56, 1]], [[0, 58, 3], [3, 56, 1]],
        [[0, 58, 2], [2, 61, 2]], [[0, 60, 1], [1, 58, 1], [2, 53, 2]], [[0, 52, 2], [2, 55, 1], [3, 58, 1]], [[0, 60, 4]],
        [[0, 53, 1], [1, 56, 1], [2, 60, 2]], [[0, 61, 2], [2, 60, 1], [3, 56, 1]], [[0, 58, 2], [2, 54, 2]], [[0, 55, 2], [2, 52, 2]],
        [[0, 53, 1.5], [1.5, 55, 0.5], [2, 56, 2]], [[0, 58, 1.5], [1.5, 56, 0.5], [2, 53, 2]], [[0, 54, 2], [2, 58, 2]], [[0, 52, 2], [2, 48, 2]]] } };
  /* v70 새 곡 넷: 한 마디 = 같은 길이 칸들. 숫자 = MIDI, "." = 앞 음 이어짐, "-" = 쉼 */
  function bars(s) {
    return s.trim().split("\n").map(function (l) {
      var k = l.trim().split(/\s+/), u = 4 / k.length, out = [], on = false;
      k.forEach(function (x, i) { if (x === ".") { if (on) out[out.length - 1].n++; } else if (x === "-") on = false; else { on = true; out.push({ i: i, m: +x, n: 1 }); } });
      return out.map(function (o) { return [o.i * u, o.m, o.n * u]; });
    });
  }
  var c_ = { Am: [45, [60, 64, 69]], G: [43, [59, 62, 67]], F: [41, [60, 65, 69]], E: [40, [59, 64, 68]], C: [48, [60, 64, 67]], Dm: [38, [62, 65, 69]],
    B: [35, [59, 63, 66]], C2: [36, [60, 64, 67]], Em: [40, [59, 64, 67]], Bbm: [34, [58, 61, 65]], Gb: [42, [58, 61, 66]], Ab: [44, [60, 63, 68]], F5: [41, [57, 60, 65]], Ebm: [39, [58, 63, 66]], Db: [37, [61, 65, 68]],
    Fsm: [42, [61, 66, 69]], D: [38, [62, 66, 69]], Cs: [37, [61, 65, 68]], Bm: [35, [59, 62, 66]], A: [45, [61, 64, 69]] };
  function prog(s) { return s.split(" ").map(function (k) { return c_[k]; }); }
  SONGS.E = { name: "쌍검의 춤", key: 9, scale: [9, 11, 0, 2, 4, 5, 7, 8], CH: prog("Am Am G G F F E E Am C G E F Dm E E"), MEL: bars(`
    81 . 76 72 . 76 81 . 83 84 . 83
    81 . 76 72 . 76 81 . . 76 . .
    79 . 74 71 . 74 79 . 81 83 . 81
    79 . 74 71 . 74 79 . . 74 . .
    77 . 81 84 . 81 77 . 76 74 . 72
    77 79 81 84 . 81 77 . . 72 . .
    76 . 80 83 . 80 76 . 74 71 . 68
    76 . . 80 . . 83 . . . . .
    88 . 84 81 . 84 88 . 86 84 . 83
    84 . 79 76 . 79 84 . . 79 . .
    86 . 83 79 . 83 86 . 84 83 . 81
    83 . 80 76 . 80 83 . . 76 . .
    84 . 81 77 . 81 84 . 83 81 . 79
    81 . 77 74 . 77 81 . . 74 . .
    80 . 83 88 . 83 80 . 83 76 . 80
    88 . 86 84 . 83 80 . . . . .`) };
  SONGS.F = { name: "도끼 내려치기", key: 11, scale: [11, 0, 3, 4, 6, 7, 9], CH: prog("B B C2 C2 Em Am B B Em C2 Am B C2 Am B B"), MEL: bars(`
    71 . . 72 . . 75 .
    76 . 75 . 72 . 71 .
    72 . . 76 . . 79 .
    78 . 76 . 75 . 72 .
    79 . . 78 . . 76 .
    81 . 79 . 76 . 72 .
    75 . . 78 . . 83 .
    83 . 81 78 75 . 71 .
    83 . . 88 . . 87 .
    84 . 83 . 79 . 76 .
    81 . . 84 . . 88 .
    87 . 84 . 83 . 78 .
    79 . 84 . 83 . 79 .
    76 . 81 . 79 . 76 .
    75 76 78 . 81 . 78 .
    83 . . . 75 . 71 .`) };
  SONGS.G = { name: "성문을 부숴라", key: 10, scale: [10, 0, 1, 3, 5, 6, 8, 9], CH: prog("Bbm Bbm Ebm Gb Ebm Ab F5 F5 Bbm Db Gb Ab Ebm Bbm F5 F5"), MEL: bars(`
    70 70 . 73 77 . 75 73
    70 70 . 77 82 . . .
    78 78 . 77 75 . 73 75
    78 . 77 . 73 . . .
    75 75 . 78 82 . 80 78
    80 . 75 . 72 . 75 .
    77 77 . 81 84 . 81 77
    84 . . 82 81 . . .
    85 85 . 82 77 . 82 85
    84 . 80 . 77 . 80 .
    82 82 . 78 73 . 78 82
    80 . 84 . 87 . 84 .
    87 87 . 85 82 . 78 75
    77 . 82 . 85 . 82 .
    84 84 . 81 77 . 75 72
    77 . 81 . 84 . . .`) };
  SONGS.H = { name: "방패의 벽", key: 6, scale: [6, 8, 9, 11, 1, 2, 4, 5], CH: prog("Fsm E D Cs Fsm Bm A Cs"), MEL: bars(`
    78 . 81 . 85 . 81 78 . . . . 73 . 76 .
    80 . 83 . 88 . 83 80 . . . . 76 . 80 .
    78 . 81 . 86 . 81 78 . . . . 74 . 78 .
    80 . 77 . 73 . 77 80 . . . . 85 . . .
    90 . 85 . 81 . 85 90 . . . . 88 . 85 .
    86 . 83 . 78 . 83 86 . . . . 85 . 83 .
    85 . 81 . 76 . 81 85 . . . . 83 . 81 .
    80 . 83 . 85 . 89 . . . . . - . . .`) };
  /* 초저음 드론 음: 근음을 MIDI 22~33 (약 29~55Hz) 안으로 */
  function drone(r) { return 22 + (((r - 22) % 12) + 12) % 12; }

  /* 보스마다 설정: 곡, 템포, 크기 */
  var LV = {
    1: { song: "A", bpm: 132, vol: 2.05 }, 2: { song: "E", bpm: 142, vol: 2.0 }, 3: { song: "B", bpm: 152, vol: 2.0 }, 4: { song: "F", bpm: 158, vol: 1.75 },
    5: { song: "G", bpm: 164, vol: 2.0 }, 6: { song: "H", bpm: 170, vol: 2.0 }, 7: { song: "C", bpm: 178, vol: 2.2 }, 8: { song: "D", bpm: 112, vol: 1.8 } };
  function make(lv) {
    var P = LV[lv], SG = SONGS[P.song], BEAT = 60 / P.bpm, BAR = BEAT * 4, BARS = P.song === "C" ? 24 : P.song === "D" ? 48 : 32, L = SG.MEL.length;
    var plan = {
      A: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0], two = bar >= 16;
        /* 통통 튀는 4분 베이스: 근음 → 5도 → 근음 → 옥타브, 짧게 */
        [0, 7, 0, 12].forEach(function (iv, i) { tone(c, out, t + i * BEAT, r + iv, 0.07, BEAT * 0.35, "square", 650); });
        /* 엇박 화음 (움-파) */
        [0.5, 1.5, 2.5, 3.5].forEach(function (b) { ch[1].forEach(function (m) { tone(c, out, t + b * BEAT, m - 12, 0.014, BEAT * 0.22, "square", 1600); }); });
        SG.MEL[k].forEach(function (n) {
          var d = Math.min(n[2] * BEAT * 0.9, BEAT * 0.55 + (n[2] > 1 ? BEAT : 0));
          tone(c, out, t + n[0] * BEAT, n[1], 0.08, d, "square", 2600);
          if (two) tone(c, out, t + n[0] * BEAT, n[1] - 12, 0.025, d, "sawtooth", 1500);
        });
        /* 행진 북: 킥 1·3, 스네어 2·4, 2마디마다 끝에 스네어 두 번 */
        [0, 2].forEach(function (b) { kick(c, out, t + b * BEAT, 0.2); });
        [1, 3].forEach(function (b) { snare(c, out, t + b * BEAT, 0.1); });
        if (k % 2 === 1) [3.5, 3.75].forEach(function (b) { snare(c, out, t + b * BEAT, 0.06); });
        if (two) for (var h = 0; h < 8; h++) hat(c, out, t + h * BEAT / 2, h % 2 ? 0.018 : 0.03);
      },
      B: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0];
        /* 8분 베이스 질주: 근음 연타, 마지막만 옥타브 */
        for (var i = 0; i < 8; i++) tone(c, out, t + i * BEAT / 2, r + (i === 7 ? 12 : 0), 0.06, BEAT * 0.42, "sawtooth", 520);
        /* 톱니파 리드 두 겹 (조금 어긋나 두껍게) */
        SG.MEL[k].forEach(function (n) { var d = n[2] * BEAT * 0.88, at = t + n[0] * BEAT;
          tone(c, out, at, n[1], 0.05, d, "sawtooth", 3200); tone(c, out, at, n[1], 0.035, d, "sawtooth", 2600).detune.value = 14;
          if (bar >= 16) tone(c, out, at, n[1] - 12, 0.02, d, "square", 1400); });
        /* 화음은 1박에 길게 */
        ch[1].forEach(function (m) { tone(c, out, t, m - 12, 0.012, BAR * 0.8, "sawtooth", 1200); });
        /* 북: 박마다 킥, 2·4 스네어, 마디 끝 스네어 연타 (2마디마다 16분 넷, 4마디마다 8개) */
        [0, 1, 2, 3].forEach(function (b) { kick(c, out, t + b * BEAT, 0.17); });
        [1, 3].forEach(function (b) { snare(c, out, t + b * BEAT, 0.12); });
        if (k % 4 === 3) for (var s = 0; s < 8; s++) snare(c, out, t + (2 + s / 4) * BEAT, 0.05 + s * 0.008);
        else if (k % 2 === 1) [3, 3.25, 3.5, 3.75].forEach(function (b) { snare(c, out, t + b * BEAT, 0.07); });
        for (var h = 0; h < 16; h++) hat(c, out, t + h * BEAT / 4, h % 4 === 2 ? 0.03 : 0.014);
      },
      C: function (c, out, bar, t) {
        var k = bar % L, up = Math.floor(bar / 8), ch = SG.CH[k], r = ch[0] + up;   /* 8마디마다 반음 올림 */
        /* 옥타브로 펼친 16분 분산화음 */
        var ar = [0, 1, 2, 3, 2, 1, 0, 3]; for (var i = 0; i < 16; i++) { var q = ar[i % 8], m = q === 3 ? ch[1][0] + 12 : ch[1][q]; tone(c, out, t + i * BEAT / 4, m + up + (i >= 8 ? 12 : 0), 0.022, BEAT * 0.22, "square", 3000); }
        /* 8분 옥타브 베이스 */
        for (var j = 0; j < 8; j++) tone(c, out, t + j * BEAT / 2, r + (j % 2 ? 12 : 0), 0.055, BEAT * 0.4, "sawtooth", 800);
        SG.MEL[k].forEach(function (n) { var d = n[2] * BEAT * 0.94, at = t + n[0] * BEAT;
          lead(c, out, at, n[1] + up, 0.055, d); tone(c, out, at, n[1] + up - 12, 0.035, d, "sawtooth", 2200); });
        /* 북: 8분 킥(두 발), 1·3 스네어 크게, 4마디마다 크래시, 8마디 끝 북 굴리기 */
        for (var b = 0; b < 8; b++) kick(c, out, t + b * BEAT / 2, b % 2 ? 0.1 : 0.16);
        [1, 3].forEach(function (x) { snare(c, out, t + x * BEAT, 0.13); });
        if (k % 4 === 0) hiss(c, out, t, 0.08, 1.3, "highpass", 4500);
        if (k === 7) for (var s = 0; s < 8; s++) tone(c, out, t + (2 + s / 4) * BEAT, 50 - s, 0.09, 0.12, "triangle");
      },
      E: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0], T3 = BEAT / 3, hi = bar >= 16;
        /* 셋잇단 춤: 쿵(베이스)-짝(화음)-짝 */
        for (var b = 0; b < 4; b++) {
          tone(c, out, t + b * BEAT, r + (b % 2 ? 7 : 0), 0.075, T3 * 1.1, "square", 620);
          [1, 2].forEach(function (x) { ch[1].forEach(function (m) { tone(c, out, t + (b * 3 + x) * T3, m, 0.009, T3 * 0.5, "square", 1700); }); });
          kick(c, out, t + b * BEAT, b % 2 ? 0.12 : 0.19); if (b % 2) snare(c, out, t + b * BEAT, 0.09);
          for (var x3 = 0; x3 < 3; x3++) hat(c, out, t + (b * 3 + x3) * T3, x3 ? 0.014 : 0.026);
        }
        /* 두 칼: 앞 두 박은 사각파, 뒤 두 박은 톱니파가 받음. 뒤 16마디는 3도 아래 겹침 */
        SG.MEL[k].forEach(function (n) { var at = t + n[0] * BEAT, d = Math.max(0.06, n[2] * BEAT * 0.86), one = n[0] < 2;
          tone(c, out, at, n[1], one ? 0.07 : 0.06, d, one ? "square" : "sawtooth", one ? 2800 : 2500);
          if (hi) tone(c, out, at, n[1] - 12, 0.028, d, "sawtooth", 1500); });
        if (k % 4 === 3) [9, 10, 11].forEach(function (x4) { snare(c, out, t + x4 * T3, 0.07); });
      },
      F: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0], hi = bar >= 16;
        /* 3+3+2 로 내려찍기: 낮은 북 + 5도 겹친 저음 */
        [0, 1.5, 3].forEach(function (b, i) { var d = i < 2 ? 1.3 : 0.85;
          kick(c, out, t + b * BEAT, 0.22); tone(c, out, t + b * BEAT, 33 - i * 2, 0.12, 0.22, "triangle");
          tone(c, out, t + b * BEAT, r, 0.07, d * BEAT, "sawtooth", 560); tone(c, out, t + b * BEAT, r + 7, 0.045, d * BEAT, "sawtooth", 560); });
        /* 작은 북(톰) 16분 굴림, 2·4박 스네어 */
        for (var i = 0; i < 16; i++) if (i % 6 !== 0) tone(c, out, t + i * BEAT / 4, i % 4 === 2 ? 50 : 45, i % 2 ? 0.02 : 0.034, 0.07, "triangle");
        [1, 3].forEach(function (b) { snare(c, out, t + b * BEAT, 0.12); });
        SG.MEL[k].forEach(function (n) { var at = t + n[0] * BEAT, d = n[2] * BEAT * 0.9;
          tone(c, out, at, n[1], 0.052, d, "sawtooth", 2400); tone(c, out, at, n[1], 0.032, d, "sawtooth", 2100).detune.value = -13;
          if (hi) tone(c, out, at, n[1] - 5, 0.02, d, "square", 1500); });
        if (k % 8 === 7) for (var s = 0; s < 8; s++) tone(c, out, t + (2 + s / 4) * BEAT, 52 - s, 0.09, 0.12, "triangle");
        if (k % 4 === 0) hiss(c, out, t, 0.06, 1.1, "highpass", 4500);
      },
      G: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0], hi = bar >= 16;
        /* 쿵쿵 끊는 저음 8분 (마디 셋째 박은 비움) + 8분 킥 */
        [0, 0.5, 1, 1.5, 2.5, 3, 3.5].forEach(function (b, i) { tone(c, out, t + b * BEAT, r, 0.07, BEAT * 0.26, "sawtooth", 480); tone(c, out, t + b * BEAT, r + (i === 6 ? 12 : 7), 0.03, BEAT * 0.26, "square", 520); });
        for (var b = 0; b < 8; b++) kick(c, out, t + b * BEAT / 2, b % 2 ? 0.09 : 0.18);
        [1, 3].forEach(function (x) { snare(c, out, t + x * BEAT, 0.13); });
        /* 성문 종: 2마디마다 */
        if (k % 2 === 0) [0, 12, 19.02, 24.3].forEach(function (iv, i) { tone(c, out, t, ch[1][0] + 12 + iv, 0.05 / (i + 1), 1.4 - i * 0.25, "sine"); });
        SG.MEL[k].forEach(function (n) { var at = t + n[0] * BEAT, d = Math.max(0.09, n[2] * BEAT * 0.88);
          lead(c, out, at, n[1], 0.055, d); tone(c, out, at, n[1] - 12, 0.036, d, "sawtooth", 1700);
          if (hi) tone(c, out, at, n[1] + 12, 0.012, d, "square", 3600); });
        for (var h = 0; h < 8; h++) hat(c, out, t + h * BEAT / 2, h % 2 ? 0.032 : 0.016);
        if (k % 4 === 3) [2.5, 2.75, 3, 3.25, 3.5, 3.75].forEach(function (x, i) { snare(c, out, t + x * BEAT, 0.05 + i * 0.012); });
      },
      H: function (c, out, bar, t) {
        var k = bar % L, ch = SG.CH[k], r = ch[0], hi = bar >= 16;
        /* 벽: 16분 분산화음이 쉬지 않고 오르내림 */
        for (var i = 0; i < 16; i++) { var up = i % 8 < 4, q = up ? i % 4 : 3 - i % 4, m = q === 3 ? ch[1][0] + 12 : ch[1][q]; tone(c, out, t + i * BEAT / 4, m, 0.022, BEAT * 0.22, "square", 2600); }
        for (var j = 0; j < 8; j++) tone(c, out, t + j * BEAT / 2, r + (j % 4 === 2 ? 12 : 0), 0.062, BEAT * 0.38, "sawtooth", 700);
        /* 묻고(앞 반) 답하기(뒤 반은 한 옥타브 아래가 메아리) */
        SG.MEL[k].forEach(function (n) { var at = t + n[0] * BEAT, d = Math.max(0.07, n[2] * BEAT * 0.9);
          tone(c, out, at, n[1], 0.055, d, "square", 3000); tone(c, out, at, n[1], 0.03, d, "sawtooth", 2600).detune.value = 11;
          if (n[0] < 2) tone(c, out, at + 2 * BEAT, n[1] - 12, hi ? 0.036 : 0.022, d, "sawtooth", 1800); });
        for (var b = 0; b < 8; b++) kick(c, out, t + b * BEAT / 2, b % 2 ? 0.11 : 0.17);
        [1, 3].forEach(function (x) { snare(c, out, t + x * BEAT, 0.13); });
        [0.75, 2.75].forEach(function (x) { snare(c, out, t + x * BEAT, 0.05); });
        for (var h = 0; h < 16; h++) hat(c, out, t + h * BEAT / 4, h % 4 === 2 ? 0.03 : 0.012);
        if (k === 0 || k === 4) hiss(c, out, t, 0.07, 1.2, "highpass", 4500);
        if (k === 7) for (var s = 0; s < 8; s++) snare(c, out, t + (2 + s / 4) * BEAT, 0.05 + s * 0.01);
      },
      D: function (c, out, bar, t) {
        var k = bar % L, two = bar >= 16, three = bar >= 32, ch = SG.CH[k], r = ch[0];
        /* 초저음 드론 + 그 옥타브 위 */
        tone(c, out, t, drone(r), 0.13, BAR * 0.98, "sine"); tone(c, out, t, drone(r) + 12, 0.05, BAR * 0.95, "triangle", 300);
        /* 어두운 합창 화음 */
        choir(c, out, t, ch[1], two ? 0.012 : 0.015, BAR * 0.98);
        /* 낮은 금관 주선율 (한 옥타브 아래 겹침), 2부에만 아주 작은 위 옥타브 */
        SG.MEL[k].forEach(function (n) { var d = n[2] * BEAT * 0.95, at = t + n[0] * BEAT;
          tone(c, out, at, n[1], 0.06, d, "sawtooth", 750); tone(c, out, at, n[1] - 12, 0.05, d, "sawtooth", 420);
          if (two) tone(c, out, at, n[1] + 12, 0.008, d, "triangle"); });
        if (!two) {
          /* 1부: 느리고 무거운 박. 팀파니 1·3박, 4마디마다 끝에 팀파니 굴리기 */
          timp(c, out, t, drone(r) + 12, 0.2); timp(c, out, t + 2 * BEAT, drone(r) + 19, 0.14);
          if (k % 4 === 3) for (var s = 0; s < 8; s++) timp(c, out, t + (3 + s / 8) * BEAT, drone(r) + 12, 0.05 + s * 0.012);
        } else {
          /* 2부: 낮은 8분 반복(근음·5도)으로 몰아침, 팀파니 8분, 2·4박 낮은 스네어 */
          for (var i = 0; i < 8; i++) tone(c, out, t + i * BEAT / 2, drone(r) + 12 + (i % 4 === 3 ? 7 : 0), 0.07, BEAT * 0.4, "sawtooth", 380);
          for (var j = 0; j < 8; j++) timp(c, out, t + j * BEAT / 2, drone(r) + 12, j % 2 ? 0.08 : 0.15);
          [1, 3].forEach(function (b) { hiss(c, out, t + b * BEAT, 0.09, 0.22, "bandpass", 900, 0.9); });
          if (k % (three ? 2 : 4) === 0) hiss(c, out, t, 0.05, 1.6, "highpass", 3500);
          if (three) {   /* 3부 (v70): 16분 저음, 두 배 빠른 킥·스네어, 한 옥타브 위 금관 */
            for (var q = 0; q < 16; q++) tone(c, out, t + q * BEAT / 4, drone(r) + 24 + (q % 8 === 6 ? 7 : q % 8 === 7 ? 12 : 0), 0.026, BEAT * 0.2, "sawtooth", 700);
            for (var kk = 0; kk < 8; kk++) kick(c, out, t + kk * BEAT / 2, kk % 2 ? 0.07 : 0.11);
            [0.5, 1.5, 2.5, 3.5].forEach(function (b) { snare(c, out, t + b * BEAT, 0.06); });
            SG.MEL[k].forEach(function (n) { tone(c, out, t + n[0] * BEAT, n[1] + 12, 0.03, n[2] * BEAT * 0.92, "sawtooth", 1900); });
          }
        }
      } }[P.song];
    function schedBar(c, out, bar, t) { plan(c, out, ((bar % BARS) + BARS) % BARS, t); }
    return { name: "s" + lv, no: lv, song: P.song, title: SG.name, BPM: P.bpm, BEAT: BEAT, BAR: BAR, BARS: BARS, schedBar: schedBar, LOOP: BAR * BARS, VOL: P.vol, bus: bus };
  }
  /* 출력: 아주 짧은 울림만 (전투곡은 또렷하게). { input, master } */
  function bus(c, dest) {
    var input = c.createGain(), master = c.createGain(), dl = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter(), wet = c.createGain(), cp = c.createDynamicsCompressor();
    master.gain.value = 0;
    dl.delayTime.value = 0.11; fb.gain.value = 0.18; lp.type = "lowpass"; lp.frequency.value = 3000; wet.gain.value = 0.18;
    input.connect(cp); cp.connect(master); input.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(master);
    master.connect(dest || c.destination);
    return { input: input, master: master };
  }
  /* 승리 팡파르: 위로 달리는 셋잇단 → 높은 음 길게 + 장조 화음. 길이(초) 돌려줌 */
  function fanfare(c, out, t) {
    var s = 0.11;
    [[0, 69], [1, 73], [2, 76], [3, 81, 3], [6, 76], [7, 81], [8, 85, 2], [10, 83], [11, 85], [12, 88, 9]].forEach(function (n) {
      var d = (n[2] || 1) * s * 0.95; lead(c, out, t + n[0] * s, n[1], 0.07, d); tone(c, out, t + n[0] * s, n[1] - 12, 0.03, d, "sawtooth", 2200);
    });
    [[0, [57, 61, 64]], [12 * s, [57, 61, 64, 69]]].forEach(function (x) { x[1].forEach(function (m) { tone(c, out, t + x[0], m, 0.025, x[0] ? 1.2 : 0.3, "sawtooth", 1800); }); });
    tone(c, out, t + 12 * s, 33, 0.12, 1.2, "sine");
    kick(c, out, t, 0.3); kick(c, out, t + 12 * s, 0.35); hiss(c, out, t + 12 * s, 0.07, 1.1, "highpass", 5000);
    return 12 * s + 1.3;
  }
  /* 패배 하강음: 반음씩 내려가다 낮게 길게 떨림 */
  function fall(c, out, t) {
    [72, 71, 70, 69].forEach(function (m, i) { lead(c, out, t + i * 0.2, m, 0.08, 0.18); });
    var o = c.createOscillator(), g = c.createGain(), lf = c.createOscillator(), lg = c.createGain();
    o.type = "square"; o.frequency.setValueAtTime(hz(64), t + 0.8); o.frequency.exponentialRampToValueAtTime(hz(57), t + 1.5);
    lf.frequency.value = 7; lg.gain.value = 18; lf.connect(lg); lg.connect(o.detune);
    env(g, t + 0.8, 0.01, 0.07, 0.8); o.connect(g); g.connect(out); o.start(t + 0.8); o.stop(t + 1.7); lf.start(t + 0.8); lf.stop(t + 1.7);
    tone(c, out, t + 0.8, 33, 0.14, 0.9, "sine");
    return 1.7;
  }
  /* 미리듣기·검사용 (브라우저 OfflineAudioContext). kind = "s1"~"s8" | "win" | "lose" */
  function render(kind, sec, rate) {
    var O = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!O) return null;
    rate = rate || 22050;
    var c = new O(1, Math.ceil(sec * rate), rate), sg = /^s\d$/.test(kind) ? Battle[kind] : null, b = bus(c);
    b.master.gain.value = 1;
    if (sg && sg.schedBar) for (var i = 0, t = 0.05; t < sec; i++, t += sg.BAR) sg.schedBar(c, b.input, i, t);
    else Battle[kind === "win" ? "fanfare" : "fall"](c, b.input, 0.05);
    return c.startRendering();
  }
  var Battle = { SONGS: SONGS, LV: LV, s1: make(1), s2: make(2), s3: make(3), s4: make(4), s5: make(5), s6: make(6), s7: make(7), s8: make(8), of: function (no) { return Battle["s" + Math.max(1, Math.min(8, no | 0 || 1))]; }, drone: drone, fanfare: fanfare, fall: fall, render: render, JVOL: 1.8 };
  if (typeof module !== "undefined" && module.exports) module.exports = Battle;
  root.Battle = Battle;
})(this);
