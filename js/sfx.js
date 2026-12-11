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
  var SOUNDS = {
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
  Sfx.play = function (name, delay) {
    try {
      if (!Sfx.enabled() || !SOUNDS[name]) return;
      var c = ac();
      if (!c) return;
      if (delay) setTimeout(function () { try { SOUNDS[name](c); } catch (e) {} }, delay * 1000);
      else SOUNDS[name](c);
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
