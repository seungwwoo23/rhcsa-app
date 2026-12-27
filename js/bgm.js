/* 배경음 (v52): 기본 모드 = 겨울 곡 "눈 오는 밤" (js/winter.js, 코드로 합성), 하드 모드 = assets/bgm/hard.mp3 반복.
   - 모드를 바꾸면 0.75초 동안 서로 교차해서 바뀜.
   - hard.mp3 는 사용자가 직접 넣음 (저장소·관리자 테스트판에 넣지 않음, .gitignore). 없으면 합성한 대체곡 (js/hardsong.js, v64).
   - v65 하드 곡 순서: ① 사용자가 설정에서 고른 파일 (이 기기의 IndexedDB 에만, 어디에도 안 보냄) ② hard.mp3 ③ 대체곡.
   - v77 기본 모드에서도 내 파일: ① 기본 모드용으로 고른 파일, 또는 '하드와 같은 곡' ② 겨울 곡. 저장은 하드 곡과 같은 IndexedDB.
     파일 곡은 두 모드가 <audio> 하나를 같이 써서 (주소만 바꿈) 겹쳐 날 수 없음.
   - 끄는 버튼은 없고 크기(0~100, 둘 다 같은 값)만. 0 이면 재생하지 않음. 설정 '효과음' 을 끄면 배경음도 안 남.
   - 자동 재생 막힘: 첫 탭·키 뒤에 시작 (손가락은 뗄 때 허락됨). 탭이 숨으면 멈추고, 돌아오면 이어서.
   - 효과음이 날 때는 잠깐 작게 (긴 연출 소리는 더 오래). 오프닝·엔딩 스토리 동안은 쉼.
   - v64 하드 이야기: scene("dark"|"calm") 이면 목소리 아래로 작게 분위기 음악 (대체곡 / 겨울 곡), scene(null) 이면 원래 곡.
   - v55 보스전: battle(보스 번호 1~8) 이면 그 보스의 전투곡 (js/battle.js) 으로 0.3초 만에 바꾸고, battle(null) 이면 원래 곡으로.
     jingle("win"|"lose") = 전투곡을 멈추고 승리 팡파르·패배 하강음, 끝나면 원래 곡. */
