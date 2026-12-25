/* 목소리 (v67): 이야기 컷과 보스 대사를 읽어 줌.
   - 먼저 assets/voice/<이름>.mp3. 파일이 없거나 못 불러오면 브라우저의 한국어 읽기(speechSynthesis, ko-KR)로 대신 읽음.
   - 말하는 이(role)마다 목소리 높이(pitch)·빠르기(rate)가 다름. mp3 는 tools/make-voice.py 가 같은 대사로 만듦.
   - v70: 조용히 넘어가지 않게: 브라우저가 막으면 다음 탭에서, 화면이 숨어서 끊겼으면 돌아왔을 때, 읽기가 시작되지 않으면 한 번 더 읽음.
   - 설정 '효과음' 끔·목소리 끔(🔇)·목소리 크기 0 이면 안 읽음. 새로 읽거나 stop() 하면 앞 대사는 바로 끊김. */
(function (root) {
  "use strict";
  var KEY = "rhcsa-voice", LANG = "ko-KR", WAIT = 4000;
  /* N 내레이션, P 팽수, M 팽순, K 꽥꽥, E 황제 꽥꽥, B 대마왕, S 물범, H 상어, O 범고래 */
  var ROLE = { N: { pitch: 1, rate: 1 }, P: { pitch: 1.35, rate: 1.08 }, M: { pitch: 1.65, rate: 1.04 }, K: { pitch: 1.15, rate: 1.15 }, E: { pitch: 0.7, rate: 0.92 },
    B: { pitch: 0.1, rate: 0.8 }, S: { pitch: 0.75, rate: 1.05 }, H: { pitch: 0.55, rate: 1.12 }, O: { pitch: 0.4, rate: 0.92 } };
  var Voice = { ROLE: ROLE, KEY: KEY, vol: 100, sound: function () { return !(root.Sfx && root.Sfx.enabled) || root.Sfx.enabled(); } };
  var au = null, run = 0, timer = null, nofile = 0, primed = false, cur = null, cut = null, dog = null, gest = null;
  function pref() { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } }
  Voice.pref = pref;
  Voice.setPref = function (on) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) {} if (!on) stop(); };
  function level() { return Math.max(0, Math.min(100, +Voice.vol || 0)) / 100; }
  Voice.on = function () { return pref() && Voice.sound() && level() > 0; };
  function synth() { try { return typeof root.SpeechSynthesisUtterance === "function" && root.speechSynthesis || null; } catch (e) { return null; } }
  function korean(sy) { try { var v = sy.getVoices().filter(function (x) { return /^ko\b/i.test(x.lang); }); return v.filter(function (x) { return x.localService; })[0] || v[0] || null; } catch (e) { return null; } }
  /* 아이폰은 탭 안에서 한 번 읽어야 그 뒤에도 읽어 줌: 소리 없는 한 마디로 미리 허락받음 */
  function prime(sy) { if (primed) return; primed = true; try { var u = new root.SpeechSynthesisUtterance(" "); u.volume = 0; u.lang = LANG; sy.speak(u); } catch (e) {} }
  function tts(parts, my) {
    var sy = synth(); if (!sy) return;
    var ko = korean(sy), k = 0;
    function next() {
      if (my !== run) return;
      if (k >= parts.length) { cur = null; return; }
      var p = parts[k++], r = ROLE[p[0]] || ROLE.N, u = new root.SpeechSynthesisUtterance(p[1]);
      u.lang = LANG; if (ko) u.voice = ko; u.pitch = r.pitch; u.rate = r.rate; u.volume = level();
      var began = false; u.onstart = function () { began = true; }; u.onend = next;
      /* 앞 말을 끊자마자 읽으라고 하면 크롬이 가끔 통째로 빠뜨림: 1.5초 안에 시작하지 않으면 한 번만 다시 */
      clearTimeout(dog); dog = setTimeout(function () { if (my !== run || began || sy.speaking) return; try { sy.cancel(); sy.speak(u); } catch (e) {} }, 1500);
      Voice._u = u;   /* 붙잡아 두지 않으면 크롬에서 onend 가 안 올 때가 있음 */
      try { sy.speak(u); } catch (e) {}
    }
    try { if (sy.paused) sy.resume(); } catch (e) {}
    next();
  }
  function drop() { if (au) { try { au.onerror = au.onplaying = null; au.pause(); au.removeAttribute("src"); au.load(); } catch (e) {} au = null; } clearTimeout(timer); timer = null; clearTimeout(dog); dog = null; }
  function stop() { run++; cur = null; cut = null; ungest(); drop(); var sy = synth(); if (sy) try { sy.cancel(); } catch (e) {} }
  Voice.stop = stop;
  /* 브라우저가 소리를 막음(아직 사용자가 화면을 안 누름): 다음에 누르면 지금 대사를 다시 */
  var GEST = ["pointerup", "click", "keydown"];
  function ungest() { if (!gest) return; try { GEST.forEach(function (n) { root.removeEventListener(n, gest, true); }); } catch (e) {} gest = null; }
  function onGesture(my) {
    ungest();
    gest = function () { ungest(); setTimeout(function () { if (my === run && cur) Voice.play(cur.name, cur.parts); }, 60); };   /* 그 탭으로 다음 장면에 갔으면 run 이 바뀌어 안 읽음 */
    try { GEST.forEach(function (n) { root.addEventListener(n, gest, true); }); } catch (e) {}
  }
  /* name: 파일 이름, parts: [[role, 말], ...] (파일이 없을 때 읽을 말) */
  Voice.play = function (name, parts) {
    stop();
    parts = parts || [];
    if (!name && !parts.length || !Voice.on()) return false;
    var my = run, sy = synth(), done = false, again = false;
    cur = { name: name, parts: parts };
    if (Date.now() - nofile < 3e5 || !name || typeof Audio === "undefined") { tts(parts, my); return true; }   /* 파일이 없는 곳인 줄 알면 5분 동안은 바로 읽음 */
    if (sy) prime(sy);
    function fallback(dead) { if (done || my !== run) return; done = true; if (dead) nofile = Date.now(); drop(); tts(parts, my); }
    try {
      au = new Audio(); au.volume = level();
      au.onerror = function () { fallback(true); };
      au.onplaying = function () { done = true; clearTimeout(timer); };
      au.onended = function () { if (my === run) cur = null; };
      au.src = "assets/voice/" + name + ".mp3?v=" + (root.Assets && root.Assets.V || "");
      timer = setTimeout(function () { fallback(false); }, WAIT);   /* 인터넷이 느려 안 나오면 읽어 줌 */
      var start = function () {
        var pr = au.play();
        if (pr && pr.catch) pr.catch(function (e) {
          var n = e && e.name; if (my !== run) return;
          if (n === "NotAllowedError") { done = true; clearTimeout(timer); onGesture(my); }
          else if (n !== "AbortError") fallback(true);
          else if (!again && au) { again = true; start(); }   /* 재생이 도중에 취소됨: 한 번 더, 그래도 안 되면 timer 가 읽어 줌 */
        });
      };
      start();
    } catch (e) { fallback(true); }
    return true;
  };
  Voice._t = { reset: function () { nofile = 0; primed = false; }, nofile: function () { return nofile; } };
  Voice.state = function () { return { now: cur && cur.name, file: !!(au && !au.paused), waiting: !!gest, cut: cut && cut.name }; };
  /* 탭을 숨기면 끊고, 돌아오면 끊긴 대사를 처음부터 다시 (그 사이 다른 대사로 넘어갔으면 stop 이 지움) */
  try { root.document.addEventListener("visibilitychange", function () {
      if (root.document.hidden) { var c = cur; stop(); cut = c; }
      else if (cut) { var d = cut; cut = null; Voice.play(d.name, d.parts); }
    }); root.addEventListener("pagehide", stop); } catch (e) {}
  if (typeof module !== "undefined" && module.exports) module.exports = Voice;
  else root.Voice = Voice;
})(typeof window !== "undefined" ? window : this);