(function (root) {
  "use strict";
  var G = typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : root;   /* 검사(node)에서도 같은 전역 */
  var SRC = "assets/bgm/hard.mp3", DEF = 25, NONE = "rhcsa-bgm-none", DAY = 864e5, XF = 0.75;
  /* 하드 곡 파일이 없으면 브라우저가 404 기록을 한 줄 남김 (막을 수 없음). 그래서 없음을 기억해 하루에 한 번만 확인.
     슬라이더를 움직이면 (파일을 넣었을 수 있으니) 바로 다시 확인 */
  /* 내 컴퓨터에서 열었으면 (파일을 방금 넣었을 수 있음) 기억하지 않고 켤 때마다 확인. 관리자 테스트판은 SRC 가 비어 있어 아예 찾지 않음 */
  var LOCAL = (function () { try { return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|)$/.test(root.location.hostname); } catch (e) { return false; } })();
  function noneAt() { try { return +localStorage.getItem(NONE) || 0; } catch (e) { return 0; } }
  function setNone(on) { try { if (on) localStorage.setItem(NONE, String(Date.now())); else localStorage.removeItem(NONE); } catch (e) {} }
  var mode = null, xf = XF, jT = null, au = null, want = false, vol = DEF, gate = false, missing = !SRC || !LOCAL && Date.now() - noneAt() < DAY, mood = null, own = false, pick = null, low = null, same = false, cur = null, holds = {}, duck = 1, duckT = null, fadeT = null;
  var Bgm = { SRC: SRC, DEF: DEF, XF: XF, WVOL: 4.5, sound: function () { return true; } };

  function level() { return Math.max(0, Math.min(100, Math.round(+vol || 0))); }
  function held() { for (var k in holds) if (holds[k]) return true; return false; }
  function hidden() { try { return !!root.document.hidden; } catch (e) { return false; } }
  function base() { return gate && level() > 0 && Bgm.sound() && !held() && !hidden(); }
  /* 지금 나야 하는 곡: 하드 / 겨울 */
  function hardNone() { return !pick && missing; }   /* 하드용 파일이 하나도 없음 */
  function hardFile() { return pick ? pick.url : missing ? null : SRC; }
  /* 지금 모드에서 틀 파일의 주소 (v77). 없으면 합성 곡 */
  function file() { return want || same ? hardFile() : low ? low.url : null; }
  function none() { return !file(); }
  /* v67: 사용자가 고른 곡이 있으면 보스전·하드 시작 이야기에서도 그 곡 (설정에서 끌 수 있음) */
  function aVol() { return target() * (mood ? 0.5 : 1); }
  function mine() { return own && want && !none() && mood !== "calm"; }
  function should() { return (mine() || !mode && !mood) && !none() && base(); }
  /* 합성 곡: 하드 이야기면 그 분위기, 보스전이면 전투곡, 하드인데 파일이 없으면 대체곡, 아니면 기본 모드의 겨울 곡 */
  function song() { return mood ? (mood === "calm" ? G.Winter : G.HardSong) : mode ? G.Battle && G.Battle.of(mode) : want ? G.HardSong : G.Winter; }
  function wShould() { return !mine() && (mood || mode || none()) && base() && !!song(); }
  function target() { return Math.pow(level() / 100, 1.6) * duck; }   /* 귀에 고르게: 작은 값은 더 작게 */

  /* ───── 하드 곡 (파일) ───── */
  function make() {
    if (au || typeof Audio === "undefined") return au;
    try {
      au = new Audio(); au.loop = true; au.preload = "auto"; au.volume = 0;
      au.onerror = function () {
        if (low && cur === low.url) { usePick(null, "basic"); return; }
        if (pick) { usePick(null); return; }   /* 고른 파일을 못 틀면 다음 순서로 (저장한 것은 그대로 둠) */
        missing = true; setNone(true); stop(true); au = null; sync();   /* 파일이 없음: 하루 동안 다시 시도하지 않음 */
      };
      au.oncanplay = function () { if (cur === SRC) setNone(false); };
      load();
    } catch (e) { au = null; }
    return au;
  }
  function load() { cur = file(); au.src = cur; }
  /* 부드럽게 크기 바꾸기 (sec 초, 기본 교차 시간) */
  function fadeTo(v, then, sec) {
    clearInterval(fadeT);
    if (!au) return;
    var from = au.volume, n = 0, N = Math.max(1, Math.round((sec == null ? XF : sec) / 0.03));
    fadeT = setInterval(function () {
      if (++n > N) return;
      try { au.volume = Math.max(0, Math.min(1, from + (v - from) * n / N)); } catch (e) {}
      if (n >= N) { clearInterval(fadeT); fadeT = null; if (then) then(); }
    }, 30);
  }
  function stop(now) {
    if (!au) return;
    if (now) { clearInterval(fadeT); try { au.pause(); } catch (e) {} return; }
    fadeTo(0, function () { try { au.pause(); } catch (e) {} }, xf);
  }

  /* ───── 사용자가 고른 파일 (v65) ─────
     이 기기의 IndexedDB 에만 저장. 내용을 그대로(ArrayBuffer) 넣어 두고, 켤 때 꺼내 blob 주소로 틂 */
  var DB = "rhcsa-bgm", MAX = 60 * 1048576;
  function db(rw, fn) {
    return new Promise(function (ok, no) {
      var q = root.indexedDB.open(DB, 1);
      q.onupgradeneeded = function () { q.result.createObjectStore("song"); };
      q.onerror = function () { no(q.error); };
      q.onsuccess = function () {
        var d = q.result, t = d.transaction("song", rw ? "readwrite" : "readonly"), r = fn(t.objectStore("song"));
        t.oncomplete = function () { d.close(); ok(r.result); };
        t.onerror = t.onabort = function () { d.close(); no(t.error); };
      };
    });
  }
  /* rec = { name, type, buf } | null. 같은 <audio> 를 계속 씀 (휴대폰은 한 번 허락된 것만 나중에도 틀 수 있음) */
  function usePick(rec, which) {
    var basic = which === "basic", old = basic ? low : pick, was = file();
    if (basic) same = !!(rec && rec.same);
    var p = rec && rec.buf ? { name: rec.name, size: rec.buf.byteLength, url: URL.createObjectURL(new Blob([rec.buf], { type: rec.type || "audio/mpeg" })) } : null;
    if (basic) low = p; else pick = p;
    if (au && (old && cur === old.url || was !== file())) {   /* 지금 모드의 곡이 바뀌었거나, 올려 둔 곡이 없어짐 */
      clearInterval(fadeT); stop(true); cur = null;
      if (none()) au = null; else { try { au.volume = 0; load(); } catch (e) { au = null; } }
    }
    if (old) try { URL.revokeObjectURL(old.url); } catch (e) {}
    sync();
  }
  function playable(url) {   /* 틀 수 있는 소리 파일인지. 대답이 늦으면 (휴대폰) 되는 것으로 봄 */
    return new Promise(function (ok) {
      var a = new Audio(), t = setTimeout(function () { ok(true); }, 6000);
      a.preload = "metadata"; a.onloadedmetadata = function () { clearTimeout(t); ok(true); }; a.onerror = function () { clearTimeout(t); ok(false); };
      a.src = url;
    });
  }
  /* 고르기: 끝나면 {name,size}. 안 되면 이유("big" | "bad" | "store")로 거절하고, 전에 고른 곡은 그대로 */
  Bgm.pick = function (file, which) {   /* which = "basic" 이면 기본 모드용 (v77) */
    if (file.size > MAX) return Promise.reject("big");
    var u = URL.createObjectURL(file);
    return playable(u).then(function (yes) {
      URL.revokeObjectURL(u); if (!yes || !file.size) throw "bad";
      return file.arrayBuffer();
    }).then(function (buf) {
      var rec = { name: String(file.name || "고른 곡"), type: file.type, buf: buf };
      return db(true, function (s) { return s.put(rec, slot(which)); }).then(function () { usePick(rec, which); return Bgm.picked(which); }, function () { throw "store"; });
    });
  };
  function slot(which) { return which === "basic" ? "basic" : "hard"; }
  Bgm.unpick = function (which) { return db(true, function (s) { return s.delete(slot(which)); }).then(function () { usePick(null, which); }); };
  Bgm.picked = function (which) { var p = which === "basic" ? low : pick; return p ? { name: p.name, size: p.size } : null; };
  /* 기본 모드에서 하드와 같은 곡 (v77): 파일을 또 저장하지 않고 표시만. 하드 곡을 바꾸면 같이 바뀜 */
  Bgm.useSame = function () { var r = { same: true }; return db(true, function (s) { return s.put(r, "basic"); }).then(function () { usePick(r, "basic"); }); };
  Bgm.same = function () { return same; };
  Bgm.ready = root.indexedDB ? Promise.all(["hard", "basic"].map(function (k) {
    return db(false, function (s) { return s.get(k); }).then(function (rec) { if (rec && (rec.buf || k === "basic" && rec.same) && !(k === "basic" ? low || same : pick)) usePick(rec, k); }).catch(function () {});
  })) : null;

  /* ───── 겨울 곡 (합성) ───── */
  var wc = null, wb = null, wBar = 0, wNext = 0, wT = null;
  /* v70: 소리 장치(AudioContext)가 정말 돌고 있는지. 코드로 누른 클릭·Esc 처럼 브라우저가 '사용자 동작'으로 안 치는 입력이면
     gate 는 열려도 장치는 suspended 로 남아 조용함 → 돌기 시작할 때까지 다음 입력을 계속 기다렸다가 다시 깨움 */
  function running() { return !!wc && wc.state === "running"; }
  function wctx() {
    try {
      if (!wc) { var C = G.AudioContext || G.webkitAudioContext; if (!C || !(G.Winter || G.Battle || G.HardSong)) return null; wc = new C(); wc.onstatechange = function () { if (!running() && !hidden()) listen(); }; }
      if (wc.state === "suspended" && wc.resume && !hidden()) wc.resume().catch(function () {});
      return wc;
    } catch (e) { return null; }
  }
  function wTick() {
    if (!wc || !wb) return;
    if (wNext < wc.currentTime) wNext = wc.currentTime + 0.1;
    var sg = wb.song;
    while (wNext < wc.currentTime + 1.5) { sg.schedBar(wc, wb.input, sg._bar || 0, wNext); wNext += sg.BAR; sg._bar = ((sg._bar || 0) + 1) % sg.BARS; }
  }
  function wGain(v, sec) {
    if (!wb) return;
    try { var g = wb.master.gain, n = wc.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(v, n + (sec == null ? xf : sec)); } catch (e) {}
  }
  function wVol() { return target() * (wb && wb.song && wb.song.VOL || Bgm.WVOL) * (mood ? 0.5 : 1); }   /* 이야기 동안은 목소리가 잘 들리게 반으로 */
  function wStart() {
    var c = wctx(); if (!c) return;
    var sg = song();
    if (wb && wb.song !== sg) wStop();   /* 곡이 바뀜: 앞 곡은 줄이며 끄고 새 곡을 첫 마디부터 */
    if (!wb) { wb = sg.bus(c); wb.song = sg; if (sg !== G.Winter) sg._bar = 0; wNext = c.currentTime + 0.05; }
    if (!wT) { wTick(); wT = setInterval(wTick, 250); }
    wGain(wVol());
  }
  function wStop() {
    if (!wb) return;
    var old = wb; wb = null; clearInterval(wT); wT = null;
    try { var g = old.master.gain, n = wc.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(0, n + xf); } catch (e) {}
    setTimeout(function () { try { old.master.disconnect(); } catch (e) {} }, xf * 1000 + 100);   /* 이미 예약한 음은 소리 없이 끝남. 다음엔 이어지는 마디부터 */
  }

  function sync() {
    if (wShould()) wStart(); else wStop();
    if (!should()) { if (au && !au.paused) stop(false); return; }
    if (!make() || none()) return;
    try {
      if (cur !== file()) {   /* 모드가 바뀌어 다른 파일: 앞 곡을 줄여 멈춘 다음 새 곡 (v77) */
        if (!au.paused) { fadeTo(0, function () { try { au.pause(); } catch (e) {} sync(); }, Math.min(xf, 0.3)); return; }
        load(); if (!au) return;
      }
      if (au.paused) { au.volume = 0; var p = au.play(); if (p && p.catch) p.catch(function (e) { if (e && e.name === "NotAllowedError") listen(); }); }   /* 브라우저가 막음: 다음 탭에서 다시 */
      fadeTo(aVol(), null, xf);
    } catch (e) {}
  }
  Bgm.want = function (on) { on = !!on; if (on === want) return; want = on; sync(); };   /* true = 하드 곡, false = 겨울 곡 */
  Bgm.retry = function () { if (missing && SRC) { missing = false; setNone(false); } sync(); };   /* 슬라이더를 움직이면 다시 확인 */
  Bgm.setVol = function (v) {
    vol = v;
    if (hardOn()) { clearInterval(fadeT); try { au.volume = aVol(); } catch (e) {} }
    if (wb) wGain(wVol(), 0.05);
    sync();
  };
  Bgm.setOwn = function (on) { own = !!on; };   /* true = 보스전에서도 하드 곡 파일 (sync 는 부르는 쪽에서) */
  Bgm.vol = level;
  /* 하드 이야기 분위기 음악: "dark" | "calm" | null */
  Bgm.scene = function (k) { k = k === "dark" || k === "calm" ? k : null; if (k === mood) return; mood = k; sync(); };
  /* 보스전 들어가고 나갈 때: 0.3초 만에 바꿈 */
  Bgm.battle = function (k) { k = k >= 1 && k <= 8 ? Math.round(k) : null; if (k === mode) return; mode = k; xf = 0.3; sync(); xf = XF; };
  /* 승리 팡파르·패배 하강음. 울렸으면 true (소리 꺼짐·크기 0·숨김이면 false: 그땐 앱이 효과음으로) */
  Bgm.jingle = function (k) {
    var c = gate && level() > 0 && Bgm.sound() && !hidden() && G.Battle && wctx();
    if (!c) return false;
    holds.jingle = true; mode = null; xf = 0.25; sync(); xf = XF;
    try {
      var g = c.createGain(); g.gain.value = target() * (G.Battle.JVOL || 2); g.connect(c.destination);
      var len = G.Battle[k === "win" ? "fanfare" : "fall"](c, g, c.currentTime + 0.2);
      clearTimeout(jT);
      jT = setTimeout(function () { holds.jingle = false; sync(); setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 300); }, (len + 0.5) * 1000);
    } catch (e) { holds.jingle = false; sync(); return false; }
    return true;
  };
  Bgm.hold = function (k, on) { holds[k] = !!on; sync(); };   /* 스토리 동안 쉼 */
  Bgm.duck = function (ms) {   /* 효과음 동안 잠깐 작게 */
    duck = 0.35; clearTimeout(duckT);
    if (hardOn()) fadeTo(aVol(), null, 0.12);
    if (wb) wGain(wVol(), 0.12);
    duckT = setTimeout(function () { duck = 1; if (hardOn()) fadeTo(aVol(), null, 0.4); if (wb) wGain(wVol(), 0.4); }, ms || 400);
  };
  /* 하드 곡이 나고 있고 계속 나야 할 때만 크기를 만짐 (멈추는 중인 곡을 효과음이 되살리지 않게) */
  function hardOn() { return !!(au && !au.paused && cur === file() && should()); }
  function track() { return should() && au && !au.paused ? want ? "hard" : "basic" : wb ? (wb.song === G.Winter ? "winter" : wb.song.name) : null; }
  /* 상태 보기 (검사·점검용). playing = 지금 정말 소리가 나는지:
       파일 곡이면 <audio> 가 재생 중, 합성 곡이면 곡이 예약돼 있고(wb) 소리 장치가 돌고(running) 크기가 0 보다 큼.
     file = 파일 곡이 재생 중, ctx = 소리 장치 상태("running"|"suspended"|null). want = 하드 곡을 원하는지(기본 모드면 false 가 정상),
     missing = 하드 곡 '파일'이 없음(합성 곡은 파일·네트워크를 쓰지 않으니 소리와 상관없음) */
  function fileOn() { return !!(au && !au.paused); }
  function playing() { return fileOn() ? au.volume > 0 : !!wb && running() && level() > 0; }
  Bgm.state = function () { return { battle: mode, want: want, gate: gate, missing: hardNone(), picked: !!pick, vol: level(), playing: playing(), file: fileOn(), ctx: wc ? wc.state : null, winter: !!(wb && wb.song === G.Winter), track: track(), wish: should() ? want ? "hard" : "basic" : wShould() ? (song() === G.Winter ? "winter" : song().name) : null, mood: mood, held: held() }; };
  Bgm.missing = hardNone;
  Bgm.sync = sync;

  /* 효과음이 나면 잠깐 작게: 긴 소리(캐럴·아리랑·힘 모으기·전설)는 더 오래 */
  var LONG = { carol: 3600, arirang: 3600, charge: 2400, legendhit: 1900, sea: 3000, wind: 1800, roar: 1200, cannon: 900, thunder: 1600 };
  function hookSfx() {
    var S = root.Sfx;
    if (!S || !S.play || S.play.bgm) return;
    var orig = S.play;
    S.play = function (name, delay, arg) {
      try { if ((au && !au.paused) || wb) Bgm.duck((LONG[name] || 450) + (delay || 0) * 1000 + (name === "carol" || name === "arirang" ? (arg || 0) * 1000 : 0)); } catch (e) {}
      return orig.apply(this, arguments);
    };
    S.play.bgm = true;
  }
  /* 첫 사용자 탭·키에서 재생 허락 */
  var OPEN = ["pointerdown", "pointerup", "click", "keydown"];
  /* 손가락은 누를 때가 아니라 뗄 때 재생이 허락됨: 누를 때만 듣고 끝내면 휴대폰에서 첫 재생이 막힘. click·키까지 온 뒤에 그만 들음 */
  function open(e) {
    var k = e && e.type;
    if (k === "pointerdown" && e.pointerType && e.pointerType !== "mouse") return;
    gate = true; sync();
    if (k === "pointerdown" || k === "pointerup") return;
    if (wc && !running()) { setTimeout(function () { if (running()) unlisten(); }, 400); return; }   /* 아직 안 깨어남: 다음 입력에서 다시 */
    unlisten();
  }
  function unlisten() {
    try { OPEN.forEach(function (n) { root.removeEventListener(n, open, true); }); } catch (x) {}
  }
  function listen() { OPEN.forEach(function (n) { root.addEventListener(n, open, true); }); }
  try {
    listen();
    root.document.addEventListener("visibilitychange", function () {
      if (hidden()) { stop(true); try { if (wc && wc.suspend) wc.suspend(); } catch (e) {} }   /* 겨울 곡은 그 자리에서 멈춤 */
      else { try { if (wc && wc.resume) wc.resume().catch(function () {}); } catch (e) {} sync(); setTimeout(function () { if (wc && !running() && !hidden()) listen(); }, 600); }
    });
  } catch (e) {}
  hookSfx();
  Bgm._t = { should: should, wShould: wShould, target: target, open: open, hookSfx: hookSfx, setGate: function (g) { gate = g; }, usePick: usePick, setMissing: function (m) { missing = m; }, au: function () { return au; }, wc: function () { return wc; }, wb: function () { return wb; } };
  if (typeof module !== "undefined" && module.exports) module.exports = Bgm;
  root.Bgm = Bgm;
})(this);
