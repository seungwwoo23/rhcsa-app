/* 팽수링고 — 화면과 진행 로직 */
(function () {
  "use strict";
  var KEY = "rhcsa-full-v1", MAXH = 5, REGEN = 10 * 60 * 1000, GOAL = 30;

  var LBY = {}, ORDER = [];
  LESSONS.forEach(function (l) { LBY[l.n] = l; });
  UNITS.forEach(function (u, ui) { u.ls.forEach(function (n) { ORDER.push(n); LBY[n].unit = ui; }); });

  /* ───── 저장 ───── */
  function fresh() {
    return { v: 1, xp: 0, hearts: MAXH, heartAt: Date.now(), streak: 0, lastDay: "", today: "", todayXp: 0,
      done: {}, unitDone: {}, miss: {}, equip: [], seenOpen: false, nickAsked: false,
      bestStreak: 0, freezes: 0, freezeNote: 0, chestDay: "", badges: {}, hardXp: 0, hardDone: {}, hardNote: {}, boss: {}, bossQ: {}, seenHard: false, seenEnd: false, stage: null, av: AV.fresh(), set: { theme: "light", th1: 1, typing: false, unlockAll: false, sound: true, hardMap: false, hardTried: false, bgmVol: 25 } };
  }
  var S = fresh();
  /* 효과음: 설정에서 끌 수 있음. 조각·선택지·짝 버튼을 누르면 짧은 탭 소리 */
  Sfx.enabled = function () { return S.set.sound !== false; };
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".tile, .choice, .mt");
    if (b && !b.disabled) Sfx.play("tap");
  }, true);
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.v === 1) { if (d.set && !d.set.th1 && d.set.theme === "system") d.set.theme = "light";   /* 옛 버전의 기본값(기기 설정)은 한 번만 라이트로 */ var f = fresh(); for (var k in f) if (d[k] == null) d[k] = f[k]; for (var s in f.set) if (d.set[s] == null) d.set[s] = f.set[s]; S = d; }
    } catch (e) { S = fresh(); }
    migrateGear();
    S.av = AV.norm(S.av);
    regen();
    /* 빠진 날은 연속 보호권으로 메우고, 모자라면 연속이 끊김 */
    var ro = Bonus.rollover(S, day(0));
    S.streak = ro.streak; S.lastDay = ro.lastDay; S.freezes = ro.freezes; if (ro.used) S.freezeNote = ro.used;
    S.bestStreak = Math.max(S.bestStreak || 0, S.streak);
    if (S.today !== day(0)) { S.today = day(0); S.todayXp = 0; }
  }
  /* v18 장비 교체: 예전 장비 id 를 같은 자리(유닛 순서)의 새 장비로. 보유 여부는 unitDone 으로 정해져서 진행은 그대로 */
  function migrateGear() {
    if (S.gearV === 18) return;
    var OLD = Assets.OLD_ITEMS, NEW = Assets.ITEMS;
    S.equip = (Array.isArray(S.equip) ? S.equip : []).map(function (id) { var i = OLD.indexOf(id); return i >= 0 && NEW[i] ? NEW[i].id : id; })
      .filter(function (id, k, a) { return a.indexOf(id) === k && NEW.some(function (it) { return it.id === id; }); });
    S.gearV = 18;
  }
  function save() { if (peekSnap) return; bgmSync(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  /* 배경음 (v52): 기본 모드 = 겨울 곡, 하드 모드 = 하드 곡. 크기는 S.set.bgmVol (0~100, 기본 25) 하나로 */
  function bgmSync() { try { if (!window.Bgm) return; Bgm.sound = function () { return S.set.sound !== false; }; Bgm.setVol(S.set.bgmVol); Bgm.setOwn(S.set.bossMine !== false); Bgm.want(hardMode()); if (Bgm.battle) Bgm.battle(HS && HS.boss != null && !HS.jingle ? HS.boss + 1 : null); Bgm.sync(); } catch (e) {} }
  function bgmSlider(cls) {
    var out = h("span", { class: "bv", "aria-hidden": "true", text: String(S.set.bgmVol) });
    var r = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(S.set.bgmVol), "aria-label": "배경음 크기", "aria-valuetext": S.set.bgmVol + "",
      oninput: function () { S.set.bgmVol = +r.value; out.textContent = r.value; r.setAttribute("aria-valuetext", r.value); bgmSync(); },
      onchange: function () { save(); try { Bgm.retry(); } catch (e) {} } });
    return h("label", { class: "bgmvol" + (cls ? " " + cls : "") }, [h("span", { class: "bl", text: "🎵 배경음" }), r, out]);
  }
  /* 목소리 (v67): 이야기와 보스 대사. 크기 S.set.voiceVol (기본 100), 켜고 끄기는 이야기 화면 🔊/🔇 와 같은 값 */
  function voiceVol() { return S.set.voiceVol == null ? 100 : S.set.voiceVol; }
  function voiceSync() { if (window.Voice) Voice.vol = voiceVol(); }
  function speak(name, parts) {
    if (!window.Voice) return;
    voiceSync();
    if (!Voice.play(name, parts)) return;
    try { Bgm.duck(900 + parts.reduce(function (a, p) { return a + p[1].length; }, 0) * 190); } catch (e) {}   /* 읽는 동안 음악을 작게 */
  }
  function voiceSlider() {
    var v = Voice.pref() ? voiceVol() : 0, out = h("span", { class: "bv", "aria-hidden": "true", text: String(v) });
    var r = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(v), "aria-label": "목소리 크기", "aria-valuetext": v + "",
      oninput: function () { out.textContent = r.value; r.setAttribute("aria-valuetext", r.value); },
      onchange: function () { S.set.voiceVol = +r.value; save(); Voice.setPref(+r.value > 0); speak("b1-go-hero", Boss.voices()["b1-go-hero"]); } });
    return h("label", { class: "bgmvol" }, [h("span", { class: "bl", text: "💬 목소리" }), r, out]);
  }
  /* 하드 모드에 처음 왔는데 곡 파일이 없으면 한 번 안내 → 설정의 고르기 버튼으로 (v67) */
  function bgmAsk() {
    if (S.bgmAsk || !hardMode() || !window.Bgm || !window.indexedDB) return;
    Promise.resolve(Bgm.ready).then(function () { setTimeout(function () {
      if (S.bgmAsk || !hardMode() || peekSnap || !document.querySelector(".screen.tabbed .hardpath")) return;
      if (getBusy()) return void setTimeout(bgmAsk, 1500);
      if (!Bgm.missing()) return;
      S.bgmAsk = true; save();
      modal("🎵 하드 모드 곡을 골라 주세요", [h("p", { text: "가지고 있는 음악 파일을 하드 모드 배경음으로 쓸 수 있어요. 보스전에서도 그 곡이 나와요." }), h("p", { class: "sub", text: "지금은 곡 파일이 없어서 앱에 든 곡이 나와요. 고른 파일은 이 기기에만 저장돼요." })],
        [{ text: "나중에", cls: "ghost" }, { text: "배경음 파일 고르기", cls: "primary", fn: toBgmFile }]);
    }, 1300); });
  }
  function toBgmFile() {
    settings();
    var c = document.querySelector(".bgmfile.hard"); if (!c) return;
    c.classList.add("spot"); c.scrollIntoView({ block: "center" });
    var b = c.querySelector(".btn"); if (b) b.focus({ preventScroll: true });
  }
  /* 기본 모드 곡 고르기 (v77): 내 파일 / 하드와 같은 곡 / 기본곡 "눈 오는 밤" */
  function bgmBasic() {
    var box = h("div", { class: "bgmfile basic" });
    function draw() {
      var p = Bgm.picked("basic"), hp = Bgm.picked(), same = Bgm.same(), noHard = Bgm.missing();
      function after(pr, msg, no) { btn.disabled = true; pr.then(function () { toast(msg); }, function () { toast(no); }).then(redraw); }
      var inp = h("input", { type: "file", accept: "audio/*", hidden: true, "aria-label": "기본 모드 배경음 파일", onchange: function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        btn.disabled = true; btn.textContent = "넣는 중…";
        Bgm.pick(f, "basic").then(function () { toast(hardMode() ? "기본 모드에서 이 곡이 나와요" : "이 곡으로 바꿨어요"); }, function (e) { toast(pickErr(e)); }).then(redraw);
      } });
      var btn = h("button", { class: "btn ghost", text: p ? "다시 고르기" : "🎵 배경음 파일 고르기", onclick: function () { inp.click(); } });
      var now = p ? songName(p) : !same ? "지금은 기본곡 '눈 오는 밤'이 나와요" : noHard ? "하드 모드에 고른 곡이 없어서 '눈 오는 밤'이 나와요" : "하드 모드와 같은 곡" + (hp ? ": " + songName(hp) : "");
      box.replaceChildren(h("span", { class: "t" }, ["기본 모드 곡", h("small", { class: "fname", text: now })]),
        h("div", { class: "row" }, [btn,
          !same && !noHard ? h("button", { class: "btn ghost", text: "하드와 같은 곡 쓰기", onclick: function () { after(Bgm.useSame(), "이제 두 모드에서 같은 곡이 나와요", "저장하지 못했어요"); } }) : null,
          p || same ? h("button", { class: "btn ghost", text: "기본곡으로 되돌리기", onclick: function () { after(Bgm.unpick("basic"), "'눈 오는 밤'으로 돌아왔어요", "되돌리지 못했어요"); } }) : null].filter(Boolean)), inp);
    }
    box._draw = draw; draw(); if (Bgm.ready) Bgm.ready.then(draw);
    return box;
  }
  function songName(p) { return p.name + " (" + (p.size / 1048576).toFixed(1) + "MB)"; }
  function pickErr(e) { return e === "big" ? "파일이 너무 커요. 60MB 이하만 쓸 수 있어요" : e === "store" ? "저장할 자리가 부족해요" : "틀 수 없는 파일이에요"; }
  /* 한쪽을 바꾸면 두 칸 모두 다시 그림 ('하드와 같은 곡' 글과 단추가 하드 곡에 달려 있음) */
  function redraw() { [].forEach.call(document.querySelectorAll(".bgmfile"), function (b) { b._draw(); }); }
  /* 하드 곡 파일 고르기 (v65): 이 기기 안에만 저장 */
  function bgmFile() {
    var box = h("div", { class: "bgmfile hard" });
    function mine() {
      var cb = h("input", { type: "checkbox", id: "opt-bossMine", checked: S.set.bossMine !== false ? true : null, onchange: function () { S.set.bossMine = cb.checked; save(); toast(cb.checked ? "보스전에서도 이 곡이 나와요" : "보스전에서는 전투곡이 나와요"); } });
      return h("label", { class: "opt", for: "opt-bossMine" }, [h("span", { class: "t" }, ["보스전에서도 이 곡 쓰기", h("small", { text: "끄면 보스마다 다른 전투곡이 나와요" })]), cb]);
    }
    function draw() {
      var p = Bgm.picked();
      var inp = h("input", { type: "file", accept: "audio/*", hidden: true, "aria-label": "배경음 파일", onchange: function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        btn.disabled = true; btn.textContent = "넣는 중…";
        Bgm.pick(f).then(function () { toast(hardMode() ? "이 곡으로 바꿨어요" : "하드 모드에서 이 곡이 나와요"); }, function (e) {
          toast(pickErr(e));
        }).then(redraw);
      } });
      var btn = h("button", { class: "btn ghost", text: p ? "다시 고르기" : "🎵 배경음 파일 고르기", onclick: function () { inp.click(); } });
      box.replaceChildren(h("span", { class: "t" }, ["하드 모드 곡", h("small", { class: "fname", text: p ? songName(p) : Bgm.missing() ? "지금은 앱에 든 곡이 나와요" : "지금은 기본 곡이 나와요" })]),
        h("div", { class: "row" }, [btn, p ? h("button", { class: "btn ghost", text: "지우기(기본으로)", onclick: function () { Bgm.unpick().then(function () { toast("기본 곡으로 돌아왔어요"); }, function () { toast("지우지 못했어요"); }).then(redraw); } }) : null].filter(Boolean)), inp,
        h("small", { class: "sub", text: "고른 파일은 이 기기에만 저장돼요. 인터넷으로 보내지 않아요." }), p || !Bgm.missing() ? mine() : "");
    }
    box._draw = draw; draw(); if (Bgm.ready) Bgm.ready.then(draw);
    return box;
  }
  /* 관리자 '연출 다시 보기' (테스트판 전용): 보는 동안은 저장하지 않고, 다음 탭 이동 때 원래 상태로 되돌림 */
  var peekSnap = null;
  function peek(fn) { if (!peekSnap) peekSnap = JSON.stringify(S); fn(); }
  function endPeek() { if (!peekSnap) return; S = JSON.parse(peekSnap); peekSnap = null; attendBox = null; attendDay = ""; }
  /* 하루 경계는 한국 시간 자정 고정 (js/kday.js). 오늘 XP·하루 레슨 3개·복습 XP 상한·하루 상자·출석·이벤트 날짜 모두 이 기준 */
  function day(off) { return KDay.ymd(null, off || 0); }
  function regen() {
    if (S.hearts >= MAXH) { S.hearts = MAXH; return; }
    var n = Math.floor((Date.now() - S.heartAt) / REGEN);
    if (n > 0) { S.hearts = Math.min(MAXH, S.hearts + n); S.heartAt += n * REGEN; }
  }
  function loseHeart() { if (S.hearts >= MAXH) S.heartAt = Date.now(); S.hearts = Math.max(0, S.hearts - 1); save(); }
  function nextHeartMin() { return Math.max(1, Math.ceil((S.heartAt + REGEN - Date.now()) / 60000)); }
  var EXAM_N = 8, REVCAP = 100;
  /* 문제당 기준 XP: 레슨·최종 평가 10, 직접 입력 도전 6, 오답·랜덤 복습 4 */
  function baseXp(c) { return c.mode !== "review" ? 10 : c.kind === "challenge" ? 6 : 4; }
  function addXp(n) { if (S.today !== day(0)) { S.today = day(0); S.todayXp = 0; } S.xp += n; S.todayXp += n; }
  function touchStreak() {
    var r = Bonus.touch(S, day(0));
    if (!r.changed) return false;
    S.streak = r.streak; S.lastDay = r.lastDay;
    S.bestStreak = Math.max(S.bestStreak || 0, S.streak);
    S.freezes = Bonus.earnFreeze(S.streak, S.freezes);
    return true;
  }
  /* 출석 (v19): 그날(서울 기준) 첫 문제를 제출하는 순간. 맞히든 틀리든('모르겠어요' 포함), 끝까지 안 마쳐도.
     레슨·최종 평가·복습·직접 입력 도전(check/giveUp) 과 하드 모드(명령 입력·:wq) 에서 부름.
     7일째 황금 상자는 이 순간 받아 두고(저장), 획득 연출은 세션이 끝난 뒤(또는 그만두고 홈으로 갔을 때) 보여 줌 */
  var attendDay = "", attendBox = null, attendMsg = null;
  function attend() {
    if (!touchStreak()) return false;
    attendDay = day(0);
    if (S.streak % 7 === 0) attendBox = { b: AV.give(S.av, "gold", KDay.wall()), why: S.streak + "일 연속 출석" };
    save();
    attendMsg = "🔥 " + S.streak + "일 연속 출석!";   /* 해설을 가리지 않게 문제를 다 풀고 나서 알림 (v70, screen()) */
    return true;
  }
  /* 끝 화면에서: 오늘 처음 출석한 세션이었나 (첫 문제에서 이미 올렸으면 그 기록으로) */
  function newDayNow() { var t = touchStreak(); if (attendDay === day(0)) { attendDay = ""; return true; } return t; }
  /* ───── 특별 아바타 상자 ───── */
  /* 상자를 얻는 순간 (v19): 화면 가운데에 상자가 툭 떨어지며 "팽수는 💛 황금 상자를 손에 넣었다!".
     한 번에 여러 개면 창 하나에 모아서 (v34). [지금 열기] → 상자가 하나씩 나와서 기다림, [나중에] → 상자 칸에 그대로 */
  function josa(w, a, b) { w = String(w).replace(/\)$/, ""); var c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 ? ((c - 0xAC00) % 28 ? a : b) : a + "(" + b + ")"; }
  function giveBox(kind, why) {
    var b = AV.give(S.av, kind, KDay.wall()); save();
    boxGet(b, why);
  }
  var LESSONBOX = "레슨에서 1개 이하로 틀리기";   /* 받는 법과 획득 창이 같은 말을 씀 (v73) */
  var GQ = [], afterBoxOv = null, popped = false, getT = 0;
  function boxGet(b, why) { GQ.push({ b: b, why: why }); clearTimeout(getT); getT = setTimeout(nextGet, 30); }   /* 같은 때 받은 것이 다 모이게 조금 뒤에 */
  /* 문제를 푸는 중이거나 다른 창(오프닝·이름 정하기·장비 획득·알림)이 떠 있으면 끝날 때까지 기다림 */
  function getBusy() { return !S.seenOpen || !!sess || !!HS || !!document.querySelector(".boxov, .modal-bg, .gearget, .story, .screen.nick, .screen.bossscr"); }   /* 보스 소개·대결·결과(.bossscr) 동안도 미룸: 지도로 돌아온 뒤에 */
  function nextGet() {
    clearTimeout(getT);
    if (GQ.length && getBusy()) { getT = setTimeout(nextGet, 400); return; }
    var all = GQ.splice(0), many = all.length > 1, g = all[0];
    if (!g) return;
    popped = true;
    ["gold", "hidden"].forEach(function (q) { all.forEach(function (x) { if (x.b.k === q) g = x; }); });   /* 빛과 소리는 가장 좋은 상자로 */
    var bx = AV.BOXES[g.b.k], k = g.b.k === "gift" ? "normal" : g.b.k, reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var ov = h("div", { class: "boxov boxget k-" + k + (reduce ? "" : " anim"), role: "dialog", "aria-modal": "true", "aria-label": many ? "상자 " + all.length + "개 획득" : bx.name + " 획득" });
    function close() { ov.remove(); setTimeout(nextGet, 150); }
    ov._drop = function () { ov.remove(); GQ = all.concat(GQ); clearTimeout(getT); getT = setTimeout(nextGet, 400); };   /* 보스전에 들어가면 접어 두었다가 지도로 돌아온 뒤 다시 */
    var fx = h("div", { class: "beam", "aria-hidden": "true" });
    if (k === "hidden") for (var q = 0; q < 10; q++) fx.append(h("i", { class: "spark", style: "--x:" + (8 + (q * 37) % 84) + "%;--y:" + (12 + (q * 53) % 60) + "%;--d:" + (q % 5) * 140 + "ms" }));
    var title = h("h2", { tabindex: "-1" }, many ? ["상자 " + all.length + "개를 받았어요!"] : [chName(chNow()) + josa(chName(chNow()), "은", "는") + " ", h("b", { class: "gname", text: (boxPic(g.b.k) ? "" : bx.emoji + " ") + bx.name }), josa(bx.name, "을", "를") + " 손에 넣었다!"]);
    ov.append.apply(ov, [fx].concat(many
      ? [title, h("ul", { class: "gotmany" }, all.map(function (x) { return h("li", null, [boxIcon(x.b.k, 80, true), h("b", { text: AV.BOXES[x.b.k].name }), h("small", { text: x.why || "" })]); }))]
      : [h("div", { class: "gotbox", "aria-hidden": "true" }, [boxIcon(g.b.k, 190, true)]), title, h("p", { class: "sub gwhy", text: g.why || "" })], [

      h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "나중에", onclick: function () { close(); } }),
        h("button", { class: "btn primary", "data-primary": "1", text: many ? "전부 열기" : "지금 열기", onclick: function () { ov.remove(); var bs = all.map(function (x) { return x.b; }); if (many) openAll(bs, nextGet); else openRun(bs); } })])]));
    document.body.append(ov);
    Sfx.play(k === "normal" ? "ok" : "fanfare");
    boxChip(); title.focus(); setTimeout(BoxFx.warm, 500);   /* 열기 전에 큰 빛 그림을 미리 */
  }
  /* 받은 상자를 하나씩 이어서 열기. 열지 않고 [나중에]를 누르면 거기서 멈춤 */
  var boxRun = null;   /* 이어서 여는 중: { i: 몇 번째, n: 모두 몇 개 } (v71) */
  /* 상자 창이 열린 채 보스전에 들어가면 대사가 멈추지 않게 창을 접음 (v73). 안 연 상자는 장비 탭에 그대로 */
  function dropBoxes() { [].forEach.call(document.querySelectorAll(".boxov"), function (o) { if (o._drop) o._drop(); else o.remove(); }); }
  function openRun(list, n) {
    if (HS || document.querySelector(".screen.bossscr")) { boxRun = null; return nextGet(); }
    n = n || list.length;
    var b = list.shift(); boxRun = b ? { i: n - list.length, n: n } : null; if (!b) return nextGet();
    var i = S.av.boxes.indexOf(b); if (i < 0) return openRun(list, n);
    afterBoxOv = function () { if (S.av.boxes.indexOf(b) >= 0) { boxRun = null; nextGet(); } else openRun(list, n); };
    openBox(i);
  }
  /* 상자 여러 개를 한 번에 (v76): 모두 열어 저장하고, 나온 옷을 한 화면에. 가장 좋은 등급의 소리만 */
  function openAll(list, then) {
    var got = list.map(function (b) { var i = S.av.boxes.indexOf(b), r = i < 0 ? null : AV.open(S.av, i); if (r && r.dup) S.hardXp = (S.hardXp || 0) + r.xp; return r; }).filter(Boolean);
    save(); boxChip(); if (!got.length) { if (then) then(); return; }
    var top = Math.max.apply(null, got.map(function (r) { return AV.TI[r.tier.id]; }));
    var ov = h("div", { class: "boxov boxget allget" + (calm() ? "" : " anim"), role: "dialog", "aria-modal": "true", "aria-label": "상자 " + got.length + "개를 열었어요" });
    function close() { ov.remove(); if (then) then(); }
    ov._drop = function () { ov.remove(); };
    ov.append(h("div", { class: "beam", "aria-hidden": "true" }), h("h2", { text: "상자 " + got.length + "개를 열었어요!" }),
      h("ul", { class: "gotmany" }, got.map(function (r) { return h("li", { style: "--tc:" + r.tier.color }, [h("span", { class: "gotpic" }, [cosIcon(r.item, 88)]), h("small", { class: "gott", text: r.tier.name }), h("b", { text: r.item.name }), h("small", { text: !r.dup ? "새 옷!" : r.allDone ? "하드 +" + r.xp + " XP" : "이미 있어요 · 조각 +1" })]); })),
      h("p", { class: "sub", text: "장비 탭에서 입어 볼 수 있어요." }),
      h("div", { class: "row" }, [h("button", { class: "btn primary", "data-primary": "1", text: "좋아!", onclick: close })]));
    document.body.append(ov); Sfx.play(top >= 2 ? "fanfare" : "ok"); ov.querySelector(".btn").focus();
  }
  /* 입학 선물 (v34): 닉네임을 등록한 계정마다 상자 1번 (평소 일반, 이벤트 기간에는 AV.EVENTS 의 join 상자). 받은 표시는 계정 기록(Net)에 남겨서 진행을 초기화해도 다시 안 줌 */
  function joinGift() {
    var a = Net.acct(); if (!a || a.gift) return;
    a.gift = 1; Net.setAcct(a);
    var b = AV.joinGive(S.av, KDay.wall()); save();
    setTimeout(function () { boxGet(b, JOIN_MSG); }, 600);
  }
  var JOIN_MSG = "입학 선물이 도착했어요!\n무엇이 들어 있을까요?";
  /* 등록을 권하는 한 줄 (닉네임 창·랭킹·설정·받는 법). 받은 계정에는 안 보임 */
  function joinWait() { var a = Net.acct(); return !(a && a.gift); }
  function joinHint(cls) { return joinWait() ? h("p", { class: cls || "joinhint", text: "🎁 닉네임을 등록하면 입학 선물을 드려요!" }) : null; }
  /* 이벤트 날 선물 (12/25). 켤 때, 또는 켜 둔 채 날이 바뀌었으면 홈 띠를 눌렀을 때. 그 날 안 들어오면 나중에 주지 않음 */
  function dayGift(wait) {
    var k = AV.giftCheck(S.av, KDay.wall()); if (!k) return false;
    var b = AV.give(S.av, k, KDay.wall()), e = AV.eventOn(KDay.wall()), g = e && e.gift;
    if (g && g.items) b.set = g.items.slice();   /* 새해 복주머니: 이 옷들 중 없는 것 */
    save();
    /* 공지("오면 드려요")와 겹치지 않게 받은 날엔 이 창 하나로 (v70) */
    if (e && e.news) markNews(e);
    setTimeout(function () { boxGet(b, (g && g.msg || GIFT_MSG) + (e && e.news && e.news.joinLine && joinWait() ? "\n" + e.news.joinLine : "")); }, wait); return true;
  }
  var GIFT_MSG = "메리 크리스마스! 오늘 들어온 선물이에요";
  /* ───── 공지 (v34): 내용은 AV.EVENTS 의 news. 본 기록은 기기에 따로 저장해서 진행을 초기화해도 다시 안 뜸 ───── */
  var NEWSKEY = "rhcsa-news-v1";
  function newsNow() { var e = AV.eventOn(KDay.wall()); return e && e.news ? e : null; }
  function newsId(e) { return e.id + "-" + KDay.wall().getFullYear(); }
  function newsSeen() { try { var a = JSON.parse(localStorage.getItem(NEWSKEY)); return Array.isArray(a) ? a : []; } catch (x) { return []; } }
  function markNews(e) { if (newsSeen().indexOf(newsId(e)) < 0) try { localStorage.setItem(NEWSKEY, JSON.stringify(newsSeen().concat(newsId(e)))); } catch (x) {} }
  function showNews(e, noJoin) {
    var n = e.news;
    modal(n.title, [h("div", { class: "newspic", "aria-hidden": "true" }, [boxIcon(n.pic, 150, true)]), h("p", { class: "newstext", text: n.text }),
      n.joinLine && !noJoin && joinWait() ? h("p", { class: "newstext", text: n.joinLine }) : null].filter(Boolean), [{ text: "좋아요", cls: "primary" }]);
  }
  /* 홈이 조용할 때(오프닝·등록·입학 선물·상자 창이 모두 끝나고 두 번 이어서) 한 번 보여 줌 */
  var newsCalm = 0;
  function newsTick() {
    var e = newsNow(); if (!e || newsSeen().indexOf(newsId(e)) >= 0) return;
    newsCalm = getBusy() || GQ.length || afterBoxOv || popped || attendBox || !document.querySelector(".greet") ? 0 : newsCalm + 1;
    if (newsCalm < 2) { setTimeout(newsTick, 500); return; }
    markNews(e);
    showNews(e);
  }
  function streakBox() { var a = attendBox; if (!a) return false; attendBox = null; boxGet(a.b, a.why); return true; }
  function applyTheme() {
    var r = document.documentElement;
    if (S.set.theme === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", S.set.theme);
  }

  /* ───── 도우미 ───── */
  var app = document.getElementById("app");
  function h(tag, p, kids) {
    var e = document.createElement(tag);
    if (p) for (var k in p) {
      var v = p[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    (kids || []).forEach(function (c) { if (c == null || c === false) return; e.append(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  /* 명령을 낱말마다 묶어서 줄바꿈: "set-hostname" 이 하이픈에서 끊기지 않게 (v70). 한 줄보다 긴 낱말만 안에서 끊김 */
  function words(t) { return String(t).split(/( +)/).map(function (w) { return /\S/.test(w) ? h("span", { class: "tk", text: w }) : w; }); }
  function code(t) { return h("code", null, words(t)); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* 시험 문제 캡처 (assets/problems). 캡처가 없으면 cond 글로 대신 */
  function probPics(n) { return (typeof Assets !== "undefined" && Assets.problem) ? Assets.problem(n) : []; }
  /* 로컬 캡처 → 없으면(onerror) 초대된 사용자는 서버에서 받아 보여 주고, 아니면 안내 */
  /* 캡처 파일은 개발 PC 에만 있음: 그 밖에서는 찾지 않음 (404 기록이 안 남게, v70) */
  function probLocal() { return !window.ADMIN && /^(localhost|127\.0\.0\.1|)$/.test(location.hostname); }
  function probImg(p, n, i, cls) {
    var tried = false, loc = probLocal();
    var img = h("img", { class: cls, src: loc ? p.src : "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", alt: "시험 문제 " + n + (i ? " (" + (i + 1) + ")" : "") + " 캡처", loading: "lazy", hidden: loc ? null : true, onerror: function () { miss(this); } });
    function miss(im) {
      if (tried) return; tried = true;
      var a = Net.acct(), pn = p.id.replace("problem.", "");
      function note(t) {
        var pv = im.closest(".pv"), z = pv && pv.nextElementSibling, pc = im.closest(".probcard");
        if (im.parentNode) im.replaceWith(h("p", { class: "sub probnote", text: t }));
        if (z && z.classList.contains("btn") && pv && !pv.querySelector("img")) z.remove();
        if (pc && !pc.querySelector("img")) { var pb = pc.querySelector(".btn"); if (pb) pb.remove(); }
      }
      if (!a || !a.invited) return note("🔒 문제 캡처는 초대 링크로 들어온 사람만 볼 수 있어요. 아래 요약 글로 풀어 보세요.");
      Net.problem(pn).then(function (u) { im.src = u; im.hidden = false; }, function (e) { note(/NOT_INVITED/.test(e.message) ? "🔒 문제 캡처는 초대 링크로 들어온 사람만 볼 수 있어요." : "그림을 불러오지 못했어요. 인터넷 연결을 확인해 주세요."); });
    }
    if (!loc) setTimeout(function () { miss(img); }, 0);   /* 화면에 붙은 뒤 바로 서버(초대된 사람)나 안내로 */
    return img;
  }
  function showProblem(n) {
    var l = LBY[n], pics = probPics(n), wrap = h("div", { class: "pv" });
    if (pics.length) pics.forEach(function (p, i) { wrap.append(probImg(p, n, i, "pv-img")); });
    else wrap.append(h("p", { text: l.cond }));
    var zb = h("button", { class: "btn ghost", text: "🔍 크게 보기", "aria-pressed": "false" });
    function zoom() { var on = wrap.classList.toggle("zoom"); zb.textContent = on ? "🔙 화면에 맞추기" : "🔍 크게 보기"; zb.setAttribute("aria-pressed", on ? "true" : "false"); }
    zb.onclick = zoom;
    wrap.onclick = function (e) { if (e.target.tagName === "IMG") zoom(); };
    var body = [h("p", { class: "sub", text: "시험 문제 원문이에요. 그림을 누르면 커지고, 옆으로 밀어 볼 수 있어요." }), wrap];
    if (pics.length) body.push(zb);
    if (l.typo) body.push(h("p", { class: "typo", text: "✏️ " + l.typo }));
    body.push(h("p", { class: "sub", style: "margin-top:10px", text: "요약: " + l.cond }));
    modal("문제 " + n + ". " + l.t, body, [{ text: "닫기", cls: "primary" }]);
  }
  function problemCard(n) {
    var l = LBY[n], pics = probPics(n);
    var c = h("div", { class: "card probcard" }, [h("h3", { text: "📝 시험 문제" })]);
    if (pics.length) pics.forEach(function (p, i) { var im = probImg(p, n, i, "prob-img"); im.onclick = function () { showProblem(n); }; c.append(im); });
    else c.append(h("p", { text: l.cond }));
    if (pics.length) c.append(h("p", { class: "sub", text: "요약: " + l.cond }), h("button", { class: "btn ghost", style: "margin-top:8px", text: "🔍 문제 크게 보기", onclick: function () { showProblem(n); } }));
    else c.append(h("p", { class: "sub", text: "캡처가 없어 요약 글로 보여 줘요" }));
    return c;
  }
  var toastT;
  var toastNow = false;
  function toastOld() { if (toastNow) return; clearTimeout(toastT); var t = document.getElementById("toast"); if (t) t.classList.remove("show"); }   /* 화면이 바뀌면 앞 화면의 알림은 바로 치움. 같은 동작에서 띄우고 옮긴 것(알림 → 새 화면)만 둠 (v71: 시간으로 봐주던 것을 없앰) */
  function toast(msg) { toastNow = true; setTimeout(function () { toastNow = false; }, 0); var t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  function screen(cls) { stopWear(); toastOld(); if (attendMsg) setTimeout(function () { if (!attendMsg || sess || HS) return; var m = attendMsg; attendMsg = null; toast(m); }, 700); if (window.Voice) { Voice.stop(); voiceSync(); } closeModal(); document.documentElement.removeAttribute("data-hard"); if (nodeIO) { nodeIO.disconnect(); nodeIO = null; } app.textContent = ""; window.scrollTo(0, 0); var s = h("main", { class: "screen " + (cls || "") }); app.append(s); return s; }

  var modalEl = null, modalBack = null;
  function modal(title, body, actions) {
    closeModal();
    modalBack = document.activeElement;
    var label = typeof title === "string" ? title : title.filter(function (x) { return typeof x === "string"; }).join("").trim();   /* 제목에 그림을 넣을 수 있음 */
    var head = h("div", { class: "row", style: "margin:0 0 6px" }, [h("h2", { class: "boxname", style: "flex:1;margin:0" }, [].concat(title)), h("button", { class: "iconbtn", "aria-label": "닫기", text: "✕", onclick: closeModal })]);
    var box = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": label }, [head].concat(body));
    var row = h("div", { class: "row" });
    actions.forEach(function (a) { row.append(h("button", { class: "btn " + (a.cls || "ghost"), text: a.text, onclick: function () { if (a.stay && a.stay()) return; closeModal(); if (a.fn) a.fn(); } })); });
    box.append(row);
    modalEl = h("div", { class: "modal-bg", onclick: function (e) { if (e.target === modalEl) closeModal(); } }, [box]);
    document.body.append(modalEl);
    var f = row.querySelector("button"); if (f) f.focus();
  }
  function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; if (modalBack && document.contains(modalBack)) modalBack.focus(); } }

  function lessonGate(n) { return QZ.lessonGate(n, ORDER, UNITS, S.done, S.unitDone, S.set.unlockAll); }
  function isUnlocked(n) { return lessonGate(n).open; }
  function lockMsg(n) { var g = lessonGate(n).gate; return g >= 0 ? "유닛 " + (g + 1) + " 최종 평가를 먼저 통과하세요" : "앞 레슨을 끝내면 열려요"; }
  function unitComplete(ui) { return UNITS[ui].ls.every(function (n) { return S.done[n]; }); }
  function currentLesson() { for (var i = 0; i < ORDER.length; i++) if (!S.done[ORDER[i]]) return ORDER[i]; return null; }

  /* ───── 상단 상태 ───── */
  /* 아이콘 (v19): viewBox 를 그림 잉크 폭에 맞게 가로로 잘라서, 아이콘+글자 묶음이 '보이는 잉크' 기준으로 가운데에 오게 함.
     (그대로 두면 24칸 안 왼쪽 빈 곳 때문에 묶음이 1.5~2px 오른쪽으로 치우쳐 보임. 세로는 24칸 그대로) */
  var XB = {};
  function xbox(path) {
    if (XB[path]) return XB[path];
    var b = [0, 24];
    try {
      var t = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      t.setAttribute("viewBox", "0 0 24 24"); t.setAttribute("width", "24"); t.setAttribute("height", "24");
      t.style.cssText = "position:absolute;left:-99px;top:0;visibility:hidden"; t.innerHTML = path; document.body.appendChild(t);
      var r = t.getBBox(); t.remove();
      if (r.width > 0) { var pad = /stroke-width/.test(path) ? 1.4 : 0.4, x = Math.max(0, r.x - pad); b = [x, Math.min(24 - x, r.width + pad * 2)]; }
    } catch (e) {}
    return (XB[path] = b);
  }
  function svg(cls, w, path, label) {
    var e = document.createElement("span"), b = xbox(path), wd = +(w * b[1] / 24).toFixed(2);
    e.className = cls; e.setAttribute("aria-hidden", "true");
    e.innerHTML = '<svg viewBox="' + b[0].toFixed(2) + ' 0 ' + b[1].toFixed(2) + ' 24" width="' + wd + '" height="' + w + '">' + path + "</svg>";
    return e;
  }
  var HEART = '<path fill="currentColor" d="M12 21.2l-1.4-1.3C5.4 15.2 2 12.1 2 8.3 2 5.2 4.4 2.8 7.5 2.8c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1 3.1 0 5.5 2.4 5.5 5.5 0 3.8-3.4 6.9-8.6 11.6z"/>';
  var FIRE = '<path fill="#ff8a2a" d="M12 2.5c.6 3-1.2 4.6-2.8 6.4C7.6 10.6 6 12.4 6 15.2 6 18.8 8.7 21.5 12 21.5s6-2.7 6-6.3c0-2.6-1.3-4.6-2.6-6-.3 1.6-1 2.6-2 3.2.4-3.4-.3-6.6-1.4-9.9z"/><path fill="#ffd23f" d="M12 21.5c-1.9 0-3.3-1.5-3.3-3.4 0-1.8 1.2-2.9 2.2-4 .3 1 .9 1.6 1.6 1.9.1-1 .6-1.9 1.4-2.6.8 1.1 1.4 2.3 1.4 3.7 0 2.4-1.4 4.4-3.3 4.4z"/>';
  var BOLT = '<path fill="#ffc83d" d="M13.6 2 4.8 13.4h6l-1.4 8.6 8.8-11.4h-6z"/>';
  var REFRESH = '<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2"/>';
  function ico(path, text, w) { return [svg("ic", w || 20, path), h("span", { text: text })]; }
  var CHECK = '<circle cx="12" cy="12" r="11" fill="#3fbf5f"/><path d="M7 12.5l3.2 3.2L17.2 8.7" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';
  /* 상단 칩: 아이콘 + 큰 숫자만. 오늘 끝냈으면 초록 체크, 하트가 덜 찼으면 다음 회복까지 남은 분 */
  function statsBar() {
    regen();
    var full = S.hearts >= MAXH, heartTxt = full ? "가득" : nextHeartMin() + "분 뒤 +1", today = S.lastDay === day(0);
    return h("div", { class: "stats" }, [
      h("div", { class: "stat fire", title: "연속 학습일", "aria-label": "연속 학습 " + S.streak + "일" + (today ? ", 오늘 완료" : ", 오늘 아직") }, [svg("si", 26, FIRE), h("b", { text: String(S.streak) }), today ? svg("sdone", 16, CHECK) : null]),
      h("div", { class: "stat xp", "aria-label": "경험치 " + S.xp + " XP" }, [svg("si", 26, BOLT), h("b", { text: String(S.xp) })]),
      h("div", { class: "stat heart", id: "heartStat", "aria-label": "하트 " + S.hearts + "개, " + heartTxt }, [svg("si hi", 22, HEART), h("b", { text: String(S.hearts) }), full ? null : h("small", { text: nextHeartMin() + "분" })])
    ]);
  }
  function tabbar(cur) {
    var tabs = [["home", "🏠", "학습"], ["review", "🔁", "복습"], ["dict", "📖", "사전"], ["rank", "🏆", "랭킹"], ["gear", "🎒", "장비"], ["settings", "⚙️", "설정"]];
    return h("div", { class: "tabbar" }, [h("nav", { "aria-label": "주 메뉴" }, tabs.map(function (t) {
      /* Gemini 아이콘 (assets/chars/tab.*.webp), 없으면 이모지 */
      var ia = Assets.A["tab." + (t[0] === "home" ? "learn" : t[0])];
      var ic = ia && ia.src ? h("img", { class: "ic", src: ia.src, alt: "", "aria-hidden": "true" }) : h("span", { class: "ic", "aria-hidden": "true", text: t[1] });
      return h("button", { class: "tab", "aria-label": t[2], "aria-current": t[0] === cur ? "page" : null, onclick: function () { go(t[0]); } }, [h("span", { class: "tab-in" }, [ic, h("span", { class: "tl", text: t[2] })])]);
    }))]);
  }
  function go(name) { endPeek(); ({ home: home, review: reviewHome, dict: dictScreen, gear: gearScreen, rank: rankScreen, settings: settings })[name](); }

  /* ───── 기본 | 하드 스위치 (v24) ─────
     학습 탭 맨 위(상단 바 안)에 늘 보임. 고른 쪽은 S.set.hardMap 에 저장. 하드가 잠겨 있으면 늘 기본 */
  var nodeIO = null, mapAnchor = null, lastHard = null;
  function hardMode() { return !!S.set.hardMap && hardUnlocked(); }
  function modeSwitch() {
    var hu = hardUnlocked(), on = hardMode();
    return h("div", { class: "modesw" + (on ? " hard" : "") + (hu && !S.set.hardTried && !Object.keys(S.hardDone).length ? " callout" : ""), role: "group", "aria-label": "학습 모드" }, [
      h("button", { class: "ms-basic", "aria-pressed": String(!on), onclick: function () { setMode(false); } }, [h("span", { text: "기본" })]),
      hu ? h("button", { class: "ms-hard", "aria-pressed": String(on), onclick: function () { setMode(true); } }, ico(FIRE, "하드", 20))
        : h("button", { class: "ms-hard locked", "aria-pressed": "false", "aria-label": "하드, 잠김. " + HARD_LOCK_MSG, onclick: function () { toast(HARD_LOCK_MSG); } }, [h("span", { text: "🔒 하드" })])]);
  }
  function setMode(hard) {
    if (hard && !hardUnlocked()) { toast(HARD_LOCK_MSG); return; }
    if (hard === hardMode()) return;
    endPeek();
    S.set.hardMap = hard; if (hard) S.set.hardTried = true;
    save(); if (AV.chOf(S.av.ch) !== "hero") pushScore();   /* 캐릭터가 바뀌니 랭킹 얼굴도 */
    /* 보고 있던 유닛이 그대로 보이게: 화면 위쪽에 걸친 유닛과 그 위치를 기억 */
    var us = [].slice.call(document.querySelectorAll(".unit")), top = null;
    us.forEach(function (u, i) { var y = u.getBoundingClientRect().top; if (top === null || y < 220) top = { i: i, y: y }; });
    mapAnchor = top && window.scrollY > 40 ? top : { i: -1 };
    Sfx.play("tap");
    home();
    flare(hard);
    if (hard && S.seenHard !== HSTORY) { S.seenHard = HSTORY; save(); setTimeout(function () { playHardStory(false, home); }, 750); }   /* v53: 처음 하드를 켜면 대마왕 성 이야기 */
    var b = document.querySelector(hard ? ".ms-hard" : ".ms-basic"); if (b) b.focus({ preventScroll: true });
  }
  /* 모드를 바꿀 때 짧은 불길(하드) / 서리(기본). 0.7초 */
  function flare(hard) {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var f = h("div", { class: "flare" + (hard ? "" : " ice"), "aria-hidden": "true" });
    document.body.append(f);
    setTimeout(function () { f.remove(); }, 750);
  }
  /* 하드 노드 상태: 새 문제(빨간 점) → 완료(✓) → 퍼펙트(👑). 하드 오답 노트에 있으면 '오답' 표시 */
  function hardState(n) {
    var d = S.hardDone[n], note = !!S.hardNote[n];
    return { st: d && d.clean ? "perfect" : d || note ? "done" : "new", note: note };
  }
  /* 하드 경로: 최종 평가·엔딩은 하드 문제가 없어서 안 보임. 노드를 누르면 바로 하드 시작 */
  function hardPath(s) {
    var OFF = [10, 44, 62, 44, 10, 44], target = null, first = null, foe = null;
    var artHot = Assets.A["node.hard"], artDone = Assets.A["node.hard.done"];
    UNITS.forEach(function (u, ui) {
      var ls = u.ls.filter(function (n) { return HB.forLesson(n).length; }); if (!ls.length) return;
      var dn = ls.filter(function (n) { return S.hardDone[n]; }).length, pf = ls.filter(function (n) { return hardState(n).st === "perfect"; }).length;
      s.append(h("div", { class: "unit hardu lv" + ui % 4 }, [h("b", { text: "유닛 " + (ui + 1) + " · " + u.t + (pf === ls.length ? "  👑" : "") }), h("span", { text: "문제 " + ls.join(", ") + " · 하드 완료 " + dn + "/" + ls.length + (pf ? " · 퍼펙트 " + pf : "") })]));
      var side = ui % 2 ? 1 : -1, p = h("div", { class: "path hardpath" });
      ls.forEach(function (n, k) {
        var l = LBY[n], open = hardOpen(n), x = hardState(n), st = open ? x.st : "shut", art = open && (st === "new" ? artHot : artDone);
        var b = h("button", { class: "node hn " + st + (x.note ? " noted" : "") + (art && art.src ? " art" : ""), style: "--x:" + side * OFF[k % OFF.length] + "px;--nd:-" + (n * 1.7 % 5).toFixed(1) + "s",
          "aria-label": "문제 " + n + " " + l.t + " 하드 모드, " + ({ new: "새 문제", done: "완료", perfect: "퍼펙트", shut: "잠김. " + hardShutMsg(n) })[st] + (x.note ? ", 오답 노트에 있음" : ""),
          onclick: function () { startHard(n); } }, [
          h("span", { class: "aura", "aria-hidden": "true" }, [h("i"), h("i"), h("i")]),
          h("span", { class: "dot", "aria-hidden": "true", style: art && art.src ? "background-image:url(" + art.src + ")" : null }, [h("em", { class: "crk" }), h("i", { text: ({ new: String(n), done: "✓", perfect: "👑", shut: "🔒" })[st] })]),
          st === "new" ? h("span", { class: "newred", "aria-hidden": "true" }) : null,
          x.note || st === "done" || st === "perfect" ? h("span", { class: "hpill" + (x.note ? " note" : ""), "aria-hidden": "true", text: x.note ? "오답" : st === "perfect" ? "퍼펙트" : "완료" }) : null,
          h("span", { class: "lab", text: "문제 " + n + "\n" + l.t })]);
        if (n === lastHard) target = b;
        if (!first && st === "new") first = b;
        p.append(b);
      });
      var be = bossEl(ui, ls, side); if (ui === lastBoss) foe = be; p.append(be);
      s.append(p);
    });
    s.append(h("p", { class: "sub", style: "text-align:center;margin:20px 0", text: "누르면 하드 문제 3~5개가 나와요. 할 때마다 값이 바뀌어요." }));
    s.append(h("div", { class: "row", style: "justify-content:center;flex-wrap:wrap;margin-bottom:24px" }, [h("button", { class: "btn ghost small", text: "📜 하드 이야기 다시 보기", onclick: function () { playHardStory(false, home); } }), hardEndBtn(home, "btn ghost small")]));
    /* 화면에 보이는 노드와 용암만 움직임 (.live) */
    var ns = [].slice.call(s.querySelectorAll(".hn, .hardu"));
    if (typeof IntersectionObserver === "function") {
      nodeIO = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("live", e.isIntersecting); }); }, { rootMargin: "40px" });
      ns.forEach(function (b) { nodeIO.observe(b); });
    } else ns.forEach(function (b) { b.classList.add("live"); });
    lastBoss = -1; return foe || target || first;
  }
  /* 스위치로 바꾼 직후면 보던 유닛 자리로, 아니면 할 노드로 */
  var lastBoss = -1;
  function mapScroll(el) {
    var a = mapAnchor; mapAnchor = null;
    if (a) { var u = document.querySelectorAll(".unit")[a.i]; if (u) window.scrollBy(0, u.getBoundingClientRect().top - a.y); return; }
    if (el) el.scrollIntoView({ block: "center" });
  }

  /* 홈의 '열지 않은 상자' 칩: 상자를 열거나 받을 때마다 다시 그림 (v71). 없으면 빈 줄(안 보임) */
  function boxChip(root) {
    var r = (root || document).querySelector("#boxRow"), nb = S.av.boxes.length; if (!r) return;
    r.textContent = "";
    if (nb) r.append(h("button", { class: "chip boxchip", "aria-label": "열지 않은 상자 " + nb + "개, 장비 탭에서 열기", onclick: function () { go("gear"); } }, [boxPic(S.av.boxes[0].k) ? boxIcon(S.av.boxes[0].k, 36) : "🎁", h("span", { class: "nbadge", text: String(nb) })]));
  }

  /* ───── 홈: 학습 경로 ───── */
  function home() {
    endPeek(); popped = false;   /* 지도에 올 때마다 저절로 뜨는 창은 하나까지: 창이 나왔으면 공지는 다음에 지도로 왔을 때 (v76) */
    if (attendBox) setTimeout(streakBox, 500);
    if (GQ.length) { clearTimeout(getT); getT = setTimeout(nextGet, 0); }   /* 미뤄 둔 상자 창은 지도에 오자마자. 늦게 떠서 다음 화면을 덮지 않게 (v74) */
    var s = screen("tabbed"), hard = hardMode(), sb = statsBar();
    if (hard) document.documentElement.setAttribute("data-hard", "");
    sb.append(modeSwitch()); s.append(sb); s.append(bgmSlider("onmap")); bgmSync(); bgmAsk();
    var pct = Math.min(100, Math.round(S.todayXp / GOAL * 100));
    var pend = loadSess();
    var line = hard ? ["단계 안내는 없어요. 진짜 시험처럼!", "값이 매번 바뀌어요. 외우지 말고 이해해요.", "하나도 안 틀리면 👑 퍼펙트!"][KDay.wall().getDate() % 3] : pend ? "풀던 레슨부터 이어서 해 볼까요?" : S.hearts <= 0 ? "복습 탭의 오답 복습을 끝내면 하트가 3개 차요!" : pct >= 100 ? "오늘 목표 달성! 멋져요" :
      ["오늘도 셸 한 줄!", "명령은 손이 기억해요.", "모르면 💡 힌트부터 눌러요.", "틀려도 괜찮아요, 다시 나와요."][KDay.wall().getDate() % 4];
    s.append(h("div", { class: "greet" }, [Mascot.el(pend ? "idle" : S.hearts <= 0 ? "cheer" : pct >= 100 ? "happy" : "idle", 64),
      h("div", { class: "greet-r" }, [h("p", { class: "bubble", text: line }),
        h("div", { class: "goal" }, [
          h("div", { class: "row sub" }, [h("span", { text: "오늘 목표 " + Math.min(S.todayXp, GOAL) + " / " + GOAL + " XP" }), h("span", { style: "margin-left:auto", text: pct >= 100 ? "달성!" : "" })]),
          h("div", { class: "bar", role: "progressbar", "aria-label": "오늘 목표", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) }, [h("i", { style: "width:" + pct + "%" })])
        ])])]));
    var ev = AV.eventOn(KDay.wall());
    if (ev) s.append(h("button", { class: "evbanner", text: AV.bannerText(S.av, ev, KDay.wall()), onclick: function () { if (dayGift(0)) home(); else if (ev.news) showNews(ev); } }));
    /* v19: 출석 줄과 큰 제목은 뺌 (출석 진행은 장비 탭 '받는 법'). 열지 않은 상자가 있을 때만 상자 칩 */
    s.append(h("div", { class: "avrow", id: "boxRow" })); boxChip(s);
    var doneCount = ORDER.filter(function (n) { return S.done[n]; }).length;
    if (pend) {
      var left = pend.total - pend.solved;
      s.append(h("div", { class: "card warn", role: "region", "aria-label": "이어서 풀기" }, [
        h("h3", { text: "풀던 레슨이 있어요" }),
        h("p", { text: pend.cfg.title + " · " + pend.solved + "/" + pend.total + " 완료, 남은 문제 " + Math.max(1, left) + "개" + (pend.queue.length > left ? " (다시 풀기 포함 " + pend.queue.length + "개)" : "") }),
        h("div", { class: "row", style: "margin-top:10px" }, [
          h("button", { class: "btn ghost small", text: "버리기", onclick: function () { clearSess(); home(); toast("풀던 레슨을 버렸어요"); } }),
          h("button", { class: "btn primary", "data-primary": "1", text: "이어서 풀기", onclick: resumeSess })])]));
    }
    if (hard) {
      s.append(h("h1", { class: "sr-only", text: "팽수링고 · RHCSA 하드 모드 경로, 하드 완료 " + ORDER.filter(function (n) { return S.hardDone[n]; }).length + "/20" }));
      var ht = hardPath(s);
      app.append(tabbar("home"));
      mapScroll(pend ? null : ht);
      return;
    }
    s.append(h("h1", { class: "sr-only", text: "팽수링고 · RHCSA 학습 경로, 레슨 " + doneCount + "/20 완료" }));
    var cur = currentLesson(), curEl = null;
    /* 겨울 경로: 유닛마다 노드는 한쪽으로 지그재그, 반대쪽 빈 곳에 장식 1개 */
    function STAR() { var e = document.createElement("span"); e.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z"/></svg>'; return e.firstChild; }
    var OFF = [10, 44, 62, 44, 10, 44], DECO = ["campfire", "snowman", "sled", "igloo"];
    var DECO_ALT = { campfire: "모닥불에 마시멜로를 굽는 팽수", snowman: "눈사람을 만드는 팽순", sled: "썰매 타는 꽥꽥", igloo: "이글루와 전나무" };
    UNITS.forEach(function (u, ui) {
      /* 잠긴 유닛: 첫 레슨이 아직 안 열렸으면 배너·장식을 회색 실루엣으로 */
      var uLocked = !S.done[u.ls[0]] && !isUnlocked(u.ls[0]);
      s.append(h("div", { class: "unit u" + ui + (uLocked ? " locked" : "") }, [h("b", null, [uLocked ? h("i", { class: "ulock", role: "img", "aria-label": "잠김" }) : null, "유닛 " + (ui + 1) + " · " + u.t + (S.unitDone[ui] ? "  👑" : "")]), h("span", { text: u.d + " · 문제 " + u.ls.join(", ") })]));
      var side = ui % 2 ? 1 : -1, k = 0, p = h("div", { class: "path" + (uLocked ? " locked" : "") });
      function node(st, icon, label, aria, onclick, extra) {
        var b = h("button", { class: "node " + st + (extra || ""), style: "--x:" + side * OFF[k++ % OFF.length] + "px", "aria-label": aria, onclick: onclick },
          [h("span", { class: "dot", "aria-hidden": "true" }, [h("i", { text: icon })]), h("span", { class: "lab", text: label })]);
        if (st === "current") b.prepend(h("span", { class: "start", "aria-hidden": "true", text: "시작!" }));
        return b;
      }
      u.ls.forEach(function (n) {
        var l = LBY[n], st = S.done[n] ? "done" : isUnlocked(n) ? (n === cur ? "current" : "open") : "locked";
        var b = node(st, st === "locked" ? "🔒" : st === "done" ? "✓" : String(n), "문제 " + n + "\n" + l.t,
          "문제 " + n + " " + l.t + ", " + ({ done: "완료", current: "지금 할 레슨", open: "열림", locked: "잠김. " + lockMsg(n) })[st],
          function () { if (st === "locked") toast(lockMsg(n)); else lessonIntro(n); });
        if (n === cur) curEl = b;
        if (AV.gotLessonBox(S.av, n)) { b.classList.add("boxed"); b.append(h("span", { class: "lbstar", "aria-hidden": "true", text: "⭐" })); }
        if (st === "done") {
          var x = b.style.getPropertyValue("--x"); b.style.setProperty("--x", "0px");
          p.append(h("div", { class: "nodew", style: "--x:" + x }, [b]));
        } else p.append(b);
      });
      var ok = unitComplete(ui) || S.set.unlockAll;
      var gearHint = ok && !S.unitDone[ui] && Mascot.items[ui];
      /* 다음에 할 일이 이 최종 평가면 '시작!' 노드 */
      var examNext = ok && !S.unitDone[ui] && unitComplete(ui) && cur != null && !isUnlocked(cur) && lessonGate(cur).gate === ui;
      var fe = node(S.unitDone[ui] ? "done" : examNext ? "current" : ok ? "open" : "locked", ok || S.unitDone[ui] ? "🏆" : "🔒", "최종 평가",
        "유닛 " + (ui + 1) + " 최종 평가 " + (ok ? "열림" + (gearHint ? ", 통과하면 장비 획득" : "") : "잠김, 유닛의 레슨을 모두 끝내면 열려요"),
        function () { if (!ok) toast("이 유닛의 레슨을 모두 끝내면 열려요"); else unitIntro(ui); }, " review");
      /* 유닛 레슨을 다 끝냈고 아직 못 깬 최종 평가: 노드 위에 장비 말풍선 */
      /* 장비 말풍선이 있으면 그게 '시작!' 표시를 대신함 (겹치지 않게) */
      /* 🏆 이모지는 윈도우 10 글꼴에서 굵은 검은 테두리가 있음 → 랭킹 탭의 수채 트로피 그림으로 (v64) */
      var tp = Assets.A["tab.rank"];
      if (ok && tp && tp.src) { var ti = fe.querySelector(".dot i"); ti.textContent = ""; ti.append(h("img", { class: "trophy", src: tp.src, alt: "" })); }
      if (gearHint) { var st0 = fe.querySelector(".start"); if (st0) st0.remove(); }
      if (ok) { fe.setAttribute("aria-label", fe.getAttribute("aria-label") + ", " + examSay(ui)); }
      if (gearHint) fe.classList.add("hasbub"), fe.prepend(h("span", { class: "gearbub", "aria-hidden": "true" }, [Mascot.icon(Mascot.items[ui].id, 26), h("b", { text: "여기를 깨면 장비 획득!" })]));
      if (examNext) curEl = fe;
      p.append(fe);
      var dn = DECO[ui % DECO.length], da = Assets.A["deco." + dn];
      if (da && da.src) p.append(h("div", { class: "deco " + (side < 0 ? "r" : "l") + " d-" + dn }, [
        h("img", { src: da.src, alt: uLocked ? "" : DECO_ALT[dn], loading: "lazy", onerror: function () { this.parentNode.remove(); } }),
        uLocked ? h("span", { class: "stars", "aria-hidden": "true" }, [STAR(), STAR(), STAR()]) : null]));
      s.append(p);
    });
    s.append(endingNode());
    s.append(h("p", { class: "sub", style: "text-align:center;margin:20px 0", text: "레슨을 끝내면 다음 레슨이 열려요. 설정에서 모든 레슨을 열 수도 있어요." }));
    app.append(tabbar("home"));
    mapScroll(pend ? null : curEl);
  }

  /* ───── 레슨 소개 ───── */
  function guideCard(l) {
    var c = h("div", { class: "card" }, [h("h3", { text: "답 순서 (풀이 기준, 오타 정정)" })]);
    var ol = h("ol", { class: "steps" });
    l.s.forEach(function (it) { ol.append(h("li", null, [it.q, code(it.a), h("span", { class: "sub", text: it.tip })])); });
    c.append(ol);
    if (l.conf) c.append(h("p", { style: "margin-top:12px", text: "설정 파일에 적는 내용" }), h("pre", { class: "conf", text: l.conf }));
    return c;
  }
  function termsCard(terms, title) {
    var c = h("div", { class: "card" }, [h("h3", { text: title || "핵심 용어" })]);
    var d = h("div", { class: "terms" });
    terms.forEach(function (t) { d.append(h("div", { class: "term" }, [code(t[0]), t[3] ? h("span", { class: "tlong" }, [h("small", { text: t[2] }), h("span", { text: t[3] })]) : h("span", { text: t[1] })])); });
    c.append(d);
    return c;
  }
  function lessonIntro(n) {
    var l = LBY[n], s = screen();
    var d = S.done[n];
    s.append(h("div", { class: "qtop" }, [h("button", { class: "iconbtn", "aria-label": "학습 경로로", onclick: home, text: "←" }), h("span", { class: "sub", text: "유닛 " + (l.unit + 1) + " · " + UNITS[l.unit].t })]));
    s.append(h("h1", { text: "문제 " + n + ". " + l.t }), h("p", { class: "sub", text: l.c + " · " + QZ.lessonCount(l, S.set.typing) + "문제" + (d ? " · 완료 " + d.count + "회, 최고 정확도 " + d.best + "%" : "") }));
    s.append(h("div", { class: "greet" }, [Mascot.el("idle", 72), h("p", { class: "bubble", text: d ? "다시 왔군요! 이번엔 더 빨리 풀어 봐요." : "같이 해 봐요! 막히면 💡 힌트를 눌러요." })]));
    s.append(problemCard(n));
    s.append(h("div", { class: "card" }, [h("h3", { text: "먼저 알아 두기" }), h("p", { text: l.intro })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "시험 문제가 시키는 일" }), h("p", { text: l.cond })]));
    if (l.note) s.append(h("div", { class: "card warn" }, [h("h3", { text: "풀이에서 고쳐 쓸 점" }), h("p", { text: l.note })]));
    s.append(termsCard(l.terms));
    var det = h("details", { class: "card" }, [h("summary", { text: "답 순서 미리 보기 (모르면 먼저 읽어도 돼요)" }), guideCard(l)]);
    s.append(det);
    var hd = S.hardDone[n], dh, hu = hardUnlocked(); dh = d && hu ? d : null;
    s.append(h("div", { class: "card hardcard" + (dh ? "" : " off") }, [h("h3", { class: "icb" }, ico(FIRE, "하드 모드" + (dh ? "" : " · 잠김"), 22)),
      h("p", { class: "sub", text: dh ? "하드 전용 새 문제 " + HB.forLesson(n).length + "개에서 무작위로 3~" + Math.min(5, HB.forLesson(n).length) + "개를 풀어요 (실전 시나리오 · 설정 파일 · 장애 해결 · 속도전). 단계 안내 없이, 값도 매번 바뀌어요" + (hd ? " · " + hd.count + "번 통과" : "") : hu ? "쉬운 모드로 이 레슨을 끝내면 열려요." : HARD_LOCK_MSG + "." }),
      dh ? h("button", { class: "btn hard", text: "하드 모드 시작", onclick: function () { startHard(n); } }) : null]));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn primary", "data-primary": "1", text: d ? "다시 학습하기" : "레슨 시작", onclick: function () { startLesson(n); } })]));
    s.querySelector("h1").setAttribute("tabindex", "-1"); s.querySelector("h1").focus();
  }
  /* 최종 평가의 남은 보상: 안 받은 상자는 그림과 조건, 받은 것은 체크. small 은 학습 경로의 노드용 */
  var EXAM_PRIZE = [["gold", "통과하면", "최종 평가를 통과하면"], ["hidden", "힌트 없이 만점", "힌트 없이 처음부터 다 맞히면"]];
  function examPrize(ui, small) {
    var done = EXAM_PRIZE.every(function (p) { return AV.gotExamBox(S.av, p[0], ui); });
    return h("span", { class: "exbox" + (small ? " small" : "") + (done ? " all" : ""), "aria-hidden": small ? "true" : null }, EXAM_PRIZE.map(function (p) {
      var got = AV.gotExamBox(S.av, p[0], ui), ck = svg("xck", small ? 14 : 24, CHECK);
      return h("span", { class: "xb" + (got ? " got" : "") }, small ? [boxIcon(p[0], 24), got ? ck : h("small", { text: p[1] })]
        : [boxIcon(p[0], 48), h("span", { class: "xt" }, [h("b", { text: AV.BOXES[p[0]].name }), h("small", { text: got ? "받았어요" : p[2] })]), got ? ck : null]);
    }));
  }
  function examSay(ui) { return EXAM_PRIZE.map(function (p) { return AV.BOXES[p[0]].name + " " + (AV.gotExamBox(S.av, p[0], ui) ? "받음" : p[2]); }).join(", "); }
  function unitIntro(ui) {
    var u = UNITS[ui], s = screen();
    s.append(h("div", { class: "qtop" }, [h("button", { class: "iconbtn", "aria-label": "학습 경로로", onclick: home, text: "←" })]));
    s.append(h("h1", { text: "유닛 " + (ui + 1) + " 최종 평가 · " + u.t }), h("p", { class: "sub", text: "문제 " + u.ls.join(", ") + " 레슨 문제 중 무작위 8문제. 다시 도전하면 다른 8문제가 나와요. 유형이 고루 섞이고, 하트를 써요." + (S.unitDone[ui] ? " 이미 통과했어요 👑" : " 통과하면 장비를 얻어요!") }));
    s.append(h("div", { class: "card" }, [h("h3", { text: "선물 상자" }), examPrize(ui)]));
    var terms = [];
    u.ls.forEach(function (n) { terms = terms.concat(LBY[n].terms); });
    s.append(termsCard(terms, "이 유닛의 용어"));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn primary", "data-primary": "1", text: "최종 평가 시작", onclick: function () { startUnit(ui); } })]));
  }

  /* ───── 문제 묶음 만들기 ───── */
  function pickType(it, level, prev, mode) {
    /* 긴 답은 기본 모드에서 직접 입력 대신 낱말 카드. 직접 입력 도전(challenge)·설정의 직접 입력은 그대로 */
    var av = mode === "challenge" ? QZ.types(it) : QZ.basicTypes(it);
    if (S.set.typing) return "typed";
    var w = mode === "challenge" ? { typed: 1 } : level === 0 ? { assemble: 4, mc: 3, blank: 3, typed: 1 } : mode === "unit" ? { typed: 4, blank: 2, assemble: 2, mc: 1 } : { typed: 3, assemble: 3, blank: 2, mc: 2 };
    var cand = av.filter(function (t) { return w[t]; });
    if (cand.length > 1 && prev) cand = cand.filter(function (t) { return t !== prev; }).concat([]);
    if (!cand.length) cand = av;
    var sum = cand.reduce(function (a, t) { return a + (w[t] || 1); }, 0), r = Math.random() * sum;
    for (var i = 0; i < cand.length; i++) { r -= (w[cand[i]] || 1); if (r <= 0) return cand[i]; }
    return cand[cand.length - 1];
  }
  function itemQs(items, level, mode) {
    var prev = null;
    return items.map(function (it) { var t = pickType(it, level, prev, mode); prev = t; return { kind: "item", item: it, type: t }; });
  }
  function matchQ(terms) {
    var pool = QZ.matchPool(terms);
    if (pool.length < 4) return null;
    return { kind: "match", type: "match", pairs: shuffle(pool).slice(0, 4), terms: terms };
  }
  function startLesson(n) {
    regen();
    S.stage = { mode: "lesson", n: n }; save();
    if (S.hearts <= 0) return heartsOut(true);
    var l = LBY[n], level = S.done[n] ? S.done[n].count : 0;
    var qs = itemQs(l.s, level, "lesson");
    var m = !S.set.typing && matchQ(l.terms);
    if (m) qs.splice(Math.ceil(qs.length / 2), 0, m);
    startSession({ mode: "lesson", n: n, qs: qs, hearts: true, title: "문제 " + n + " · " + l.t, intro: l.intro });
  }
  function startUnit(ui) {
    regen();
    S.stage = { mode: "unit", unit: ui }; save();
    if (S.hearts <= 0) return heartsOut(true);
    /* 최종 평가: 이 유닛 레슨 문제 중 무작위 8문제, 레슨마다 돌아가며 뽑고 유형은 고루 */
    var qs = QZ.examPlan(UNITS[ui].ls.map(function (n) { return LBY[n].s; }), EXAM_N, QZ.basicTypes).map(function (q) { return { kind: "item", item: q.item, type: S.set.typing ? "typed" : q.type }; });
    startSession({ mode: "unit", unit: ui, qs: qs, hearts: true, title: "유닛 " + (ui + 1) + " 최종 평가", intro: UNITS[ui].d });
  }
  function reviewPool() {
    var ls = ORDER.filter(function (n) { return S.done[n]; });
    if (!ls.length) ls = ORDER.filter(isUnlocked);
    var items = [];
    ls.forEach(function (n) { items = items.concat(LBY[n].s); });
    return { ls: ls, items: items };
  }
  function weakItems() {
    var all = [];
    LESSONS.forEach(function (l) { l.s.forEach(function (it) { if (S.miss[it.id] > 0) all.push(it); }); });
    return all.sort(function (a, b) { return S.miss[b.id] - S.miss[a.id]; });
  }
  /* 지금 유닛의 문항 (오답 복습에서 먼저 냄) */
  function curUnitItems() {
    var st = S.stage, n = st && st.mode === "lesson" && LBY[st.n] ? st.n : (currentLesson() || ORDER[ORDER.length - 1]), ui = st && st.mode === "unit" && UNITS[st.unit] ? st.unit : -1, items = [];
    if (ui < 0) UNITS.forEach(function (u, i) { if (u.ls.indexOf(n) >= 0) ui = i; });
    if (ui >= 0) UNITS[ui].ls.forEach(function (k) { items = items.concat(LBY[k].s); });
    return items;
  }
  /* 오답 복습 문항: 틀린 문항 최대 8개 (지금 유닛 먼저). 없으면 지금 단계 문항 6개 */
  function wrongInfo() {
    var all = []; LESSONS.forEach(function (l) { all = all.concat(l.s); });
    var w = QZ.wrongItems(all, S.miss, curUnitItems(), 8);
    return w.length ? { wrong: true, items: w } : { wrong: false, items: QZ.stageItems(stageInfo().items, S.miss, 6).items };
  }
  function revUsed() { return S.revDay === day(0) ? (S.revXp || 0) : 0; }
  function revPay(n) { if (S.revDay !== day(0)) { S.revDay = day(0); S.revXp = 0; } var g = QZ.capXp(S.revXp, n, REVCAP); S.revXp += g; return g; }
  function startReview(kind, one) {
    if (kind === "stage" || kind === "weak") kind = "wrong";
    var pool = reviewPool(), items, mode = kind === "challenge" ? "challenge" : "review";
    if (kind === "wrong") items = shuffle(wrongInfo().items);
    else if (kind === "one") items = [one];
    else items = shuffle(pool.items).slice(0, 8);
    var qs = itemQs(items, 1, mode);
    if (kind === "mix" && !S.set.typing) {
      var terms = []; pool.ls.forEach(function (n) { terms = terms.concat(LBY[n].terms); });
      var m = matchQ(terms); if (m) qs.splice(4, 0, m);
    }
    startSession({ mode: "review", kind: kind, qs: qs, hearts: false, title: ({ wrong: "오답 복습", mix: "랜덤 복습", challenge: "직접 입력 도전", one: "오답 노트 다시 풀기" })[kind], intro: "" });
  }

  /* ───── 세션 진행 ───── */
  var sess = null;

  /* 진행 중 세션 저장: 앱을 바꿔 페이지가 다시 열려도 이어서 풀기 (키를 따로 둬서 rhcsa-full-v1 과 섞이지 않음) */
  var SKEY = "rhcsa-sess-v1";
  function itemById(id) {
    var p = String(id).split("-"), l = LBY[+p[0]], it = l && l.s[+p[1] - 1];
    return it && it.id === id ? it : null;
  }
  function isPairs(a) {
    return Array.isArray(a) && a.length >= 4 && a.every(function (x) { return Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && typeof x[1] === "string"; });
  }
  function clearSess() { try { localStorage.removeItem(SKEY); } catch (e) {} }
  function saveSess(skipHead) {
    if (!sess) return;
    var qs = sess.queue.slice(skipHead ? 1 : 0);
    if (!qs.length) return clearSess();
    var c = sess.cfg;
    var d = { v: 1, cfg: { mode: c.mode, n: c.n, unit: c.unit, kind: c.kind, hearts: c.hearts, title: c.title, intro: c.intro },
      queue: qs.map(function (q) { return q.kind === "match" ? { k: "m", pairs: q.pairs, terms: q.terms, r: !!q.retry } : { k: "i", id: q.item.id, type: q.type, r: !!q.retry }; }),
      total: sess.total, solved: sess.solved, xp: sess.xp, wrong: sess.wrong, first: sess.first, hints: sess.hints, hintOk: sess.hintOk, paid: sess.paid, paidRaw: sess.paidRaw, hgain: sess.hgain,
      missed: sess.missed.map(function (it) { return it.id; }), t0: sess.t0 };
    try { localStorage.setItem(SKEY, JSON.stringify(d)); } catch (e) {}
  }
  /* 저장된 세션을 검사해서 되살림. 데이터가 바뀌어 문항을 못 찾는 등 이상하면 조용히 버림 */
  function loadSess() {
    try {
      var d = JSON.parse(localStorage.getItem(SKEY));
      if (!d) return null;
      if (d.v !== 1 || !d.cfg || !Array.isArray(d.queue) || !d.queue.length) throw 0;
      var c = d.cfg;
      if (c.kind === "stage" || c.kind === "weak") c.kind = "wrong";   /* v19: 지금 단계·약점 복습 → 오답 복습 */
      if (["lesson", "unit", "review"].indexOf(c.mode) < 0) throw 0;
      if (c.mode === "lesson" && !LBY[c.n]) throw 0;
      if (c.mode === "unit" && !UNITS[c.unit]) throw 0;
      ["total", "solved", "xp", "wrong", "first", "hints"].forEach(function (k) { if (typeof d[k] !== "number" || d[k] < 0) throw 0; });
      if (!d.total || d.solved > d.total) throw 0;
      var queue = d.queue.map(function (x) {
        if (x.k === "m") { if (!isPairs(x.pairs) || !isPairs(x.terms)) throw 0; return { kind: "match", type: "match", pairs: x.pairs, terms: x.terms, retry: !!x.r }; }
        var it = itemById(x.id);
        if (!it || QZ.types(it).indexOf(x.type) < 0) throw 0;
        return { kind: "item", item: it, type: x.type, retry: !!x.r };
      });
      var missed = (d.missed || []).map(function (id) { var it = itemById(id); if (!it) throw 0; return it; });
      return { cfg: c, queue: queue, total: d.total, solved: d.solved, xp: d.xp, wrong: d.wrong, first: d.first, hints: d.hints, hintOk: d.hintOk || 0, paid: d.paid || 0, paidRaw: d.paidRaw || 0, hgain: d.hgain || 0, missed: missed, t0: d.t0 || Date.now() };
    } catch (e) { clearSess(); return null; }
  }
  function resumeSess() {
    var d = loadSess();
    if (!d) { toast("이어서 풀 레슨이 없어요"); return home(); }
    if (d.cfg.hearts) { regen(); if (S.hearts <= 0) { clearSess(); return heartsOut(true); } }
    sess = d;
    showQ();
  }

  function startSession(cfg) {
    endPeek();
    sess = { cfg: cfg, queue: cfg.qs.slice(), total: cfg.qs.length, solved: 0, xp: 0, wrong: 0, first: 0, hints: 0, hintOk: 0, paid: 0, paidRaw: 0, hgain: 0, missed: [], t0: Date.now() };
    showQ();
  }
  function quitSession() {
    modal("레슨을 그만둘까요?", [h("p", { text: "지금까지 푼 이번 레슨 진행과 XP 는 저장되지 않아요. 잃은 하트는 돌아오지 않아요." })],
      [{ text: "계속 풀기", cls: "primary" }, { text: "그만두기", cls: "ghost", fn: function () { sess = null; clearSess(); home(); } }]);
  }

  var Q = null; /* 지금 문제 */
  function showQ() {
    if (!sess.queue.length) return finishSession();
    saveSess(false);
    Q = sess.queue[0];
    Q.hints = 0; Q.done = false; Q.mm = 0;
    var s = screen();
    var pct = Math.round(sess.solved / sess.total * 100);
    s.append(h("div", { class: "qtop" }, [
      h("button", { class: "iconbtn", "aria-label": "레슨 그만두기", onclick: quitSession, text: "✕" }),
      h("div", { class: "bar", role: "progressbar", "aria-label": "진행", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) }, [h("i", { style: "width:" + pct + "%" })]),
      h("span", { class: "hearts", "aria-label": sess.cfg.hearts ? "하트 " + S.hearts + "개" : "복습은 하트를 쓰지 않아요", text: sess.cfg.hearts ? "♥ " + S.hearts : "♥ ∞" })
    ]));
    var body = h("div", { class: "qbody" });
    s.append(body);
    if (sess.cfg.mode === "unit") {
      var firstLeft = sess.queue.filter(function (q) { return !q.retry; }).length;
      body.append(h("p", { class: "examn", text: "🏆 최종 평가 " + (Q.retry ? sess.total : sess.total - firstLeft + 1) + "/" + sess.total }));
    }
    body.append(h("div", { class: "qlabel" }, [QZ.typeName(Q.type, Q.item), Q.retry ? h("span", { class: "badge", text: "다시 풀기" }) : null]));
    if (Q.kind === "item") {
      var it = Q.item, l = LBY[it.n];
      body.append(h("h1", { class: "prompt", id: "qprompt", tabindex: "-1", text: it.q }));
      body.append(h("p", { class: "src" }, ["문제 " + it.n + " · " + l.t + " · " + QZ.typeHelp(Q.type, it) + " "]));
      body.append(h("button", { class: "probbtn", "aria-label": "시험 문제 " + it.n + " 보기 (힌트 아님, XP 그대로)", onclick: function () { showProblem(it.n); } }, ["📝 문제 보기"]));
    } else {
      body.append(h("h1", { class: "prompt", id: "qprompt", tabindex: "-1", text: "명령·옵션과 뜻을 짝지어 보세요" }));
      body.append(h("p", { class: "src", text: QZ.typeHelp("match") }));
    }
    var area = h("div");
    body.append(area);
    var hintBox = h("div", { class: "hints", "aria-live": "polite" });
    body.append(hintBox);
    var foot = h("div", { class: "qfoot" });
    s.append(foot);
    Q.ui = { area: area, hintBox: hintBox, foot: foot };
    Q.impl = ({ assemble: uiAssemble, mc: uiMC, blank: uiBlank, typed: uiTyped, match: uiMatch })[Q.type](Q, area);
    renderFoot();
    var f = Q.impl.focus && Q.impl.focus();
    if (f) f.focus(); else document.getElementById("qprompt").focus();
  }
  function renderFoot() {
    var foot = Q.ui.foot; foot.textContent = "";
    var hb = h("button", { class: "btn ghost small hintbtn", "aria-label": "힌트 보기 (" + Q.hints + "/4 사용). 하트는 줄지 않고 XP 가 조금 줄어요", disabled: Q.hints >= 4 ? true : null, onclick: useHint }, ["💡 힌트 " + Q.hints + "/4"]);
    var idk = h("button", { class: "btn ghost small", onclick: giveUp, text: "모르겠어요" });
    var dict = h("button", { class: "btn ghost small dictbtn", "aria-label": "용어 사전 열기", onclick: dictOverlay, text: "사전" });
    foot.append(h("div", { class: "row" }, [hb, idk, dict]));
    if (Q.type !== "match") {
      var chk = h("button", { class: "btn primary", "data-primary": "1", id: "checkBtn", text: "확인", disabled: Q.impl.ready() ? null : true, onclick: check });
      foot.append(chk);
    }
  }
  function refreshCheck() { var c = document.getElementById("checkBtn"); if (c) c.disabled = !Q.impl.ready(); }

  /* ── 문제 유형 ── */
  function uiAssemble(q, area) {
    var it = q.item, cd = QZ.cards(it, LBY[it.n] ? LBY[it.n].s : []), a = cd.pieces.map(function (x) { return x.w; });
    var tiles = shuffle(cd.bank).map(function (w) { return { w: w, used: false, gone: false }; });
    var placed = [];
    var slot = h("div", { class: "slot", role: "group", "aria-label": "내가 놓은 조각 (누르면 빠져요)" });
    var bank = h("div", { class: "bank", role: "group", "aria-label": "조각 은행" });
    area.append(slot, bank);
    function draw() {
      slot.textContent = ""; bank.textContent = "";
      placed.forEach(function (t, i) { slot.append(h("button", { class: "tile", "aria-label": t.w + " 빼기", disabled: q.done ? true : null, onclick: function () { placed.splice(i, 1); t.used = false; draw(); refreshCheck(); } }, [t.w])); });
      if (!placed.length) slot.append(h("span", { class: "sub", text: "아래 조각을 눌러 여기에 순서대로 놓으세요" }));
      tiles.forEach(function (t) {
        bank.append(h("button", { class: "tile" + (t.used ? " used" : "") + (t.gone ? " gone" : ""), "aria-hidden": t.used ? "true" : null, tabindex: t.used ? "-1" : null,
          disabled: (q.done || t.gone) ? true : null, "aria-label": t.gone ? t.w + " (힌트로 지운 조각)" : null,
          onclick: function () { if (t.used || t.gone) return; t.used = true; placed.push(t); draw(); refreshCheck(); var nx = bank.querySelector(".tile:not(.used):not(:disabled)"); if (nx) nx.focus(); } }, [t.w]));
      });
    }
    draw();
    return {
      ready: function () { return placed.length > 0; },
      answer: function () { return QZ.joinCards(placed.map(function (t) { return t.w; }), cd.pieces); },
      hint3: function () {
        var need = a.slice();
        tiles.forEach(function (t) { var k = need.indexOf(t.w); if (k >= 0) need.splice(k, 1); else t.gone = true; });
        placed = placed.filter(function (t) { if (t.gone) { t.used = false; return false; } return true; });
        if (!placed.length || placed[0].w !== a[0]) {
          placed.forEach(function (t) { t.used = false; }); placed = [];
          var f = tiles.filter(function (t) { return t.w === a[0] && !t.gone; })[0];
          if (f) { f.used = true; placed.push(f); }
        }
        draw(); refreshCheck();
        return "함정 조각을 지우고(줄 그어짐) 첫 조각 " + a[0] + " 을 놓아 두었어요.";
      },
      lock: draw,
      focus: function () { return bank.querySelector(".tile"); }
    };
  }
  function choiceList(q, area, opts, onPick) {
    var box = h("div", { class: "choices", role: "group", "aria-label": "선택지" }), sel = -1, btns = [];
    opts.forEach(function (o, i) {
      var b = h("button", { class: "choice", "aria-pressed": "false", "data-choice": String(i + 1), onclick: function () { if (q.done) return; sel = i; btns.forEach(function (x, j) { x.setAttribute("aria-pressed", j === i ? "true" : "false"); }); if (onPick) onPick(o); refreshCheck(); } },
        [h("span", { class: "k", "aria-hidden": "true", text: String(i + 1) }), h("span", null, words(o.text))]);
      btns.push(b); box.append(b);
    });
    area.append(box);
    return {
      sel: function () { return sel < 0 ? null : opts[sel]; },
      thin: function () {
        var wrong = opts.map(function (o, i) { return i; }).filter(function (i) { return !opts[i].ok; });
        var keep = wrong[Math.floor(Math.random() * wrong.length)], removed = 0;
        wrong.forEach(function (i) { if (i !== keep) { btns[i].classList.add("hide"); btns[i].disabled = true; removed++; if (sel === i) { sel = -1; btns[i].setAttribute("aria-pressed", "false"); } } });
        refreshCheck();
        return removed;
      },
      mark: function () { opts.forEach(function (o, i) { btns[i].disabled = true; if (o.ok) btns[i].classList.add("right"); else if (i === sel) btns[i].classList.add("wrong"); }); },
      first: function () { return btns[0]; }
    };
  }
  function uiMC(q, area) {
    var opts = shuffle(QZ.mcOptions(q.item)), cl = choiceList(q, area, opts);
    return {
      ready: function () { return !!cl.sel(); }, answer: function () { return cl.sel().text; }, choice: cl.sel,
      hint3: function () { var n = cl.thin(); return "오답 " + n + "개를 지웠어요. 남은 둘 중에서 골라 보세요."; },
      lock: cl.mark, focus: cl.first
    };
  }
  function uiBlank(q, area) {
    var b = QZ.blank(q.item), slotEl = h("span", { class: "blank", "aria-label": "빈칸", text: "?" });
    var sent = h("div", { class: "sentence", "aria-label": QZ.word(q.item) + " 문장" });
    b.tokens.forEach(function (w, i) { if (i) sent.append(" "); sent.append(i === b.idx ? slotEl : h("span", { class: "tk", text: w })); });
    area.append(sent);
    var cl = choiceList(q, area, shuffle(b.choices), function (o) { slotEl.textContent = o.text; slotEl.setAttribute("aria-label", "빈칸: " + o.text); });
    return {
      ready: function () { return !!cl.sel(); },
      answer: function () { var t = b.tokens.slice(); t[b.idx] = cl.sel().text; return t.join(" "); }, choice: cl.sel,
      hint3: function () { var n = cl.thin(); return n ? "오답 " + n + "개를 지웠어요." : "선택지가 둘뿐이라 지울 오답이 없어요. 4번째 힌트를 보세요."; },
      lock: cl.mark, focus: cl.first
    };
  }
  function uiTyped(q, area) {
    var inp = h("input", { class: "cmd", type: "text", id: "cmdInput", "aria-label": QZ.word(q.item) + " 입력", placeholder: q.item.kind === "conf" ? "적을 내용 입력" : "명령 입력", autocomplete: "off", autocapitalize: "none", autocorrect: "off", spellcheck: "false", enterkeyhint: "done" });
    inp.addEventListener("input", refreshCheck);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (!q.done && Q.impl.ready()) check(); else if (q.done) nextQ(); } });
    var keys = h("div", { class: "keys", "aria-label": "기호 입력 도우미" });
    ["-", "/", ":", "=", ".", "*", "|", ">", "[", "]", "{}", "\\;", "%", "~"].forEach(function (k) {
      keys.append(h("button", { type: "button", "aria-label": k + " 넣기", text: k, onclick: function () {
        var st = inp.selectionStart == null ? inp.value.length : inp.selectionStart, en = inp.selectionEnd == null ? st : inp.selectionEnd;
        inp.value = inp.value.slice(0, st) + k + inp.value.slice(en); inp.focus(); inp.setSelectionRange(st + k.length, st + k.length); refreshCheck();
      } }));
    });
    var gh = h("div", { class: "ghost", "aria-hidden": "true" }), gw = h("div", { class: "tgwrap" }, [gh, inp]);
    function drawGhost() {
      gh.textContent = "";
      if (!gw.classList.contains("on")) return;
      HD.ghost(inp.value, q.item.a).forEach(function (g) { gh.append(h("span", { class: "g-" + g.k, text: g.c })); });
      gh.scrollLeft = inp.scrollLeft;
    }
    inp.addEventListener("input", drawGhost);
    inp.addEventListener("scroll", function () { gh.scrollLeft = inp.scrollLeft; });
    area.append(gw, keys);
    return {
      ready: function () { return inp.value.trim().length > 0; }, answer: function () { return inp.value; },
      hint3: function () { return ""; },
      trace: function () { gw.classList.add("on"); drawGhost(); inp.focus(); },
      lock: function () { inp.readOnly = true; gw.classList.remove("on"); gh.textContent = ""; }, focus: function () { return inp; }
    };
  }
  function uiMatch(q, area) {
    var pairs = q.pairs, L = shuffle(pairs), R = shuffle(pairs), sel = null, matched = [];
    var wrap = h("div", { class: "match", style: "grid-template-rows: repeat(" + pairs.length + ", auto)" }), lc = h("div", { class: "col", role: "group", "aria-label": "명령과 옵션" }), rc = h("div", { class: "col", role: "group", "aria-label": "뜻" });
    var note = h("p", { class: "mnote", "aria-live": "polite" });
    wrap.append(lc, rc); area.append(wrap, note);
    var lb = L.map(function (p) { return h("button", { class: "mt mcmd", "aria-pressed": "false", onclick: function () { pick("L", p, this); } }, [p[0]]); });
    var rb = R.map(function (p) { return h("button", { class: "mt", "aria-pressed": "false", onclick: function () { pick("R", p, this); } }, [p[1]]); });
    lb.forEach(function (b) { lc.append(b); }); rb.forEach(function (b) { rc.append(b); });
    function clearSel() { lb.concat(rb).forEach(function (b) { b.setAttribute("aria-pressed", "false"); }); sel = null; }
    function done(p) {
      matched.push(p);
      lb[L.indexOf(p)].classList.add("ok"); lb[L.indexOf(p)].disabled = true;
      rb[R.indexOf(p)].classList.add("ok"); rb[R.indexOf(p)].disabled = true;
      if (matched.length === pairs.length) { q.done = true; setTimeout(function () { feedback(q.mm === 0, {}); }, 250); }
    }
    function pick(side, p, btn) {
      if (q.done || matched.indexOf(p) >= 0) return;
      if (!sel || sel.side === side) { clearSel(); sel = { side: side, p: p, btn: btn }; btn.setAttribute("aria-pressed", "true"); return; }
      var lp = side === "L" ? p : sel.p, rp = side === "R" ? p : sel.p;
      var other = sel.btn; clearSel();
      if (lp === rp) { note.textContent = ""; note.style.color = "var(--good)"; note.textContent = lp[0] + " = " + lp[1]; done(lp); }
      else {
        q.mm++;
        note.style.color = "var(--bad)";
        note.textContent = lp[0] + " 은(는) '" + lp[1] + "' 이에요. 다시 골라 보세요.";
        [btn, other].forEach(function (b) { b.classList.add("no"); setTimeout(function () { b.classList.remove("no"); }, 600); });
      }
    }
    return {
      ready: function () { return false; },
      hint3: function () { return autoPair(); },
      autoPair: autoPair,
      lock: function () {}, focus: function () { return lb[0]; }
    };
    function autoPair() {
      var left = pairs.filter(function (p) { return matched.indexOf(p) < 0; });
      if (!left.length) return "";
      var p = left[0]; clearSel(); done(p);
      return "짝 하나를 맞춰 두었어요: " + p[0] + " = " + p[1];
    }
  }

  /* ── 힌트 ── */
  function termHits(it) { return QZ.termHits(it, LBY[it.n].terms.concat(GLOSS)); }
  function useHint() {
    if (Q.done || Q.hints >= 4) return;
    Q.hints++;
    sess.hints++; saveSess(false);   /* 힌트를 보고 앱을 다시 열어도 '힌트 없이'로 치지 않게 */
    Sfx.play("hint");
    var lv = Q.hints, box = h("div", { class: "hint" });
    if (Q.kind === "match") {
      if (lv === 1) box.append(h("b", { text: "힌트 1 · 개념" }), sess.cfg.intro || "왼쪽 조각이 하는 일을 떠올려 보세요. 짝을 모르면 아래 사전 버튼을 눌러 봐도 돼요.");
      else { box.append(h("b", { text: "힌트 " + lv + " · 짝 공개" }), Q.impl.autoPair()); }
    } else {
      var it = Q.item;
      if (lv === 1) box.append(h("b", { text: "힌트 1 · 개념 단서" }), QZ.hint1(it));
      else if (Q.type === "typed") {
        if (lv === 2) box.append(h("b", { text: "힌트 2 · 첫 글자" }), h("p", null, [code(QZ.firstChar(it))]), h("p", { class: "sub", text: "다음 힌트를 보면 이 문제는 최대 3 XP 예요." }));
        else if (lv === 3) box.append(h("b", { text: "힌트 3 · 조각마다 앞 2글자" }), h("p", null, [code(QZ.chunk2(it))]), h("p", { class: "sub", text: "다음 힌트(따라 쓰기)를 보면 이 문제는 1 XP 예요. 하트는 줄지 않아요." }));
        else { box.append(h("b", { text: "힌트 4 · 따라 쓰기" }), h("p", { text: "입력칸에 정답이 흐리게 보여요. 따라 치면 진해지고, 틀린 글자는 빨갛게 보여요. 맞히면 1 XP, 오답 노트에 남아요." })); Q.impl.trace(); }
      } else if (lv === 2) {
        var h2 = QZ.hint2(it, LBY[it.n].terms.concat(GLOSS), Q.type === "assemble");
        box.append(h("b", { text: "힌트 2 · 첫 조각 엿보기" }), h("p", null, [code(h2.head)]));
        if (h2.means.length) { var ul2 = h("ul"); h2.means.forEach(function (m) { ul2.append(h("li", { text: m })); }); box.append(h("p", { text: "들어가는 조각의 뜻:" }), ul2); }
      } else if (lv === 3) {
        box.append(h("b", { text: "힌트 3 · 함정 지우기와 조각 뜻" }), h("p", { text: Q.impl.hint3() }));
        var hits = termHits(it), ul = h("ul");
        hits.forEach(function (t) { ul.append(h("li", null, [code(t[0]), " " + t[1]])); });
        if (hits.length) box.append(ul);
      } else {
        var sk = QZ.skeleton(it, Q.type === "assemble");
        box.append(h("b", { text: "힌트 4 · 정답 구조 (조각 " + sk.n + "개, _ 는 글자 수)" }), h("p", null, [code(sk.text)]));
      }
    }
    Q.ui.hintBox.append(box);
    renderFoot();
    box.scrollIntoView({ block: "nearest" });
    var hb = Q.ui.foot.querySelector(".hintbtn"); if (hb && !hb.disabled) hb.focus();
    if (Q.kind === "match" && Q.done) return;
  }

  /* ── 판정 ── */
  function check() {
    if (Q.done || !Q.impl.ready()) return;
    var it = Q.item, ans = Q.impl.answer(), ok, why = [];
    if (Q.type === "mc" || Q.type === "blank") {
      var c = Q.impl.choice(); ok = c.ok && RJ.judge(ans, it);
      if (!ok && c.why) why.push({ text: c.why });
    } else {
      ok = RJ.judge(ans, it);
      if (!ok) why = RJ.explain(ans, it);
      if (!ok && /examample/.test(ans)) why = [{ text: LBY[it.n].typo }];   /* 원문 그림의 오타를 그대로 쓴 경우 (v73) */
    }
    Q.done = true; attend();
    feedback(ok, { ans: ans, why: why });
  }
  function giveUp() {
    if (Q.done) return;
    Q.done = true; attend();
    feedback(false, { idk: true });
  }
  function feedback(ok, info) {
    var q = Q, it = q.item;
    if (q.impl.lock) q.impl.lock();
    var gain = 0;
    if (ok) {
      gain = QZ.qXp(baseXp(sess.cfg), q.hints, q.retry, q.type === "typed");
      sess.xp += gain; sess.solved++; sess.hintOk += q.hints;
      /* 직접 입력 도전: 맞힐 때마다 바로 XP (하루 상한), 힌트 2개 이하로 처음 맞히면 ♥+1 */
      if (sess.cfg.kind === "challenge") {
        var paid = revPay(gain), pop = paid ? "+" + paid + " XP" : "오늘 복습 XP 는 다 받았어요";
        addXp(paid); sess.paid += paid; sess.paidRaw += gain;
        if (!q.retry && q.hints <= 2 && S.hearts < MAXH) { S.hearts++; sess.hgain++; pop += " · ♥+1 (♥ " + S.hearts + ")"; }
        toast(pop);
      }
      if (!q.retry) sess.first++;
      /* 따라 쓰기(힌트 4)로 맞힌 문항은 오답 노트에 남김 */
      if (it && q.type === "typed" && q.hints >= 4) S.miss[it.id] = (S.miss[it.id] || 0) + 1;
      else if (it && S.miss[it.id] && sess.missed.indexOf(it) < 0) S.miss[it.id] = Math.max(0, S.miss[it.id] - 1);
    } else {
      sess.wrong++;
      /* 이번에 틀린 문항은 바로 다시 맞혀도 노트에 남김: 나중에 복습에서 맞히면 빠짐 (v75) */
      if (it && sess.missed.indexOf(it) < 0) { S.miss[it.id] = (S.miss[it.id] || 0) + 1; sess.missed.push(it); }
      if (sess.cfg.hearts && !info.idk && !(q.type === "typed" && q.hints >= 4)) {
        loseHeart();
        var hs = app.querySelector(".hearts");
        if (hs) { hs.textContent = "♥ " + S.hearts; hs.setAttribute("aria-label", "하트 " + S.hearts + "개"); }
      }
      var again = q.kind === "match" ? matchQ(q.terms) : { kind: "item", item: it, type: q.type };
      again.retry = true;
      sess.queue.push(again);
    }
    save();
    /* 답한 문항은 빼고 저장 (다시 열면 다음 문항부터). 하트가 다 떨어졌으면 세션을 지움 */
    if (sess.cfg.hearts && S.hearts <= 0) clearSess(); else saveSess(true);
    var fb = h("div", { class: "fb " + (ok ? "ok" : "no"), role: "alert" });
    fb.append(Mascot.el(ok ? "happy" : info.idk ? "cheer" : "sad", 46, "fbm" + (ok ? " hop" : "")));
    Sfx.play(ok ? "ok" : info.idk ? "hint" : "bad");
    if (!ok && !info.idk && sess.cfg.hearts && !(q.type === "typed" && q.hints >= 4)) Sfx.play("heart", 0.24);
    if (q.kind === "match") {
      fb.append(h("div", { class: "ttl", text: ok ? "모두 맞혔어요! +" + gain + " XP" : info.idk ? "짝을 확인해 볼까요" : "짝을 " + q.mm + "번 잘못 골랐어요" }));
      var ul = h("ul"); q.pairs.forEach(function (p) { ul.append(h("li", null, [code(p[0]), " — " + p[1]])); });
      fb.append(h("h4", { text: "정리" }), ul);
      if (!ok) fb.append(h("p", { text: sess.cfg.hearts ? "하트 1개가 줄었어요. 끝에 짝 맞추기가 한 번 더 나와요." : "끝에 짝 맞추기가 한 번 더 나와요." }));
    } else {
      fb.append(h("div", { class: "ttl", text: ok ? "정답이에요! +" + gain + " XP" + (q.hints ? " (힌트 " + q.hints + "번 사용)" : "") : info.idk ? "정답을 확인해 볼까요" : "아쉬워요, 정답은" }));
      fb.append(h("div", { class: "ans", "aria-label": "정답" }, words(it.a)));
      if (ok && RJ.norm(info.ans) !== RJ.norm(it.a)) fb.append(h("p", { text: "내 답도 같은 뜻이라 정답이에요. 위는 풀이 표기예요." }));
      if (!ok && info.why && info.why.length) {
        var wl = h("ul"); info.why.forEach(function (w) { wl.append(h("li", { text: w.text })); });
        fb.append(h("h4", { text: "왜 틀렸나요?" }), wl);
      }
      if (ok) fb.append(h("p", { text: it.tip }));
      else {
        /* 휴대폰 화면을 덮지 않게: 첫 화면은 정답·왜 틀렸나요·계속만, 긴 설명은 접어 둠 */
        fb.append(h("p", { class: "sub", text: info.idk ? "하트는 그대로, 끝에 다시 나와요." : (sess.cfg.hearts ? "♥ 1개 줄었어요. " : "") + "끝에 다시 나와요." }));
        var more = h("details", { class: "more" }, [h("summary", { text: "자세한 설명 보기" }),
          h("p", { text: "💡 " + it.tip }), h("p", { text: it.w })]);
        if (it.alt.length) more.append(h("p", { class: "sub", text: "이렇게 써도 정답: " + it.alt.slice(0, 3).join("  /  ") }));
        more.append(h("button", { class: "btn ghost", style: "margin:8px 0", text: "📝 문제 " + it.n + " 원문 보기", onclick: function () { showProblem(it.n); } }));
        more.append(h("details", null, [h("summary", { text: "문제 " + it.n + " 전체 답 순서 보기" }), guideCard(LBY[it.n])]));
        fb.append(more);
      }
    }
    var foot = q.ui.foot; foot.textContent = "";
    var next = h("button", { class: "btn primary", "data-primary": "1", id: "nextBtn", text: "계속", onclick: nextQ });
    foot.append(fb, next);
    next.focus({ preventScroll: true });
    /* 안내창이 고른 보기(없으면 정답 보기)를 가리면 그만큼 올림 (v73) */
    var pk = app.querySelector(".choice.wrong") || app.querySelector(".choice.right") || app.querySelector(".slot");   /* 조각 맞추기는 놓은 조각 줄 (v74) */
    if (pk) { var over = pk.getBoundingClientRect().bottom + 8 - foot.getBoundingClientRect().top; if (over > 0) window.scrollBy(0, over); }
  }
  function nextQ() {
    sess.queue.shift();
    if (sess.cfg.hearts && S.hearts <= 0) return heartsOut(false);
    showQ();
  }

  /* ───── 끝 화면 ───── */
  function finishSession() {
    var c = sess.cfg, acc = Math.round(sess.first / sess.total * 100), bonus = 0, msg = [], newItem = -1;
    if (c.mode === "lesson") {
      bonus = 10;
      var d = S.done[c.n] || { count: 0, best: 0 };
      var firstTime = !S.done[c.n];
      S.done[c.n] = { count: d.count + 1, best: Math.max(d.best, acc) };
      if (firstTime) { var i = ORDER.indexOf(c.n), nx = ORDER[i + 1]; if (nx) msg.push(isUnlocked(nx) ? "문제 " + nx + " 레슨이 열렸어요." : lessonGate(nx).gate >= 0 ? "유닛 " + (lessonGate(nx).gate + 1) + " 최종 평가를 통과하면 다음 유닛이 열려요." : ""); }
    } else if (c.mode === "unit") {
      if (!S.unitDone[c.unit]) newItem = c.unit;
      bonus = 15; S.unitDone[c.unit] = 1; msg.push("유닛 " + (c.unit + 1) + " 최종 평가 통과! 왕관 👑 이 생겼어요." + (UNITS[c.unit + 1] ? " 유닛 " + (c.unit + 2) + " 레슨이 열렸어요." : ""));
    } else {
      if (c.kind === "wrong") {
        if (S.hearts < MAXH) { var hb = S.hearts; S.hearts = QZ.heartsAfterReview(S.hearts, MAXH); msg.push("오답 복습을 마쳐서 하트가 " + (S.hearts - hb) + "개 찼어요 (♥ " + S.hearts + "/" + MAXH + ")."); }
        else msg.push("하트는 이미 가득이에요 (♥ " + MAXH + "/" + MAXH + ").");
      } else if (c.kind === "challenge") { if (sess.hgain) msg.push("힌트 2개 이하로 맞혀서 하트를 " + sess.hgain + "개 받았어요 (♥ " + S.hearts + "/" + MAXH + ")."); }
      else if (S.hearts < MAXH) msg.push("이 복습은 연습용이라 하트가 차지 않아요. 하트 +3 은 '오답 복습'에서 받아요.");
    }
    var newDay = newDayNow();
    var boxes = [], gets = [];   /* gets: 지금 저장하고 창은 조금 뒤에 차례로 */
    function put(kind, why) { gets.push({ b: AV.give(S.av, kind, KDay.wall()), why: why }); }
    if (c.mode === "unit") AV.examCheck(S.av, c.unit, AV.examClean(sess)).forEach(function (k) { put(k, k === "gold" ? "유닛 " + (c.unit + 1) + " 최종 평가 통과" : "최종 평가를 힌트 없이 다 맞혔어요"); });
    if (c.mode === "lesson" || c.mode === "unit") boxes = AV.lessonCheck(S.av, c.mode === "lesson" ? c.n : "u" + c.unit, c.mode === "lesson" ? sess.wrong : 99, day(0));
    else boxes = AV.reviewCheck(S.av, day(0));   /* 복습 종류는 아무거나. 끝까지 풀었을 때만 여기로 옴 */
    var WHY = { first: LESSONBOX, day1: c.mode === "unit" ? "오늘의 첫 평가" : "오늘의 첫 레슨", day: "오늘 레슨 3개", rev: "오늘의 복습" };
    boxes.forEach(function (w) { put("normal", WHY[w]); });
    if (newItem >= 0) { gearSpark = true; S.gearShow = ownedCount(); }
    var perfect = sess.wrong === 0 ? Bonus.PERFECT : 0, base = sess.xp + bonus + perfect;
    var sb = Bonus.streakXp(base, S.streak), total = base + sb;
    if (c.mode === "review") {
      /* 복습 탭 XP 는 하루 REVCAP 까지. 직접 입력 도전의 문항 XP 는 이미 바로 받음 */
      var want = total - sess.paidRaw, got = revPay(want);
      if (got < want || sess.paid < sess.paidRaw) msg.push("오늘 복습 XP 는 다 받았어요 (하루 " + REVCAP + " XP). 연습은 계속할 수 있어요.");
      addXp(got); total = sess.paid + got;
    } else addXp(total);
    if (c.kind === "challenge" || S.set.typing) S.hardXp = (S.hardXp || 0) + total;
    Sfx.play("fanfare");
    var badge = newDay ? Bonus.badgeFor(S.streak, S.badges) : 0; if (badge) S.badges[badge] = day(0);
    var chestNow = Bonus.chestReady(S.todayXp, S.chestDay, day(0));
    /* 보상은 창으로 띄우지 않고 결과 화면의 '받은 보상' 카드 하나에 (v76) */
    var goal = null;
    if (chestNow) { S.chestDay = day(0); goal = Bonus.chest(Math.random, S.hearts >= MAXH); if (goal.kind === "heart") S.hearts = Math.min(MAXH, S.hearts + 1); else addXp(goal.n); }
    if (attendBox) { gets.unshift(attendBox); attendBox = null; }
    save();
    clearSess();
    var s = screen();
    s.append(h("div", { class: "done-hero" }, [Mascot.el("happy", 128, "hop"),
      h("h1", { tabindex: "-1", text: (c.mode === "lesson" ? "레슨 완료!" : c.mode === "unit" ? "최종 평가 통과!" : "복습 완료!") }), h("p", { class: "sub", text: c.title })]));
    s.append(h("div", { class: "tiles3" }, [
      h("div", null, [h("b", { style: "color:var(--xp)", text: "+" + (total + (goal && goal.n && goal.kind === "xp" ? goal.n : 0)) }), h("span", { text: "XP 합계" })]),
      h("div", null, [h("b", { style: "color:var(--good)", text: acc + "%" }), h("span", { text: "한 번에 맞힘" })]),
      h("div", null, [h("b", { style: "color:var(--fire)", text: "🔥 " + S.streak }), h("span", { text: newDay ? "연속 학습일 +1" : "오늘 이미 학습" })])
    ]));
    var bl = h("ul", { class: "bonuslist", "aria-label": "받은 XP" }, [h("li", null, [h("span", { text: "문항 XP" }), h("b", { text: "+" + sess.xp })])]);
    if (bonus) bl.append(h("li", null, [h("span", { text: c.mode === "unit" ? "🏆 최종 평가 보너스" : "🏁 완료 보너스" }), h("b", { text: "+" + bonus })]));
    if (perfect) bl.append(h("li", { class: "hl" }, [h("span", { text: "⭐ 완벽 보너스 (한 번도 안 틀림)" }), h("b", { text: "+" + perfect })]));
    if (sb) bl.append(h("li", { class: "hl" }, [h("span", { text: "🔥 연속 보너스 (" + S.streak + "일, +" + Bonus.streakPct(S.streak) + "%)" }), h("b", { text: "+" + sb })]));
    else bl.append(h("li", { class: "sub" }, [h("span", { text: "🔥 연속 3일부터 연속 보너스 +10%" })]));
    var bc0 = h("div", { class: "card" }, [bl]); s.append(bc0);
    var rw = h("ul", { class: "rwlist" }), ng = newItem >= 0 ? Mascot.items[newItem] : null;
    function rwRow(pic, name, why) { rw.append(h("li", null, [h("span", { class: "rwpic", "aria-hidden": "true" }, [pic]), h("span", null, [h("b", { text: name }), h("small", { text: why })])])); }
    if (goal) rwRow(goal.kind === "heart" ? "❤️" : "⚡", goal.kind === "heart" ? "하트 +1" : "보너스 +" + goal.n + " XP", "오늘 목표 " + Bonus.GOAL + " XP 달성");
    if (badge) rwRow("🏅", "연속 " + badge + "일 배지 · " + BADGE_NAME[badge], badge === 7 || badge === 14 ? "연속 보호권 1개도 받았어요" : "장비 탭 배지 모음에 있어요");
    if (ng) rwRow(Mascot.icon(ng.id, 40), ng.name, "새 장비");
    gets.forEach(function (x) { rwRow(boxIcon(x.b.k, 40), AV.BOXES[x.b.k].name, x.why || ""); });
    if (rw.children.length) {
      var rc = h("div", { class: "card rwcard" }, [h("h3", { text: "🎁 받은 보상" }), rw]);
      if (gets.length) {
        var ob = h("button", { class: "btn ghost", text: gets.length > 1 ? "상자 " + gets.length + "개 전부 열기" : "상자 열기", onclick: function () {
          var bs = gets.map(function (x) { return x.b; }).filter(function (b) { return S.av.boxes.indexOf(b) >= 0; });
          function after() { if (gets.some(function (x) { return S.av.boxes.indexOf(x.b) >= 0; })) return; ob.disabled = true; ob.textContent = "모두 열었어요 ✓"; }
          if (bs.length > 1) openAll(bs, after); else if (bs.length) { openBox(S.av.boxes.indexOf(bs[0])); afterBoxOv = after; }
        } });
        rc.append(ob, h("p", { class: "sub", text: "나중에 장비 탭에서 열어도 돼요." })); setTimeout(BoxFx.warm, 500);
      }
      bc0.before(rc);   /* 보상이 먼저 보이게 */
    }
    if (c.mode === "unit" && hardUnlocked() && newItem < 0) {
      var hb2 = Boss.of(c.unit), hx = Boss.state(S, c.unit, UNITS[c.unit].ls);
      s.append(h("div", { class: "card" }, [h("h3", { text: "🔥 하드 보스 · " + hb2.name }),
        h("p", { text: hx.st === "beaten" ? "이미 물리친 보스예요. 다시 도전할 수 있어요." : hx.st === "ready" ? "이 유닛의 보스에게 도전할 수 있어요." : hx.open ? "하드 문제 " + hx.left + "개를 더 깨면 도전할 수 있어요." : "유닛 " + c.unit + " 보스를 먼저 물리치면 열려요." }),
        h("button", { class: "btn ghost", text: hx.st === "shadow" ? "하드 지도로" : "보스에게 가기", onclick: function () { S.set.hardMap = true; S.set.hardTried = true; save(); lastBoss = c.unit; if (hx.st === "shadow") home(); else bossIntro(c.unit); } })]));
    }
    var hn = QZ.hintNote(sess.hints, sess.hintOk); if (hn) msg.push(hn);
    if (c.mode === "unit" && !AV.gotExamBox(S.av, "hidden", c.unit)) s.append(h("p", { class: "card xmiss" }, [boxIcon("hidden", 36), h("span", { text: "힌트 없이 다 맞히면 히든 상자" })]));
    msg.filter(Boolean).forEach(function (m) { s.append(h("p", { class: "card", text: m })); });
    if (sess.missed.length) {
      var ol = h("ol", { class: "steps" });
      sess.missed.forEach(function (it) { ol.append(h("li", null, [it.q, code(it.a)])); });
      s.append(h("div", { class: "card" }, [h("h3", { text: "틀린 문항 다시 보기" }), ol, h("p", { class: "sub", style: "margin-top:8px", text: "복습 탭의 '오답 복습'에서 다시 풀 수 있어요." })]));
    }
    var again = c.mode === "lesson" ? function () { startLesson(c.n); } : c.mode === "unit" ? function () { startUnit(c.unit); } : c.kind === "one" ? reviewHome : function () { startReview(c.kind); };
    s.append(h("div", { class: "qfoot" }, [ng ? null : h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "한 번 더", onclick: again })]),
      h("button", { class: "btn primary", "data-primary": "1", text: "계속", onclick: ng ? function () { itemGet(newItem); } : home })]));   /* 새 장비를 얻었으면 장비 창 하나를 거쳐 지도로 */
    sess = null;
    s.querySelector("h1").focus();
    pushScore();
  }
  /* ═════ 하드 모드 (v19): 하드 전용 문제 은행(HB)에서 무작위 3~5문제. 단계 안내 없음.
     시나리오·장애 해결·속도전은 가짜 시스템(SIM) 상태로, 설정 파일은 칸별로 채점 ═════ */
  var HS = null;
  var HTYPE_XP = { scenario: 40, config: 30, trouble: 40, speed: 30 };
  var HREAD = /^(cat|ls|ll|grep|head|tail|less|more|lsblk|blkid|df|findmnt|free|id|getent|ip|vgs|pvs|lvs|vgdisplay|lvdisplay|pvdisplay|getenforce|getsebool|chronyc|ps|pgrep|top|journalctl|which|rpm|hostname|pwd|whoami|date|wc|sort|tar t|tar -t|cd)\b|^systemctl( --user)? (status|is-|list)|^(tuned-adm (active|recommend|list))|^nmcli (con|connection) show|^swapon --show|^passwd -S|^chage -l|^crontab -l|^firewall-cmd --(list|get|query|state)|^semanage \w+ -l|^podman (ps|images)|^loginctl show|^mount -a$|^mount$|^timedatectl( status)?$/;
  /* 하드 모드 (v19): 모든 유닛의 최종 평가를 통과한 뒤 열림. 이미 하드를 한 번이라도 푼 저장은 잠그지 않음 */
  var HARD_LOCK_MSG = "기본 모드를 모두 끝내면 하드 모드가 열려요";
  function hardUnlocked() { return allUnits() || Object.keys(S.hardDone || {}).length > 0 || Object.keys(S.hardNote || {}).length > 0; }
  /* v53: 하드는 앞 유닛 보스를 물리쳐야 열림. 이미 푼 하드 문제는 계속 열림 */
  function unitOf(n) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i].ls.indexOf(n) >= 0) return i; return 0; }
  function hardOpen(n) { return hardUnlocked() && !!S.done[n] && (Boss.unitOpen(S, unitOf(n)) || !!S.hardDone[n]); }
  function hardShutMsg(n) { return S.done[n] ? "유닛 " + unitOf(n) + " 보스를 물리치면 열려요" : "쉬운 모드로 이 레슨을 끝내면 하드 모드가 열려요"; }
  function startHard(n) {
    if (!hardUnlocked()) { toast(HARD_LOCK_MSG); return; }
    if (!hardOpen(n)) { toast(hardShutMsg(n)); return; }
    var seed = (Date.now() ^ Math.imul(n, 2654435761) ^ Math.floor(Math.random() * 1e9)) >>> 0;
    lastHard = n;
    HS = { n: n, set: HB.pickSet(n, seed), i: 0, res: [], xp: 0, wrong: 0, ghost: false };
    hardBegin();
  }
  function touchDev() { try { return matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 0 && window.innerWidth <= 600); } catch (e) { return false; } }
  function hardBegin() {
    var x = HS.set[HS.i];
    if (x.type === "speed" && !x.time0) { x.time0 = x.time; x.time = HB.speedTime(x, touchDev()); }   /* 휴대폰에서는 시간을 넉넉히 (v70) */
    if (HS.boss != null && HS.boss < LASTB && !HS.re) { S.bossQ = S.bossQ || {}; if (!S.bossQ[x.id]) { S.bossQ[x.id] = 1; save(); } }   /* 대마왕전에서 뺄 문제 (v71) */
    HS.p = { st: x.type === "config" ? null : HB.start(x), buf: [], log: [], blocks: [], wait: [], hint: 0, miss: 0, cnt: 0, good: 0, met: 0, left: x.time || 0, over: false };
    if (x.type === "config") {
      HS.p.log.push({ o: (/^(crontab|visudo)/.test(x.file) ? x.file : "vi " + x.file), dim: 1 });
      if (x.pre && x.pre.length) HS.p.log.push({ o: x.pre.join("\n") });
    } else HS.p.met = hardMet(x, HS.p.st);
    hardScreen();
  }
  function hardMet(x, st) { return HB.goalsMet(x, st).filter(function (g, i) { return g && !x.goals[i].final; }).length; }
  function hardCauses(x) { return x.goals.filter(function (g) { return !g.final; }).length; }
  function hardStopTimer() { if (HS && HS.tm) { clearInterval(HS.tm); HS.tm = null; } }
  function hardQuit() {
    var bs = HS && HS.boss != null;
    modal(bs ? "보스전을 그만둘까요?" : "하드 모드를 그만둘까요?", [h("p", { text: bs ? "이번 도전은 저장되지 않아요. 다시 도전하면 새 문제가 나와요." : "이번 세트는 저장되지 않아요. 다시 시작하면 새 문제가 나와요." })],
      [{ text: "계속 풀기", cls: "primary", fn: function () { var i = document.getElementById("hardIn"); if (i) i.focus(); } }, { text: "그만두기", cls: "ghost", fn: function () { var n = HS ? HS.n : ORDER[0]; hardStopTimer(); HS = null; try { Bgm.battle(null); } catch (e) {} if (bs) home(); else lessonIntro(n); } }]);
  }
  function fmtT(sec) { sec = Math.max(0, sec | 0); return Math.floor(sec / 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60); }
  /* 정답 대사가 뜬 동안 치던 글자가 다음 문제로 넘어가지 않게 (v76): 하드 문제에서 마지막으로 글자를 친 때를 기억.
     글자를 치다가 누른 Enter 는 [다음] 단추도 누르지 않음 */
  var lastKey = 0;
  document.addEventListener("keydown", function (e) {
    if (!HS) return;
    var now = Date.now(), tg = e.target;
    if (e.key === "Enter" && tg && tg.id === "runBtn" && (e.repeat || now - lastKey < 600)) { e.preventDefault(); e.stopPropagation(); lastKey = now; return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "Enter" ? tg && tg.id === "hardIn" : e.key === "Backspace" || e.key === "Unidentified" || String(e.key).length === 1)) lastKey = now;
  }, true);
  function hardScreen() {
    var boss = HS.boss != null, bossInfo = boss ? Boss.of(HS.boss, HS.re) : null, x = HS.set[HS.i], P = HS.p, s = boss ? bossScreen() : screen("hard"), cfg = x.type === "config";
    /* 보스전은 맞힌 문제 수(= 깎은 보스 HP)로만 셈: 못 푼 문제 대신 다른 문제가 나와도 분모는 그대로 (v66) */
    var N = boss ? bossInfo.rule.q : HS.set.length, at = boss ? HS.hits : HS.i;
    var timeEl = x.type === "speed" ? h("span", { class: "htime", id: "htime", "aria-label": "남은 시간", text: "⏱ " + fmtT(P.left) }) : null;
    s.append(h("div", { class: "qtop" }, [
      h("button", { class: "iconbtn", "aria-label": "하드 모드 그만두기", onclick: hardQuit, text: "✕" }),
      h("div", { class: "bar hardbar", role: "progressbar", "aria-label": "문제 " + (at + 1) + " / " + N, "aria-valuemin": "0", "aria-valuemax": String(N), "aria-valuenow": String(at) }, [h("i", { style: "width:" + Math.round(at / N * 100) + "%" })]),
      h("span", { class: "hcount", text: (at + 1) + " / " + N }), timeEl]));
    var say = null, bq = null;
    if (boss) { s.classList.add("battle"); s.append(arena(bossInfo)); bossBar(s, bossInfo, x); say = h("div", { class: "bsay", id: "bsay", role: "status", "aria-live": "polite" }); s.append(say); }
    s.append(h("div", { class: "htag t-" + x.type, text: x.tag }));
    s.append(h("h2", { class: "htitle", tabindex: "-1", text: x.title }));
    s.append(h("p", { class: "hsub", text: cfg ? x.file + " 에 들어갈 줄을 통째로 쓰세요" : x.type === "speed" ? x.time + "초 안에, 보기 없이 전부 쓰세요" : x.sub }));
    var cond = h("ul", { class: "card hcond" });
    x.cond.forEach(function (c) { cond.append(h("li", null, [c + " ", h("span", { class: "cdone" })])); });
    s.append(cond);
    /* 가짜 터미널 */
    var term = h("div", { class: "tty", "aria-label": cfg ? "설정 파일 편집기" : "연습 터미널" }), logEl = h("div", { class: "tlog", "aria-live": "polite" });
    term.append(logEl);
    P.log.forEach(function (e) { e.el = logLine(e); logEl.append(e.el); });
    var row = h("div", { class: "tin" + (cfg ? " conf" : "") }), pr = h("span", { class: "tprompt" });
    var gl = h("div", { class: "ghost", "aria-hidden": "true" });
    var inp = h("input", { type: "text", class: "tinput", id: "hardIn", "aria-label": cfg ? "설정 줄 입력" : "명령 입력", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "send", inputmode: "text" });
    var gw = h("div", { class: "gwrap" }, [gl, inp]);
    row.append(pr, gw);
    term.append(row);
    s.append(term);
    var meta = h("div", { class: "hmeta" }, [h("span", { text: x.type === "scenario" ? "단계 안내 없음 · 순서 자유" : cfg ? "빈칸 없음 · 한 줄 전체 · 칸마다 채점" : x.type === "trouble" ? "원인 " + hardCauses(x) + "개 숨어 있음" : "옵션까지 정확히" }), h("span", { id: "hmeta" })]);
    s.append(meta);
    var hintBox = h("div", { class: "hints hhints", "aria-live": "polite" });
    s.append(hintBox);
    var foot = h("div", { class: "qfoot" });
    s.append(foot);

    function setPrompt() { pr.textContent = cfg ? "✎ ›" : SIM.prompt(P.st); row.classList.toggle("conf", cfg || !!P.st.ed); }
    /* 조건 줄마다 맞는 순간 ✓, 한 줄에 항목이 여럿이면 1/2 처럼 (v72). 통과하면 모두 ✓ */
    function lineNow() { return cfg ? null : HB.lines(x, HB.goalsMet(x, P.st)); }
    function drawCond(all) {
      var L = lineNow(); if (!L) return;
      cond.querySelectorAll("li").forEach(function (li, i) {
        var l = L[i], ok = all || (l.all > 0 && l.n === l.all), t = ok ? "✓" : l.n ? l.n + "/" + l.all : "", e = li.lastChild;
        li.classList.toggle("ok", ok); if (e.textContent !== t) { e.textContent = t; e.setAttribute("aria-label", ok ? "완료" : t ? l.all + "가지 중 " + l.n + "가지 완료" : ""); }
      });
    }
    function drawMeta() {
      drawCond(P.won);
      var fix = !cfg && !P.won && HB.hurt(P.st).length ? " · fstab 복구 남음" : "";
      var m = document.getElementById("hmeta"); if (!m) return;
      var L = lineNow(), LN = L && L.filter(function (l) { return l.all; });
      m.textContent = x.type === "scenario" ? "입력한 명령 " + P.cnt + " · 조건 " + (P.won ? LN.length : LN.filter(function (l) { return l.n === l.all; }).length) + "/" + LN.length + fix
        : x.type === "trouble" ? "찾은 원인 " + P.met + "/" + hardCauses(x) + (P.won ? " · 해결!" : fix ? fix : P.met === hardCauses(x) && !P.over ? " · 마무리 남음" : "")
        : x.type === "speed" ? "남은 줄 " + (hardCauses(x) - P.met) + fix
        : "쓴 줄 " + P.buf.length + " / " + x.expect.length;
    }
    function drawHints() {
      hintBox.textContent = "";
      var k = P.hint;
      if (k >= 1) hintBox.append(h("div", { class: "hint" }, [h("b", { text: "💡1 단서" }), h("p", { text: x.hint })]));
      if (k >= 2) hintBox.append(h("div", { class: "hint" }, [h("b", { text: "💡2 첫 글자" }), h("pre", { class: "hskel" }, [x.model.map(function (m) { return QZ.firstChar({ a: m }); }).join("\n")]), k === 2 ? h("p", { class: "sub", text: "다음 힌트를 보면 이 문제는 최대 10 XP 예요." }) : null]));
      if (k >= 3) hintBox.append(h("div", { class: "hint" }, [h("b", { text: "💡3 조각마다 앞 2글자" }), h("pre", { class: "hskel" }, [x.model.map(function (m) { return QZ.chunk2({ a: m }); }).join("\n")]), k === 3 ? h("p", { class: "sub", text: "다음 힌트(따라 쓰기)를 보면 이 문제는 3 XP 이고 오답 노트에 남아요." }) : null]));
      if (k >= 4) hintBox.append(h("div", { class: "hint" }, [h("b", { text: "💡4 따라 쓰기" }), h("p", { text: "입력칸에 다음 줄이 흐리게 겹쳐 보여요. 따라 치면 진해지고, 틀린 글자는 빨갛게 보여요." })]));
    }
    function ghostAns() { return cfg ? x.model[Math.min(P.buf.length, x.model.length - 1)] : x.model[Math.min(P.good, x.model.length - 1)]; }
    function drawGhost() {
      var on = P.hint >= 4 && !P.over;
      gw.classList.toggle("on", on);
      gl.textContent = "";
      if (!on) return;
      HD.ghost(inp.value, ghostAns()).forEach(function (g) { gl.append(h("span", { class: "g-" + g.k, text: g.c })); });
      gl.scrollLeft = inp.scrollLeft;
    }
    inp.addEventListener("input", drawGhost);
    inp.addEventListener("scroll", function () { gl.scrollLeft = inp.scrollLeft; });
    /* 새 문제가 뜨고 0.5초, 그리고 앞에서부터 이어 치던 손이 0.4초 멈출 때까지는 입력을 버림 (v76) */
    var born = Date.now(), gate = true, gt = setInterval(function () {
      var n = Date.now(); if (document.contains(s) && (n - born < 500 || n - lastKey < 400)) return;
      clearInterval(gt); gate = false; inp.value = ""; inp.placeholder = ""; drawGhost();
    }, 50);
    function toss() { lastKey = Date.now(); inp.value = ""; inp.placeholder = "문제를 먼저 읽어 보세요"; drawGhost(); }
    inp.addEventListener("beforeinput", function (e) { if (gate) { if (e.cancelable) e.preventDefault(); toss(); } });
    inp.addEventListener("input", function () { if (gate) toss(); });
    inp.addEventListener("keydown", function (e) { if (gate && e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); toss(); } });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    function push(e) { P.log.push(e); e.el = logLine(e); logEl.append(e.el); logEl.scrollTop = logEl.scrollHeight; return e; }
    function redo(e) { var n = logLine(e); if (e.el && e.el.parentNode) e.el.replaceWith(n); e.el = n; }
    function drop(e) { P.log.splice(P.log.indexOf(e), 1); if (e.el) e.el.remove(); }
    /* 원인이 풀리면, 앞에서 '반영됨'이던 명령 중 정말 도운 것에도 ✓ (v73). 안내 글은 조건을 실제로 맞춘 이번 명령 아래에만 (v74) */
    function credit(now) {
      var n0 = P.wait.length;
      P.wait = P.wait.filter(function (w) {
        if (w.k === P.blocks.length - 1 || !HB.helped(x, P.blocks, w.k, now)) return true;
        w.line.ok = 1; redo(w.line); drop(w.memo); return false;
      });
      if (P.wait.length < n0) push({ o: "✓ 이제 적용됐어요", dim: 1, good: 1 });
    }

    function run() {
      if (P.over) return;
      var v = inp.value.replace(/\s+$/, ""); if (!v.trim()) return;
      inp.value = "";
      if (cfg) {
        if (/^:(wq|x)!?$|^ZZ$/.test(v.trim())) return saveCfg();
        if (/^:q!$/.test(v.trim())) { P.buf = []; P.log.forEach(function (e) { e.buf = 0; }); push({ o: "(쓴 줄을 모두 버렸어요)", dim: 1 }); drawMeta(); drawGhost(); return; }
        P.log.filter(function (e) { return e.none; }).forEach(drop);   /* 줄을 쓰면 '아직 쓴 줄이 없어요'는 지움 (v73) */
        /* 키가 같은 줄(server, 마운트 지점 등)을 다시 쓰면 앞의 줄을 바꿈 (v74) */
        var key = SIM.lineKey(x.file, v, P.st), at = key ? P.buf.findIndex(function (b) { return SIM.lineKey(x.file, b, P.st) === key; }) : -1;
        if (at >= 0) { var le = P.log.filter(function (e) { return e.buf; })[at]; P.buf[at] = v; le.c = v; redo(le); }   /* 원래 자리에서 (v75) */
        else { P.buf.push(v); push({ p: "✎", c: v, buf: 1 }); }
        drawMeta(); drawGhost(); return;
      }
      attend();
      var p0 = SIM.prompt(P.st), ed = !!P.st.ed, g0 = HB.goalsMet(x, P.st), hurt0 = HB.hurt(P.st).length, sig0 = HB.sig(P.st), r = HB.exec(x, P.st, v), g1 = HB.goalsMet(x, P.st);
      if (!ed) { P.cnt++; P.blocks.push([]); }
      P.blocks[P.blocks.length - 1].push(v);
      var met = hardMet(x, P.st), up = g1.some(function (g, i) { return g && !g0[i]; }), readonly = HREAD.test(v.trim()) || (x.diag || []).indexOf(v.trim()) >= 0;
      var bad = r.err && !r.soft && !readonly;   /* soft: 연습 터미널이 못 하는 문법은 안내만 (v70) */
      if (!r.err && !ed) P.good++;
      var hurt = r.warn && HB.hurt(P.st).length;   /* 다른 fstab 줄을 망가뜨린 명령에는 ✓ 를 안 붙임 (v73) */
      var healed = hurt0 && !P.st.ed && HB.hurt(P.st).length < hurt0;   /* 망가진 fstab 줄을 되돌린 명령에도 ✓ (v74) */
      var line = push({ p: p0, c: v, ok: healed || up && !hurt ? 1 : 0, bad: bad ? 1 : 0 });
      if (r.out) push({ o: r.out, err: bad ? 1 : 0, dim: r.soft ? 1 : 0 });
      /* 조건이 그대로인 입력에도 반응을 보여 줌: 상태가 바뀌었는지로만 정함 (HB.note, v72) */
      var memo = HB.note(x, P.st, v, r, g0, g1, HB.sig(P.st) !== sig0);
      if (healed) push({ o: HB.hurt(P.st).length ? "✓ fstab 줄을 되돌렸어요 · 아직 남은 줄이 있어요" : "✓ fstab 줄을 되돌렸어요", dim: 1, good: 1 });
      else if (memo) { memo = push({ o: memo, dim: 1 }); if (/^(반영됨|유닛 파일을)/.test(memo.o)) P.wait.push({ k: P.blocks.length - 1, line: line, memo: memo }); }
      if (up) credit(g1.map(function (g, i) { return g && !g0[i] ? i : -1; }).filter(function (i) { return i >= 0; }));
      if (r.warn) push({ o: r.warn, warn: 1 });
      P.met = met;
      setPrompt(); drawMeta(); drawGhost();   /* 하트를 다 잃게 한 명령도 셈 (v73) */
      if (bad) { P.miss++; Sfx.play("bad"); P.last = { c: p0 + " " + v, o: String(r.out || "").split("\n").slice(0, 2).join("\n") }; if (bossHit()) return; }
      if (HB.solved(x, P.st)) return pass();
      if (up) Sfx.play("ok");
      inp.focus(); follow();
    }
    function saveCfg() {
      if (!P.buf.length) { if (!P.log.some(function (e) { return e.none; })) push({ o: "(아직 쓴 줄이 없어요)", dim: 1, none: 1 }); return; }
      attend();
      var j = HB.judgeConfig(x, P.buf);
      push({ p: "✎", c: ":wq" });
      if (j.ok) return pass();
      P.miss++; Sfx.play("bad");
      P.last = { c: P.buf.join("\n"), o: j.rows.filter(function (w) { return !w.ok; }).map(function (w) { return w.got ? (P.buf.length > 1 ? P.buf.findIndex(function (b) { return b.trim() === w.got; }) + 1 + "번째 줄 · " : "") + rowWhy(w).why : "빠진 줄이 있어요"; }).concat(j.extra.map(function (l) { return "필요 없는 줄: " + l; })).join("\n") };
      if (bossHit()) return;
      j.rows.forEach(function (rw) { if (!rw.ok) push({ cfg: rw }); });
      j.extra.forEach(function (l) { push({ o: "✗ 필요 없는 줄: " + l, err: 1 }); });
      push({ o: "빨간 칸을 고쳐서 처음부터 다시 쓰세요.", dim: 1 });
      P.buf = []; P.log.forEach(function (e) { e.buf = 0; }); drawMeta(); drawGhost(); inp.focus(); follow();
    }
    /* 결과가 나올 때마다 터미널 맨 아래와 입력 줄이 아래 버튼(또는 키보드)에 가리지 않게 (v71) */
    function follow() {
      function go() {
        if (!HS || HS.p !== P || P.over) return;
        logEl.scrollTop = logEl.scrollHeight;
        var vv = window.visualViewport, bot = Math.min(foot.getBoundingClientRect().top, vv ? vv.offsetTop + vv.height : window.innerHeight), over = term.getBoundingClientRect().bottom + 8 - bot;
        if (over > 0) window.scrollBy(0, over);
      }
      go(); setTimeout(go, 80);
    }
    function award() {
      var base = HTYPE_XP[x.type], k = P.hint;
      var xp = k >= 4 ? 3 : k >= 3 ? Math.min(10, Math.round(base * 0.4)) : Math.round(base * (1 - 0.2 * k));
      if (P.miss) xp = Math.round(xp * 0.75);
      var bonus = x.type === "speed" ? Math.round(P.left * (x.time0 || x.time) / x.time / 3) : 0;   /* 늘어난 시간만큼 보너스가 커지지 않게 */
      return { xp: xp, bonus: bonus };
    }
    function pass() {
      P.over = P.won = true; hardStopTimer(); drawMeta();
      var a = award();
      if (P.hint >= 4) HS.ghost = true;
      HS.wrong += P.miss; HS.xp += a.xp + a.bonus;
      HS.res.push({ id: x.id, title: x.title, type: x.type, tag: x.tag, ok: true, miss: P.miss, hint: P.hint, xp: a.xp, bonus: a.bonus });
      Sfx.play("ok");
      endBox(true, "통과! +" + (a.xp + a.bonus) + " XP" + (a.bonus ? " (남은 시간 보너스 +" + a.bonus + ")" : ""));
    }
    /* 보스전 (v53): 틀린 입력·포기·시간 초과마다 하트 하나. 다 잃으면 바로 끝 */
    function drawHearts() {
      if (!boss) return;
      s.querySelectorAll(".hhearts").forEach(function (e) {   /* 무대와 위쪽 띠 둘 다 */
        e.textContent = ""; for (var k = 0; k < bossInfo.rule.hearts; k++) e.append(h("i", { class: k < HS.hearts ? "on" : "", text: k < HS.hearts ? "❤️" : "🤍" }));
        e.setAttribute("aria-label", "남은 하트 " + HS.hearts + "개"); e.classList.toggle("low", HS.hearts <= 1);
      });
    }
    /* 틀린 입력마다: 보스의 반격 (화면 흔들림) + 하트 하나. 다 잃으면 바로 끝 */
    function bossHit() {
      if (!boss) return false;
      lose(P.last);
      HS.hearts = Math.max(0, HS.hearts - 1); drawHearts(); fxArena("hurt");
      if (HS.hearts > 0) { sayNow(Boss.say("hurt", bossInfo)); return false; }
      fail("하트를 모두 잃었어요", true); return true;
    }
    /* 하트를 잃게 한 입력을 모아 결과 화면에서 보여 줌 (v75) */
    function lose(o) { HS.lost = HS.lost || []; HS.lost.push({ i: HS.i, title: x.title, model: x.model, c: o.c, o: o.o }); }
    function fail(why, noHeart) {
      if (boss && !noHeart) { lose({ c: "", o: why.split(".")[0] }); HS.hearts = Math.max(0, HS.hearts - 1); drawHearts(); fxArena("hurt"); }
      P.over = true; hardStopTimer();
      HS.wrong += P.miss + 1; if (P.hint >= 4) HS.ghost = true;
      HS.res.push({ id: x.id, title: x.title, type: x.type, tag: x.tag, ok: false, miss: P.miss + 1, hint: P.hint, xp: 0, bonus: 0, model: x.model });
      Sfx.play("bad");
      endBox(false, why);
    }
    HS.fail = fail;
    function endBox(ok, msg) {
      inp.disabled = true; gw.classList.remove("on");
      if (boss) return bossTurnEnd(ok);
      var box = h("div", { class: "card hend " + (ok ? "ok" : "bad"), role: "status" }, [h("h3", { text: ok ? "✓ " + msg : "✗ " + msg })]);
      if (!ok) box.append(h("p", { class: "sub", text: "모범 답안 (같은 뜻이면 다른 순서·옵션도 정답이에요)" }), h("pre", { class: "hmodel" }, [x.model.join("\n")]));
      hintBox.before(box);
      foot.textContent = "";
      var last = HS.i >= HS.set.length - 1 || (boss && HS.hearts <= 0);
      foot.append(h("button", { class: "btn primary", "data-primary": "1", id: "runBtn", text: last ? "결과 보기 ›" : "다음 문제 ›", onclick: function () { if (last) { if (boss) bossFinish(); else hardFinish(); } else { HS.i++; hardBegin(); } } }));
      foot.querySelector("button").focus();
      box.scrollIntoView({ block: "center" });
    }
    function renderFoot() {
      foot.textContent = "";
      var k = P.hint;
      var hb = boss ? h("button", { class: "btn ghost small hintbtn", "aria-label": HS.hints > 0 ? "힌트 보기. 이 보스전에서 " + HS.hints + "번 남았어요" : "이 보스전에서는 힌트를 쓸 수 없어요", disabled: HS.hints <= 0 || k >= 4 ? true : null, onclick: function () {
        if (HS.hints <= 0) return; HS.hints--; P.hint = Math.min(4, P.hint + 1); drawHints(); drawGhost(); renderFoot(); inp.focus();
      } }, ["💡 " + HS.hints]) : h("button", { class: "btn ghost small hintbtn", "aria-label": "힌트 보기 (" + k + "/4 사용). XP 가 줄고, 4단계(따라 쓰기)를 쓰면 오답 노트에 남아요", disabled: k >= 4 ? true : null, onclick: function () {
        P.hint = Math.min(4, P.hint + 1); drawHints(); drawGhost(); renderFoot(); inp.focus();
      } }, ["💡 " + k + "/4"]);
      var give = h("button", { class: "btn ghost small", "aria-label": "포기하고 모범 답안 보기 (오답 노트에 남아요)", text: "답 보기", onclick: function () { fail("포기했어요. 오답 노트에 남겨요"); } });
      var row2 = [hb, give];
      if (cfg) row2.push(h("button", { class: "btn ghost small", "aria-label": "마지막에 쓴 줄 지우기", text: "줄 지우기", onclick: function () { if (P.buf.length) { P.buf.pop(); drop(P.log.filter(function (e) { return e.buf; }).pop()); drawMeta(); drawGhost(); } inp.focus(); } }));
      foot.append(h("div", { class: "row" }, row2), h("button", { class: "btn primary", id: "runBtn", text: cfg ? "저장 :wq" : "실행 ⏎", onclick: function () {
        if (cfg) { var wq = /^(:(wq|x)!?|ZZ)$/.test(inp.value.trim()); if (inp.value.trim()) run(); if (!wq && !P.over) saveCfg(); } else run();   /* 칸에 :wq 를 쓰고 눌러도 한 번만 저장 (v76) */
        if (!P.over) inp.focus();
      } }));
      /* 누르는 동안 입력칸이 포커스를 잃지 않게: 휴대폰 자판이 내려가며 단추가 움직여서 첫 누름이 빗나가지 않게 (v76) */
      foot.querySelectorAll("button").forEach(function (b) { b.addEventListener("mousedown", function (e) { e.preventDefault(); }); });
    }
    /* ───── 대결 화면 (v54): 문제 1개 = 1턴. 대화 상자는 한 글자씩, 저절로 넘어감 (누르면 바로) ───── */
    function foeSay(k) { return { t: bossInfo.name + ": \"" + bossInfo[k] + "\"", vo: bossInfo.vr + "-" + k, say: [[bossInfo.role, bossInfo[k]]] }; }   /* 보스의 말 + 목소리 */
    function bossTurnEnd(ok) {
      var lead = chName(chNow()), lines;
      if (ok) {
        HS.hits = (HS.hits || 0) + 1; drawHp(); fxArena("hit");
        lines = [Boss.say("hit", bossInfo, lead, HS.hits - 1)];
        if (HS.hits >= bossInfo.rule.q) {   /* 이긴 순간의 마지막 대사는 누를 때까지 기다림 (대마왕은 유언도, v71) */
          var fw = foeSay("win"); fw.wait = bossInfo.last; fxArena("down");
          lines.push(fw, { t: Boss.say("win", bossInfo), vo: bossInfo.vd, say: [["N", Boss.say("win", bossInfo)]], wait: true });
        }
      } else if (HS.hearts <= 0) { fxArena("lose"); lines = [foeSay("lose")]; }   /* 모범 답안과 "하트를 모두 잃었다"는 결과 화면에서 (v70) */
      else {
        lines = [Boss.say("hurt", bossInfo)];
        var box = h("div", { class: "card hend bad", role: "status" }, [h("h3", { text: "✗ 모범 답안 (같은 뜻이면 다른 순서·옵션도 정답이에요)" }), h("pre", { class: "hmodel" }, [x.model.join("\n")])]);
        hintBox.before(box);
        Boss.requeue(HB, HS.set, x, Boss.lessons(UNITS, HS.boss, function (n) { return HB.forLesson(n).length; }), (Date.now() ^ (HS.set.length * 7919)) >>> 0, S.bossQ);   /* 보스 HP 는 정답으로만 줄어요 */
      }
      var end = HS.hearts <= 0 || HS.hits >= bossInfo.rule.q;
      if (end) { try { HS.jingle = Bgm.jingle(HS.hearts > 0 ? "win" : "lose"); } catch (e) {} }   /* 승리 팡파르·패배 하강음 */
      talk(lines, function () { if (end) bossFinish(); else { HS.i++; hardBegin(); } }, false, box);
    }
    function drawHp() {
      var q = bossInfo.rule.q, left = q - (HS.hits || 0);
      s.querySelectorAll(".bhp").forEach(function (e) {
        e.textContent = ""; for (var k = 0; k < q; k++) e.append(h("i", { class: k < left ? "" : "off" }));
        e.setAttribute("aria-label", "보스 HP " + left + " / " + q);
      });
    }
    function fxArena(k) {
      var a = s.querySelector(".arena"); if (!a) return;
      a.classList.remove("fx-hit", "fx-hurt", "enter"); void a.offsetWidth;
      a.classList.add("fx-" + k);
      /* 파편·물보라·별: 동작 줄이기면 만들지 않음 (색 깜빡임만) */
      if (noMotion()) return;
      var king = a.classList.contains("king");
      if (k === "hit") bits(a, "drop", 7, king ? [70, 40] : [76, 34], 260);
      if (k === "down") { bits(a, king ? "drop" : "star", king ? 12 : 9, king ? [70, 70] : [76, 34], king ? 300 : 500); }
    }
    /* 작은 조각들을 한 점(%)에서 사방으로 튀게. 끝나면 지움 */
    function bits(a, kind, n, at, delay) {
      setTimeout(function () {
        var box = h("div", { class: "bits", "aria-hidden": "true", style: "left:" + at[0] + "%;top:" + at[1] + "%" });
        for (var i = 0; i < n; i++) {
          var ang = (i / n) * Math.PI * 2 + Math.random() * 0.6, r = 34 + Math.random() * 36;
          box.append(h("i", { class: "bit " + kind, text: kind === "star" ? "✦" : "", style: "--dx:" + Math.round(Math.cos(ang) * r) + "px;--dy:" + Math.round(Math.sin(ang) * r - (kind === "drop" ? 16 : 0)) + "px;animation-delay:" + (i % 3) * 40 + "ms" }));
        }
        a.append(box); setTimeout(function () { box.remove(); }, 1200);
      }, delay);
    }
    var typing = null;
    function typeIn(t, done) {
      clearInterval(typing); say.textContent = ""; say._finish = null;
      var tx = h("span", { class: "bt" }), arrow = h("b", { class: "bnext", "aria-hidden": "true", text: "▼" });
      say.append(tx, arrow);
      if (noMotion()) { tx.textContent = t; if (done) done(); return; }
      var n = 0; say.classList.add("typing");
      typing = setInterval(function () { n += 1; tx.textContent = t.slice(0, n); if (n >= t.length) { clearInterval(typing); typing = null; say.classList.remove("typing"); if (done) done(); } }, 28);
      say._finish = function () { if (!typing) return false; clearInterval(typing); typing = null; tx.textContent = t; say.classList.remove("typing"); if (done) done(); return true; };
    }
    function sayNow(t) { if (say) typeIn(t); }
    /* lines 를 차례로. intro 면 문제 화면을 숨기고 (등장 연출), 아니면 입력만 잠금.
       v70: 글자가 다 나오고 1.5초 뒤(목소리가 있으면 말이 끝난 뒤) 저절로 다음. 누르면 바로. hold(모범 답안 상자)가 있으면 읽을 수 있게 마지막 줄에서 한 번 누르기를 기다림 */
    function talk(lines, then, intro, hold) {
      /* 저절로 넘어가는 대사는 단추에 막대가 차오름, 누르기를 기다리는 대사는 막대 없음 (v72) */
      function waits() { return lines[i].wait || (hold && i >= lines.length - 1); }
      var i = 0, quiet = 0, idle = 0, talked = false, auto = setInterval(function () {
        if (!HS || HS.p !== P || !document.contains(s)) return clearInterval(auto);
        if (document.hidden || document.querySelector(".modal-bg, .boxov")) return;
        if (typing) { quiet = idle = 0; return; }
        quiet += 100;
        if (waits()) return;
        if (window.Voice && Voice.state().now && quiet < 9000) { talked = true; return; }   /* 말이 끝난 뒤부터 막대가 참 */
        if (!idle) { idle = quiet; }
        var need = talked ? 800 : 1500, p = Math.min(1, (quiet - idle + 100) / need);
        nb.style.setProperty("--p", p); if (p >= 1) step();
      }, 100);
      s.classList.add("talking"); if (intro) s.classList.add("intro");
      foot.textContent = "";
      var nb = h("button", { class: "btn primary", "data-primary": "1", id: "runBtn", text: hold ? "다음 문제 ›" : "▼ 다음", "aria-label": hold ? null : "다음 대사" });
      foot.append(nb);
      function step() {
        if (say._finish && say._finish()) { if (!hold) return; }
        i++; quiet = idle = 0; talked = false;
        if (window.Voice) Voice.stop();
        if (i < lines.length) return line(lines[i]);
        clearInterval(auto); s.classList.remove("talking", "intro"); say.onclick = null;
        then();
      }
      function line(x) { nb.style.setProperty("--p", 0); nb.classList.toggle("autonext", !waits()); if (!hold) nb.textContent = x.wait && i === lines.length - 1 ? "결과 보기 ›" : "▼ 다음"; if (x.vo) speak(x.vo, x.say); typeIn(x.t || x); }
      nb.onclick = step; say.onclick = step;
      /* 명령을 치던 Enter 가 대사를 바로 넘기지 않게, 처음 0.8초와 누르고 있는 Enter 는 무시 (v75) */
      var born = Date.now(); nb.addEventListener("keydown", function (e) { if (e.repeat || Date.now() - born < 800) e.preventDefault(); });
      line(lines[0]);
      nb.focus({ preventScroll: true });
      if (hold) hold.scrollIntoView({ block: "center" }); else window.scrollTo(0, 0);   /* 대결 연출이 보이게 */
    }
    setPrompt(); drawMeta(); drawHints(); renderFoot(); drawGhost(); drawHearts();
    if (boss) {
      drawHp();
      if (!HS.met) {   /* 첫 문제 전: 보스 등장 */
        HS.met = true;
        var lc = chNow(), il = [{ t: bossInfo.come, vo: bossInfo.vo + "-come", say: [["N", bossInfo.come]] },   /* 보스의 말(line)은 소개 화면에서 이미 했음 */
          { t: chName(lc) + ": \"" + bossInfo.go + "\"", vo: bossInfo.vgo + lc, say: [[{ hero: "P", crush: "M", friend: "K" }[lc], bossInfo.go]] }];
        var ar = s.querySelector(".arena"); ar.classList.add("enter");
        if (bossInfo.last && !noMotion()) bits(ar, "drop", 14, [70, 92], 500);   /* 대마왕: 바다에서 솟아오르며 물보라 */
        talk(il, hardScreen, true);   /* 다 보면 같은 문제로 다시 그림 (스피드 문제 시간은 그때부터) */
        return;
      }
      typeIn((x.king ? "마지막 문제! " : "문제 " + (at + 1) + " / " + N + " · ") + x.title);
    }
    logEl.scrollTop = logEl.scrollHeight;
    if (x.type === "speed") {
      hardStopTimer();
      var go = false, tid = HS.tm = setInterval(function () {
        var t = document.getElementById("htime");
        if (!HS || HS.p !== P || !t || P.over) { clearInterval(tid); if (HS && HS.tm === tid) HS.tm = null; return; }
        if (document.querySelector(".modal-bg")) return;   /* 그만둘지 묻는 동안은 멈춤 */
        if (!go) { if (!typing) go = true; return; }   /* 문제 제목 대사까지 다 나온 뒤부터 셈 (v71) */
        P.left--; s.querySelectorAll(".htime").forEach(function (t) { t.textContent = "⏱ " + fmtT(P.left); t.classList.toggle("warn", P.left <= 10); });
        if (P.left <= 0) fail("시간이 다 됐어요. 오답 노트에 남겨요");
      }, 1000);
    }
    inp.focus({ preventScroll: true });
    follow(); setTimeout(follow, 400);   /* 문제가 시작되면 입력칸이 아래 단추에 가리지 않게 (v75) */
  }
  /* 틀린 설정 줄: 친 그대로의 글자에 칠할 곳과 이유 한 줄 (터미널과 패배 화면이 같이 씀, v76) */
  function rowWhy(r) {
    var more = (r.toks || []).length - r.fields.length, mk = HB.marks(r), words = mk.filter(function (m) { return m.bad; }).map(function (m) { return m.t.trim(); });
    return { marks: mk, why: [more < 0 ? "칸이 " + -more + "개 모자라요" : more > 0 ? "필요 없는 칸이 있어요" : "", words.length ? "틀린 곳: " + words.join(" , ") : ""].filter(Boolean).join(" · ") };
  }
  function logLine(x) {
    if (x.cfg) {
      var r = x.cfg, d = h("div", { class: "tline bad tcfg" }, [h("span", { class: "tprompt", text: "✎" }), " "]);
      if (!r.got) { d.append("(빠진 줄)"); return h("div", null, [d, h("div", { class: "twhy", text: "↳ 이런 줄이 하나 더 있어야 해요" })]); }
      /* 틀린 칸에서 틀린 낱말만 진하게 (v74) */
      var rwy = rowWhy(r);
      rwy.marks.forEach(function (m) { d.append(m.bad ? h("b", { class: "fbad", text: m.t }) : h("span", { class: "fok", text: m.t })); });
      return h("div", null, [d, h("div", { class: "twhy", text: "↳ " + rwy.why })]);
    }
    if (x.o != null) return h("pre", { class: "tout" + (x.dim ? " dim" : "") + (x.good ? " tgood" : "") + (x.warn ? " twarn" : "") + (/^\s*(NAME|Filesystem|TARGET|VG|PV|LV) /.test(x.o) ? " tbl" : "") + (x.err ? " terr" : ""), text: x.o });
    var d2 = h("div", { class: "tline" + (x.ok ? " ok" : x.bad ? " bad" : "") }, [h("span", { class: "tprompt", text: x.p }), " " + x.c,
      x.ok ? h("span", { class: "tmark", "aria-label": "조건 하나 해결", text: " ✓" }) : x.bad ? h("span", { class: "tmark", "aria-label": "오류", text: " ✗" }) : null]);
    return d2;
  }
  /* ───── 하드 보스 (v53) ───── */
  function eul(w) { var c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? "을" : "를"; }
  function playHardStory(end, then) { voiceSync(); Story.play(Story.hardScenes(end ? Story.HARD_END : Story.HARD_IN, chNow()), then || home, end ? "하드 완주" : "하드 이야기"); }
  /* 대마왕을 이긴 뒤에만: 하드 엔딩 다시 보기 (v71) */
  function hardEndBtn(back, cls) { return Boss.won(S, LASTB) ? h("button", { class: cls || "btn ghost", text: "🌅 하드 엔딩 다시 보기", onclick: function () { playHardStory(true, back); } }) : null; }
  /* 하드 맵의 보스: 그림이 있으면 노드 줄 반대편에 (장식 자리), 없으면 🏆 관문 노드로 줄 끝에. 아래에 난이도 별 */
  function bossEl(ui, ls, side) {
    var b = Boss.of(ui), x = Boss.state(S, ui, ls), a = Assets.A[b.art], pic = a && a.src;
    var say = { beaten: "물리침. 다시 도전할 수 있어요", ready: "도전 가능", shadow: x.open ? "하드 문제 " + x.left + "개를 더 깨면 도전할 수 있어요" : "유닛 " + ui + " 보스를 물리치면 열려요" }[x.st];
    var stars = h("span", { class: "bstars" + (x.open || x.st === "beaten" ? "" : " off"), "aria-hidden": "true" }, ["★".repeat(b.star), x.st === "beaten" ? h("em", { text: " ✓" }) : null]);
    var kids = [pic ? h("img", { src: pic, alt: "", draggable: "false" }) : h("span", { class: "dot", "aria-hidden": "true" }, [h("i", { text: x.st === "beaten" ? "✓" : "🏆" })]),
      x.st === "ready" ? h("span", { class: "bbub", "aria-hidden": "true", text: "도전!" }) : null,
      x.st === "beaten" ? h("span", { class: "hpill", "aria-hidden": "true", text: "물리침" }) : null,
      stars, pic ? null : h("span", { class: "lab", text: "관문 · " + b.name })];
    return h("button", { class: "boss " + x.st + (pic ? " pic " + (side < 0 ? "r" : "l") : " gate node") + (b.last ? " last" : ""), style: "--bz:" + (0.9 + ui * 0.05).toFixed(2), "data-boss": b.kind,
      "aria-label": "유닛 " + (ui + 1) + " 보스 " + b.name + ", 난이도 별 " + b.star + "개, " + say,
      onclick: function () { if (x.st === "shadow") toast(say); else bossIntro(ui); } }, kids);
  }
  /* 보스 소개·대결·결과 화면: 하드 지도와 같은 어두운 용암 색, 상자 창은 미룸 (v66) */
  function bossScreen() { var s = screen("hard bossscr"); document.documentElement.setAttribute("data-hard", ""); return s; }
  /* 입력할 때 무대가 위로 밀려나면 대신 보이는 얇은 띠: 보스 얼굴·HP·하트·시간 (v70). 키보드가 올라와도 보이는 영역(visualViewport) 맨 위에 붙임 */
  function bossBar(s, b, x) {
    var a = Assets.A[b.art], vv = window.visualViewport;
    var bar = h("div", { class: "bbar", "aria-hidden": "true" }, [h("span", { class: "bface" }, [a && a.src ? h("img", { src: a.src, alt: "" }) : b.emo || "🏆"]),
      h("div", { class: "bmid" }, [h("b", { text: b.name }), h("div", { class: "bhp" })]), x.type === "speed" ? h("span", { class: "htime", text: "⏱ " + fmtT(HS.p.left) }) : null, h("span", { class: "bme" }, [h("span", { class: "bmf" }, [Mascot.el("idle", 52, "", { who: chNow() === "hero" ? "full" : chNow() + ".full" })]), h("span", { class: "hhearts" })])]);
    s.append(bar);
    function place() {
      if (!document.contains(s)) { if (n++) off(); return; }
      var ar = s.querySelector(".arena"), top = vv ? vv.offsetTop : 0, r = ar && ar.getBoundingClientRect();
      bar.classList.toggle("on", !!r && r.top < top - 36 && !s.classList.contains("intro"));
      bar.style.top = top + "px";
    }
    var n = 0, T = [[window, "scroll"], [window, "resize"]].concat(vv ? [[vv, "scroll"], [vv, "resize"]] : []);
    function off() { T.forEach(function (t) { t[0].removeEventListener(t[1], place); }); }
    T.forEach(function (t) { t[0].addEventListener(t[1], place, { passive: true }); });
    place();
  }
  var LASTB = Boss.UNIT.length - 1;
  var HSTORY = 70;   /* 하드 이야기 판 번호: 옛 이야기만 본 사람에게 새 이야기를 한 번 보여 줌 */
  function bossIntro(ui) {
    dropBoxes();
    if (S.seenHard !== HSTORY) { S.seenHard = HSTORY; save(); playHardStory(false, function () { bossIntro(ui); }); return; }
    var b = Boss.of(ui, Boss.won(S, LASTB)), a = Assets.A[b.art], R = b.rule, s = bossScreen(), w = Boss.won(S, ui);
    s.append(h("div", { class: "qtop" }, [h("button", { class: "iconbtn", "aria-label": "학습 경로로", onclick: home, text: "←" })]));
    s.append(h("div", { class: "bossintro" + (b.last ? " king" : "") }, [a && a.src ? h("img", { class: "bossbig", src: a.src, alt: b.name }) : h("div", { class: "bossbig gate", "aria-hidden": "true", text: "🏆" }), h("p", { class: "bubble", text: b.name + ": \"" + b.line + "\"" })]));
    s.append(h("h1", { text: "유닛 " + (ui + 1) + " 보스 · " + b.name }), h("p", { class: "bstars big", role: "img", "aria-label": "난이도 별 " + b.star + "개", text: "★".repeat(b.star) }));
    s.append(h("ul", { class: "card bossrule" }, [
      h("li", { text: "하드 문제 " + R.q + "개" + (b.last ? " (모든 유닛에서 골고루)" : " (이 유닛에서)") }),
      b.last ? h("li", { text: "마지막은 언제나 '" + HB.KING.title + "' 시나리오" }) : null,
      h("li", { text: "문제마다 새 서버예요. 앞 문제에서 만든 것은 남아 있지 않아요" }),
      h("li", { text: "하트 " + R.hearts + "개: 틀린 입력·포기·시간 초과마다 하나씩 잃어요" }),
      h("li", { text: R.hints ? "💡 힌트는 이 보스전에서 " + R.hints + "번만" : "힌트 없음" }),
      R.st ? h("li", { text: "시나리오·문제 해결 유형 " + R.st + "개 이상" }) : null,
      h("li", { text: "이기면 하드 XP +" + b.xp + (w ? " · 이미 물리쳤어요" : b.last ? " · 처음 이기면 되찾은 절대투구와 히든 상자, XP +" + KINGXP : " · 처음 이기면 황금 상자") })]));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn primary", "data-primary": "1", text: w ? "다시 도전" : "도전 시작", onclick: function () { if (b.last && !w && !S.seenKing) { S.seenKing = true; save(); Voice.stop(); Story.play(Story.hardScenes(Story.HARD_KING, chNow()), function () { startBoss(ui); }, "대마왕 앞"); } else startBoss(ui); } })]));
    speak(b.vr + "-line", [[b.role, b.line]]);
  }
  function noMotion() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  /* 대결 무대: 오른쪽 위 보스 + 이름표(이름·별·HP 칸), 왼쪽 아래 고른 캐릭터 + 이름표(하트). 대마왕은 무대를 꽉 채움 */
  function arena(b) {
    var castle = b.last && Assets.A["art.castle"] && Assets.A["art.castle"].src;   /* v63: 대마왕전 하늘 = 대마왕 성 그림 */
    var a = Assets.A[b.art], pic = a && a.src, ch = chNow();
    /* v60 2.5D: .foe(공격·피격 연출) > .tilt(가끔 몸 기울이기) > 그림(숨쉬기). 층마다 움직임이 따로라 서로 덮어쓰지 않음 */
    var tilt = h("div", { class: "tilt" }, pic ? [h("img", { class: "foe-art", src: pic, alt: "" })] : [h("span", { class: "foe-art", text: b.emo }), b.last ? h("em", { text: "👑" }) : null]);
    if (!pic && Boss.SIL[b.kind]) tilt.firstChild.innerHTML = Boss.SIL[b.kind];
    var foe = h("div", { class: "foe" + (pic ? "" : " emo"), "aria-hidden": "true" }, [tilt]);
    var me = Mascot.el("idle", b.last ? 128 : 140, "", { who: Boss.won(S, Boss.UNIT.length - 1) ? (ch === "hero" ? "king" : ch + ".king") : ch === "hero" ? "full" : ch + ".full" }); me.classList.add("me");   /* 대마왕을 이기기 전엔 투구·왕관이 없음 (v67) */
    return h("div", { class: "arena" + (b.last ? " king" : "") + (pic ? "" : " noart"), "data-boss": b.kind, role: "img", "aria-label": b.name + " 와 대결 중" }, [
      /* 카메라(.cam): 먼 하늘·바다·가까운 바닥 3겹 (조금씩 다르게 흔들려 깊이감), 그림자, 보스, 우리 캐릭터 */
      h("div", { class: "cam", "aria-hidden": "true" }, [h("span", { class: "lay sky" + (castle ? " pic" : ""), style: castle ? "background-image: linear-gradient(rgba(16,4,14,.25), rgba(42,8,24,.7)), url(" + castle + ")" : null }), h("span", { class: "lay sea" }), h("span", { class: "lay floor" }),
        h("span", { class: "pad foe-pad" }), foe, h("span", { class: "pad me-pad" }), me]),
      h("span", { class: "flash", "aria-hidden": "true" }),
      h("div", { class: "plate foe-plate" }, [h("div", { class: "pn" }, [h("span", { text: b.name }), h("span", { class: "bstars", "aria-label": "난이도 별 " + b.star + "개", text: "★".repeat(b.star) })]), h("div", { class: "bhp", id: "bhp", role: "img" })]),
      h("div", { class: "plate me-plate" }, [h("div", { class: "pn" }, [h("span", { text: chName(ch) }), h("span", { class: "hhearts", id: "hhearts", role: "img" })])])]);
  }
  var KINGXP = 50;   /* 대마왕을 처음 물리친 보너스 */
  function startBoss(ui) {
    var b = Boss.of(ui), ns = Boss.lessons(UNITS, ui, function (n) { return HB.forLesson(n).length; });
    var seed = (Date.now() ^ Math.imul(ui + 101, 2654435761) ^ Math.floor(Math.random() * 1e9)) >>> 0;
    HS = { n: ns[0], boss: ui, set: Boss.pickSet(HB, ns, b.rule, seed, S.bossQ), i: 0, res: [], xp: 0, wrong: 0, ghost: false, hearts: b.rule.hearts, hints: b.rule.hints, hits: 0, met: false, re: Boss.won(S, LASTB) };
    dropBoxes();
    try { Bgm.battle(ui + 1); } catch (e) {}   /* 보스마다 다른 전투곡 (v70) */
    hardBegin();
  }
  function bossFinish() {
    hardStopTimer();
    var run = HS, ui = run.boss, b = Boss.of(ui, run.re), win = run.hearts > 0, first = win && !Boss.won(S, ui), kx = first && b.last ? KINGXP : 0;
    var base = run.xp + (win ? b.xp : 0) + kx, sb = win ? Bonus.streakXp(base, S.streak) : 0, total = base + sb, hb = null;   /* 연속 보너스는 이겼을 때만 */
    if (total) { addXp(total); S.hardXp = (S.hardXp || 0) + total; }
    if (win) { var w0 = S.boss[ui] || { n: 0 }; S.boss[ui] = { n: (w0.n || 0) + 1, at: w0.at || Date.now() }; if (first) hb = AV.give(S.av, b.last ? "hidden" : "gold", KDay.wall()); }
    save(); pushScore();
    setTimeout(function () { streakBox(); if (hb) boxGet(hb, b.name + eul(b.name) + " 처음 물리쳤어요"); }, 900);
    if (!run.jingle) Sfx.play(win ? "fanfare" : "bad");
    HS = null;
    try { if (!run.jingle) Bgm.battle(null); } catch (e) {}   /* 짧은 곡이 안 났으면 바로 원래 곡으로 */
    var s = bossScreen(), a = Assets.A[b.art], lead = chNow(), mates = ["hero", "crush", "friend"].filter(function (c) { return c !== lead; }).map(chName);
    var cheer = b.cheer[Math.floor(Math.random() * b.cheer.length)]; lastBoss = ui;   /* 지도로 돌아가면 이 보스 자리로 (v75) */
    s.append(h("div", { class: "done-hero bossdone " + (win ? "win" : "lose") }, [
      a && a.src ? h("img", { class: "bossbig" + (win ? " down" : ""), src: a.src, alt: "" }) : h("div", { class: "bossbig gate" + (win ? " down" : ""), "aria-hidden": "true", text: "🏆" }),
      h("h1", { tabindex: "-1", text: win ? b.name + eul(b.name) + " 물리쳤어요!" : "아쉬워요! 하트를 모두 잃었어요" }),
      h("p", { class: "sub", text: !win ? "다른 문제로 언제든 다시 도전해요. 하드 문제를 더 풀어 보고 와도 좋아요."
        : chName(lead) + ": \"" + cheer[0] + "\"  " + mates.join("·") + ": \"" + cheer[1] + "\"" + (first && !b.last ? " · 유닛 " + (ui + 2) + " 하드가 열렸어요" : "") })]));
    if (!win) { lossCard(s, run.lost); s.append(h("p", { class: "blostl", text: Boss.say("lose") })); speak("blost", [["N", Boss.say("lose")]]); }
    if (win && b.last && !run.re) s.append(helmCard(true));
    var ul = h("ul", { class: "hresult", "aria-label": "문제별 결과" });
    run.res.forEach(function (r) { ul.append(h("li", { class: r.ok ? "ok" : "bad" }, [h("span", { class: "htag sm t-" + r.type, text: r.tag.split(" ")[0] }), h("span", { class: "hrt", text: r.title }), h("b", { text: r.ok ? "+" + (r.xp + r.bonus) : "✗" })])); });
    s.append(ul);
    s.append(h("ul", { class: "bonuslist", "aria-label": "받은 XP" }, [
      h("li", null, [h("span", { text: "문제 XP" }), h("b", { text: "+" + run.xp })]),
      win ? h("li", null, [h("span", { text: "⚔ 보스 보너스 (★" + b.star + ")" }), h("b", { text: "+" + b.xp })]) : null,
      kx ? h("li", null, [h("span", { text: "👑 하드 모드 첫 완주" }), h("b", { text: "+" + kx })]) : null,
      sb ? h("li", null, [h("span", { text: "🔥 연속 보너스" }), h("b", { text: "+" + sb })]) : null,
      h("li", { class: "sum" }, [h("span", { text: "합계" }), h("b", { text: "+" + total + " XP" })])]));
    if (win) lossCard(s, run.lost);
    /* 결과 화면에는 Enter 로 눌리는 단추를 두지 않음: 명령을 치던 손이 그대로 넘기지 않게 (v75) */
    var after = win && b.last && first ? function () { playHardStory(true, home); } : home;
    s.append(h("div", { class: "qfoot" }, win ? [h("button", { class: "btn primary", text: win && b.last && first ? "엔딩 보기 ›" : "지도로", onclick: after })]
      : [h("button", { class: "btn ghost", text: "지도로", onclick: home }), h("button", { class: "btn primary", text: "다시 도전", onclick: function () { startBoss(ui); } })]));
    /* 대결 화면의 마지막 [다음]과 같은 자리라, 1초 동안은 눌러도 넘어가지 않음 (v73) */
    var ft = s.querySelector(".qfoot"), lock = [].slice.call(ft.querySelectorAll("button"));
    ft.classList.add("held"); lock.forEach(function (b) { b.disabled = true; });
    setTimeout(function () { ft.classList.remove("held"); lock.forEach(function (b) { b.disabled = false; }); }, 1000);
    var hh = s.querySelector("h1"); if (hh) hh.focus();
  }
  /* 장비 탭의 이야기: 지금까지 온 만큼만 (v70) */
  function storyText() {
    var t = ["꽥꽥이 바닷가에서 주운 '절대투구'에 홀려 '황제'가 되고, 팽순까지 홀려 데려갔어요. 팽수는 장비를 하나씩 모으며 친구들을 되찾을 실력을 키워요."];
    if (hardUnlocked()) t = ["장비를 모두 모은 팽수는 꽥꽥과 팽순을 되찾았어요. 그런데 투구의 주인은 따로 있었어요. 대마왕 범고래가 투구와 왕관을 빼앗고 마을 서버를 모두 꺼 버렸어요.", Boss.road(S)];
    if (Boss.won(S, LASTB)) t[1] = "셋은 대마왕을 이기고 투구와 왕관을 모두 되찾았어요. 마을 서버에 다시 불이 켜졌고, 대마왕과 부하들은 든든한 이웃이 되었어요.";
    return t;
  }
  /* 대마왕을 이기고 받은 기념품. 저장은 따로 없음: 대마왕을 이긴 기록이 곧 보유 */
  function helmCard(got) {
    var a = Assets.A["prop.helm"];
    return h("div", { class: "card helmcard" }, [a && a.src ? h("img", { src: a.src, alt: "" }) : h("span", { "aria-hidden": "true", text: "🏆" }),
      h("div", null, [h("b", { text: (got ? "🏆 획득! " : "🏆 ") + "되찾은 절대투구" }), h("small", { text: "대마왕 범고래를 물리친 증표" + (got ? ". 장비 탭에서 언제든 볼 수 있어요" : "") })])]);
  }
  /* 보스전에서 하트를 잃은 곳: 문제마다 친 명령·오류와 모범 답안 (v75) */
  function lossCard(s, lost) {
    if (!lost || !lost.length) return;
    var box = h("div", { class: "card losscard" }, [h("h3", { text: "💔 하트를 잃은 곳" })]);
    lost.forEach(function (r, k) {
      if (!k || lost[k - 1].i !== r.i) box.append(h("p", { class: "losst", text: r.title }));
      box.append(h("pre", { class: "lossc" }, [r.c ? h("b", { text: r.c + " ✗" }) : null, r.c && r.o ? "\n" : "", r.o || ""]));
      if (k === lost.length - 1 || lost[k + 1].i !== r.i) box.append(h("p", { class: "sub", text: "모범 답안" }), h("pre", { class: "hmodel" }, [r.model.join("\n")]));
    });
    s.append(box);
  }
  function modelCard(s, res) {
    var bad = res.filter(function (r) { return !r.ok; }); if (!bad.length) return;
    var box = h("div", { class: "card" }, [h("h3", { text: "못 푼 문제의 모범 답안" })]);
    bad.forEach(function (r) { box.append(h("p", { class: "sub", text: r.title }), h("pre", { class: "hmodel" }, [r.model.join("\n")])); });
    s.append(box);
  }
  function hardFinish() {
    hardStopTimer();
    var n = HS.n, run = HS, okN = run.res.filter(function (r) { return r.ok; }).length;
    var clean = run.wrong === 0 && !run.ghost && okN === run.res.length;
    var perfect = clean ? HD.PERFECT : 0, base = run.xp + perfect;
    var hNew = newDayNow();
    var okNoHint = run.res.filter(function (r) { return r.ok && !r.hint; }).length, hbox = AV.hardBox(okNoHint, run.res.length, clean);
    var sb = Bonus.streakXp(base, S.streak), total = base + sb;
    addXp(total);
    S.hardXp = (S.hardXp || 0) + total;
    var hb = hbox && AV.give(S.av, hbox, KDay.wall());   /* 바로 저장, 창은 출석 상자 다음에 */
    setTimeout(function () { streakBox(); if (hb) boxGet(hb, hbox === "hidden" ? "하드 모드 퍼펙트 클리어" : "하드 모드 힌트 없이 절반 이상 클리어"); }, 600);
    var hd = S.hardDone[n] || { count: 0, clean: 0 };
    S.hardDone[n] = { count: hd.count + 1, clean: hd.clean + (clean ? 1 : 0) };
    var lines = {};
    run.res.forEach(function (r) { if (!r.ok || r.miss || r.hint >= 4) lines[r.id] = r.miss || 0; });
    var had = !!S.hardNote[n];
    S.hardNote = HD.noteAfter(S.hardNote, n, { wrong: run.wrong, ghost: run.ghost, lines: lines, at: Date.now() });
    save(); pushScore();
    Sfx.play("fanfare");
    HS = null;
    var s = screen("hard");
    s.append(h("div", { class: "done-hero" }, [Mascot.el(okN === run.res.length ? "happy" : "cheer", 120, "hop"), h("h1", { text: clean ? "완벽한 세트!" : okN === run.res.length ? "세트 완료!" : "세트 끝! " + okN + " / " + run.res.length + " 통과" }),
      h("p", { class: "sub", text: "문제 " + n + ". " + LBY[n].t + " · 하드 " + run.res.length + "문제 · 틀린 입력 " + run.wrong + "번" })]));
    var ul = h("ul", { class: "hresult", "aria-label": "문제별 결과" });
    run.res.forEach(function (r) { ul.append(h("li", { class: r.ok ? "ok" : "bad" }, [h("span", { class: "htag sm t-" + r.type, text: r.tag.split(" ")[0] }), h("span", { class: "hrt", text: r.title }), h("b", { text: r.ok ? "+" + (r.xp + r.bonus) : "✗" })])); });
    s.append(ul);
    var half = Math.ceil(run.res.length / 2);
    s.append(h("div", { class: "card avprog" + (hbox ? " got" : "") }, [h("b", { class: "boxname" }, hbox ? boxName(hbox, 34, " 획득!") : ["50% 넘기면 특별 아바타!"]),
      h("div", { class: "bar", role: "progressbar", "aria-label": "힌트 없이 푼 문제", "aria-valuemin": "0", "aria-valuemax": String(run.res.length), "aria-valuenow": String(okNoHint) }, [h("i", { style: "width:" + Math.round(okNoHint / run.res.length * 100) + "%" })]),
      h("small", { text: "힌트 없이 푼 문제 " + okNoHint + "/" + run.res.length + " (" + half + "개 이상이면 상자, 하나도 안 틀리고 힌트 없이면 퍼펙트 상자)" })]));
    s.append(h("ul", { class: "bonuslist", "aria-label": "받은 XP" }, [
      h("li", null, [h("span", { text: "문제 XP" }), h("b", { text: "+" + run.xp })]),
      perfect ? h("li", null, [h("span", { text: "실수 없이 전부 통과" }), h("b", { text: "+" + perfect })]) : null,
      sb ? h("li", null, [h("span", { text: "연속 학습 보너스" }), h("b", { text: "+" + sb })]) : null,
      h("li", { class: "sum" }, [h("span", { text: "합계 (하드 점수에도 더해요)" }), h("b", { text: "+" + total + " XP" })])]));
    var note = S.hardNote[n];
    var msg = note ? (run.ghost && !run.wrong ? "💡4 따라 쓰기를 써서 하드 오답 노트에 남겼어요." : "틀린 문제가 있어서 하드 오답 노트에 남겼어요.") + " 실수 없이 2번 연속 통과하면 빠져요."
      : had ? "실수 없이 2번 연속 통과해서 오답 노트에서 뺐어요! 🎉" : "오답 노트에 남길 문제가 없어요.";
    if (note && note.clean) msg = "실수 없이 통과했어요 (" + note.clean + "/2). 한 번 더 통과하면 오답 노트에서 빠져요.";
    s.append(h("p", { class: "card", text: msg }));
    modelCard(s, run.res);
    s.append(h("div", { class: "qfoot" }, [h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "학습 경로로", onclick: home })]),
      h("button", { class: "btn primary", text: "새 문제로 다시 풀기", onclick: function () { startHard(n); } })]));
  }
  function hardRows(c) {
    var list = HD.noteList(S.hardNote);
    c.append(h("p", { class: "sub", text: list.length ? "하드 오답 노트 · 많이 틀린 레슨부터 보여요. 다시 풀면 새 문제와 새 값이 나오고, 실수 없이 2번 연속 통과하면 빠져요." : "하드 모드에서 틀렸거나 💡4 따라 쓰기를 쓴 레슨이 여기에 남아요. 지금은 비어 있어요." }));
    list.forEach(function (x) {
      var l = LBY[x.n], ids = Object.keys(x.e.lines || {}).sort(function (a, b) { return x.e.lines[b] - x.e.lines[a]; });
      var top = ids.slice(0, 2).map(function (id) { var it = HB.titleOf(id) === id ? itemById(id) : null; return (it ? it.q : HB.titleOf(id)) + (x.e.lines[id] ? " (" + x.e.lines[id] + "번)" : " (💡4)"); });
      c.append(h("div", { class: "hrow" }, [h("div", null, [h("b", { text: "문제 " + x.n + ". " + l.t }), h("small", { text: "틀림 " + x.e.miss + " · 연속 통과 " + (x.e.clean || 0) + "/2" + (top.length ? " · " + top.join(", ") : "") })]),
        h("button", { class: "btn ghost small", "aria-label": "문제 " + x.n + " 하드 다시 풀기", text: "다시 풀기", onclick: function () { startHard(x.n); } }),
        h("button", { class: "btn ghost small", "aria-label": "문제 " + x.n + " 하드 노트에서 지우기", text: "지우기", onclick: function () { delete S.hardNote[x.n]; save(); var card = c.closest(".hnote"); if (card) card.replaceWith(noteCard()); } })]));
    });
  }

  function heartsOut(before) {
    sess = null;
    clearSess();
    var s = screen();
    s.append(h("div", { class: "done-hero" }, [Mascot.el("cheer", 112), h("h1", { tabindex: "-1", text: "하트를 모두 썼어요" }),
      h("p", { class: "sub", text: before ? "하트가 있어야 레슨을 시작할 수 있어요." : "이번 레슨은 여기서 멈춰요. 진행은 저장되지 않았어요." })]));
    s.append(h("div", { class: "card" }, [h("p", { text: "하트는 " + (REGEN / 60000) + "분마다 1개씩 다시 차요 (다음 하트까지 약 " + nextHeartMin() + "분)." }),
      h("p", { text: "복습 탭의 '오답 복습'(틀린 문제 다시 풀기)을 끝내면 하트가 3개 바로 차요 (최대 " + MAXH + "개). 직접 입력 도전에서 힌트 2개 이하로 맞혀도 문제마다 ♥+1." }),
      h("p", { text: "힌트는 하트를 깎지 않으니 모르는 문제는 힌트를 먼저 써 보세요." })]));
    s.append(h("div", { class: "qfoot" }, [h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "홈으로", onclick: home })]),
      h("button", { class: "btn primary", "data-primary": "1", text: "오답 복습하고 ♥+3", onclick: function () { startReview("wrong"); } })]));
    s.querySelector("h1").focus();
  }

  /* ───── 지금 단계 (하트 회복 복습의 범위) ───── */
  function stageInfo() {
    var st = S.stage, items = [];
    if (st && st.mode === "unit" && UNITS[st.unit]) {
      UNITS[st.unit].ls.forEach(function (n) { items = items.concat(LBY[n].s); });
      return { title: "유닛 " + (st.unit + 1) + " 최종 평가", items: items };
    }
    var n = st && st.mode === "lesson" && LBY[st.n] ? st.n : (currentLesson() || ORDER[ORDER.length - 1]);
    return { title: "문제 " + n, items: LBY[n].s };
  }

  /* ───── 장비와 스토리 ───── */
  function owned(id) { var i = -1; Mascot.items.forEach(function (it, k) { if (it.id === id) i = k; }); return i >= 0 && !!S.unitDone[i]; }
  function allUnits() { return UNITS.every(function (u, i) { return S.unitDone[i]; }); }
  function ownedCount() { return Mascot.items.filter(function (it) { return owned(it.id); }).length; }
  function stageNow() { return Mascot.stageOf(ownedCount()); }
  /* 성장 단계가 오르면 짧은 '새 모습!' 연출 */
  /* ───── 매일 보너스 연출 ───── */
  var BADGE_NAME = { 3: "새싹 셸러", 7: "일주일 개근", 14: "보름 수련", 30: "한 달 마스터" };
  function badgeShelf() {
    var g = h("div", { class: "badges" });
    Bonus.BADGES.forEach(function (n) {
      var got = S.badges && S.badges[n];
      g.append(h("div", { class: "bdg" + (got ? " got" : ""), "aria-label": (got ? "" : "잠김, ") + "연속 " + n + "일 배지" }, [h("span", { "aria-hidden": "true", text: got ? "🏅" : "🔒" }), h("b", { text: n + "일" }), h("small", { text: got ? BADGE_NAME[n] : "연속 " + n + "일" })]));
    });
    return h("div", { class: "card" }, [h("h3", { text: "연속일 배지" }), g,
      h("p", { class: "sub", style: "margin-top:8px", text: "🧊 연속 보호권 " + (S.freezes || 0) + "/" + Bonus.MAX_FREEZE + "개 · 7일 연속마다 1개, 하루 빠지면 자동으로 써요. 최고 연속 " + (S.bestStreak || 0) + "일" })]);
  }

  /* ───── 계정·랭킹 ───── */
  function stats() { return { xp: S.xp, lessons: Object.keys(S.done).length, streak: S.streak, best: S.bestStreak || S.streak, hard: S.hardXp || 0, look: Mascot.getLook() }; }
  function pushScore() { Net.submit(stats()); }
  function nickForm(onDone, compact) {
    var inp = h("input", { type: "text", id: "nick", maxlength: "12", autocomplete: "nickname", placeholder: "예: 팽수_01", "aria-describedby": "nickRule nickErr" });
    var err = h("p", { class: "err", id: "nickErr", role: "alert" }), btn = h("button", { class: "btn primary", text: "이 이름으로 시작" });
    var inv = Net.invite();
    function go() {
      var v = inp.value.trim(), bad = Net.checkNick(v);
      if (bad) { err.textContent = Net.errKo(bad); inp.focus(); return; }
      btn.disabled = true; btn.textContent = "등록하는 중…"; err.textContent = "";
      Net.register(v, Net.invite()).then(function (a) { save(); pushScore(); joinGift(); toast(a.nickname + " 님, 반가워요!" + (a.invited ? " (초대됨)" : "")); onDone(true); },
        function (e) { btn.disabled = false; btn.textContent = "이 이름으로 시작"; err.textContent = Net.errKo(e); });
    }
    btn.onclick = go;
    inp.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } };
    return h("div", { class: "nickform" + (compact ? " compact" : "") }, [joinHint(), h("label", { for: "nick", class: "lbl", text: "닉네임" }), inp,
      h("p", { class: "sub", id: "nickRule", text: "2~12자 · 한글, 영문, 숫자, _ 만 · 비밀번호는 없어요" + (inv ? " · 🎟 초대 코드 적용" : "") }), err, btn]);
  }
  function nickScreen(then) {
    S.nickAsked = true; save();
    var s = screen("nick");
    s.append(h("div", { class: "done-hero" }, [Mascot.el("happy", 112, "hop"), h("h1", { tabindex: "-1", text: "이름을 정해 주세요" }),
      h("p", { class: "sub", text: "랭킹에 보일 닉네임이에요. 친구들과 XP 를 겨뤄 봐요." })]));
    s.append(h("div", { class: "card" }, [nickForm(then)]));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn ghost", text: "나중에 등록", onclick: function () { toast("랭킹 탭에서 언제든 등록할 수 있어요"); then(false); } })]));
    s.querySelector("#nick").focus();
  }
  var rankCache = null;
  function rankScreen() {
    var s = screen("tabbed rank");
    s.append(statsBar(), h("h1", { text: "랭킹" }));
    var a = Net.acct();
    if (!a) {
      s.append(h("div", { class: "card" }, [h("h3", { text: "닉네임을 등록하면 랭킹에 올라요" }), nickForm(rankScreen, true)]));
    } else pushScore();
    var head = h("div", { class: "rankhead" }, [a ? Mascot.el("idle", 56, "rface") : null, h("div", { class: "rkme" }, [h("b", { id: "myRank", text: a ? "내 순위 …" : "미등록" }), h("small", { text: a ? a.nickname + (a.invited ? " · 🎟 초대됨" : "") : "등록 전에는 순위가 없어요" })]),
      h("button", { class: "btn ghost small icb", "aria-label": "랭킹 새로고침", onclick: function () { load2(true); } }, ico(REFRESH, "새로고침", 18))]);
    var list = h("ol", { class: "ranklist", "aria-label": "XP 순위" }), info = h("p", { class: "sub", "aria-live": "polite" });
    s.append(head, info, list);
    app.append(tabbar("rank"));
    var byHard = false, seg = h("div", { class: "seg rankseg", role: "group", "aria-label": "순위 기준" });
    [[false, "전체 XP", BOLT], [true, "하드 점수", FIRE]].forEach(function (t) {
      seg.append(h("button", { class: "icb", "aria-pressed": t[0] === byHard ? "true" : "false", onclick: function () { byHard = t[0]; seg.querySelectorAll("button").forEach(function (b, i) { b.setAttribute("aria-pressed", (i === 1) === byHard ? "true" : "false"); }); if (rankCache) draw(rankCache); } }, ico(t[2], t[1], 20)));
    });
    head.after(seg);
    function hasHard(r) { return r.hard_xp != null || r.hard != null; }
    function hardOf(r) { return (r.hard_xp != null ? r.hard_xp : r.hard) | 0; }
    function draw(rows) {
      list.textContent = "";
      if (!rows.length) { info.textContent = "아직 순위가 없어요. 첫 번째가 되어 보세요!"; return; }
      if (byHard) rows = rows.slice().sort(function (a, b) { return hardOf(b) - hardOf(a); });
      info.textContent = byHard ? (rows.some(hasHard) ? "하드 점수 순 · 하드 모드에서 받은 XP" : "서버가 아직 하드 점수를 보내 주지 않아요. 내 하드 점수는 " + (S.hardXp || 0) + " 이에요.") : "XP 순 · 🔥 연속일 · 완료 레슨";
      rows.forEach(function (r, i) {
        var mine = a && String(r.nickname).toLowerCase() === String(a.nickname).toLowerCase();
        list.append(h("li", { class: "rrow" + (mine ? " me" : ""), "aria-current": mine ? "true" : null }, [
          h("span", { class: "rk", text: i < 3 ? ["🥇", "🥈", "🥉"][i] : String(i + 1) }),
          h("span", { class: "nm" }, [Mascot.el("idle", 34, "rface", mine ? null : { look: r.look || "hero.avatar.base" }), r.nickname, mine ? h("small", { text: " (나)" }) : null]),
          h("span", { class: "rs" }, byHard ? [h("b", { class: "hxp", text: hardOf(r) + " 하드" }), h("small", { text: (r.xp || 0) + " XP" })]
            : [h("b", { text: (r.xp || 0) + " XP" }), h("small", { text: "🔥" + (r.streak || 0) + " · 📘" + (r.lessons || 0) + (hasHard(r) ? " · 하드 " + hardOf(r) : "") })])]));
      });
    }
    function load2(force) {
      if (rankCache && !force) draw(rankCache);
      info.textContent = rankCache && !force ? info.textContent : "불러오는 중…";
      Net.leaderboard(50).then(function (rows) { rankCache = rows; if (document.contains(list)) draw(rows); },
        function (e) { if (document.contains(list)) { info.textContent = Net.errKo(e) + " 진행은 이 기기에 그대로 저장돼요."; if (!rankCache) list.textContent = ""; } });
      if (a) Net.me().then(function (m) {
        var el = document.getElementById("myRank"); if (!m || !el) return;
        el.textContent = "내 순위 " + (m.rank || "-") + "위";
        if (m.invited && !a.invited) { a.invited = true; Net.setAcct(a); }
      }, function () { var el = document.getElementById("myRank"); if (el) el.textContent = "내 순위 -"; });
    }
    load2(false);
  }
  function accountCard() {
    var a = Net.acct();
    var kids = [h("h3", { text: "내 계정" }), h("p", { text: a ? "닉네임: " + a.nickname + (a.invited ? " · 🎟 초대됨" : " · 초대 안 됨") : "아직 닉네임을 등록하지 않았어요." }), a ? null : joinHint()];
    var row = h("div", { class: "row", style: "margin-top:8px" });
    if (!a) row.append(h("button", { class: "btn primary", text: "닉네임 등록", onclick: rankScreen }));
    else row.append(h("button", { class: "btn ghost", text: "계정 코드 보기", onclick: function () {
      var t = h("input", { type: "text", readonly: true, value: Net.code(), class: "codebox", "aria-label": "계정 코드", onfocus: function () { this.select(); } });
      modal("이 기기 계정 코드", [h("p", { class: "sub", text: "다른 기기의 설정 → '코드 붙여넣기'에 넣으면 같은 닉네임으로 랭킹에 이어져요. 비밀번호와 같으니 남에게 보여 주지 마세요." }), t],
        [{ text: "복사", cls: "primary", fn: function () { try { navigator.clipboard.writeText(Net.code()).then(function () { toast("복사했어요"); }, function () { toast("길게 눌러 직접 복사해 주세요"); }); } catch (e) { toast("길게 눌러 직접 복사해 주세요"); } } }, { text: "닫기", cls: "ghost" }]);
    } }));
    row.append(h("button", { class: "btn ghost", text: "코드 붙여넣기", onclick: function () {
      var t = h("input", { type: "text", class: "codebox", placeholder: "계정 코드", "aria-label": "계정 코드 붙여넣기" });
      modal("계정 코드 붙여넣기", [h("p", { class: "sub", text: "다른 기기에서 '계정 코드 보기'로 얻은 코드를 넣어요. 이 기기의 닉네임은 그 계정으로 바뀌고, 학습 기록은 이 기기 것이 그대로 남아요." }), t],
        [{ text: "적용", cls: "primary", fn: function () {
          var c = Net.uncode(t.value); if (!c) return toast("코드 모양이 맞지 않아요");
          Net.me(c).then(function (m) { if (!m) throw new Error("AUTH"); Net.setAcct({ id: c.id, token: c.token, nickname: m.nickname, invited: m.invited, gift: 1 }); toast(m.nickname + " 계정으로 바꿨어요"); pushScore(); settings(); },
            function (e) { toast(Net.errKo(e)); });
        } }, { text: "취소", cls: "ghost" }]);
    } }));
    kids.push(row);
    return h("div", { class: "card" }, kids);
  }

  /* 받침이 있으면 을, 없으면 를 */
  function josaEul(w) { var c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? "을" : "를"; }
  /* "장비를 얻었다!" 연출: 어두운 화면 + 가운데 장비 pop + 아래 대화 상자(한 글자씩).
     탭: 타이핑 중이면 끝까지 → 설명과 대사 → 닫기. 동작 줄이기면 연출 없이 바로.
     all: 마지막 장비(모두 모음, v44) → 뒤에 번개와 날아다니는 리눅스 명령어 (storm) */
  function gearDialog(it, then, all, look) {
    var still = matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var pages = ["팽수는 " + it.name + josaEul(it.name) + " 얻었다!", it.line + "\n팽수: \"" + it.say + "\""], pg = 0, typing = null, shown = "";
    if (look) pages.push("새 모습! " + look + "단계 · " + Mascot.stages[look - 1].name + "\n팽수: \"" + (look === 2 ? "이제 웬만한 문제에도 당황하지 않아!" : "이제 꽥꽥이에게 내 실력을 보여 줄 때야!") + "\"");   /* 새 모습 창을 따로 띄우지 않고 마지막 쪽에 (v76) */
    var txt = h("p", { class: "rpg-text", "aria-live": "polite" }), more = h("span", { class: "rpg-more", "aria-hidden": "true", text: "▼" });
    var ov = h("div", { class: "gearget" + (still ? " still" : ""), role: "dialog", "aria-modal": "true", "aria-label": it.name + " 획득", tabindex: "-1" }, [
      h("div", { class: "gg-shine", "aria-hidden": "true" }), h("div", { class: "gg-item" }, [Mascot.icon(it.id, 150)]),
      h("div", { class: "rpgbox" }, [txt, more])]);
    function type(t) {
      clearInterval(typing); shown = t; more.hidden = true;
      if (still) { txt.textContent = t; more.hidden = false; return; }
      var n = 0; txt.textContent = "";
      typing = setInterval(function () { n++; txt.textContent = t.slice(0, n); if (n >= t.length) { clearInterval(typing); typing = null; more.hidden = false; } }, 45);
    }
    function tap() {
      if (typing) { clearInterval(typing); typing = null; txt.textContent = shown; more.hidden = false; return; }
      if (++pg < pages.length) { Sfx.play("tap"); if (look && pg === pages.length - 1) ov.querySelector(".gg-item").replaceChildren(Mascot.el("cheer", 150, "pop-in", { stage: look })); type(pages[pg]); return; }
      document.removeEventListener("keydown", key, true); ov.remove(); if (then) then();
    }
    function key(e) { if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); tap(); } }
    ov.onclick = tap; document.addEventListener("keydown", key, true);
    document.body.append(ov); ov.focus();
    if (all && !still) storm(ov);   /* 창이 붙은 뒤에 (안 붙었으면 바로 멈춤) */
    Sfx.play("fanfare"); type(pages[0]);
  }
  /* 장비를 모두 모은 순간 (v44): 번개가 치고 배운 명령어들이 뒤에서 날아다님. 창이 닫히면 저절로 멈춤.
     번쩍임은 1초에 3번 이하·밝기 0.3 이하 (광과민 안전). 동작 줄이기면 부르지 않음 */
  var STORM_CMDS = ["ls -l", "chmod 755", "systemctl enable --now", "nmcli con up", "lvextend -r", "firewall-cmd --add-port", "tar czf", "grep -r", "useradd -G", "mount -a", "chown -R", "find / -user", "restorecon -Rv", "semanage port -a", "crontab -e", "tuned-adm profile", "hostnamectl", "vgcreate", "mkswap", "chronyc sources"];
  var STORM_GAP = 340, STORM_FLASH = 0.3;   /* 번개 사이 최소 ms (→ 1초에 3번 이하), 번쩍임 최대 밝기 */
  function stormAt(n) { return [180, 900, 1500].concat([3600, 3600 + STORM_GAP + 60, 7200])[n]; }   /* 번개 시각 (ms), 그 뒤로는 없음 */
  function storm(ov) {
    var cv = h("canvas", { class: "gg-storm", "aria-hidden": "true" }), g = cv.getContext && cv.getContext("2d"); if (!g) return;
    ov.prepend(cv);
    var W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1), t0 = performance.now(), last = t0, words = [], bolts = [], flash = 0, k = 0, i;
    function fit() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function word(any) {
      var a = Math.random() * 6.283, v = 40 + Math.random() * 110;
      return { s: STORM_CMDS[Math.random() * STORM_CMDS.length | 0], x: any ? Math.random() * W : W / 2 + (Math.random() - 0.5) * 80, y: any ? Math.random() * H : H * 0.38 + (Math.random() - 0.5) * 60,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 12 + Math.random() * 11, a: 0.16 + Math.random() * 0.22, r: (Math.random() - 0.5) * 0.5, age: 0 };
    }
    function bolt() {
      var x = W * (0.15 + Math.random() * 0.7), y = 0, pts = [[x, y]], end = H * (0.42 + Math.random() * 0.2), br = [];
      while (y < end) { y += 18 + Math.random() * 26; x += (Math.random() - 0.5) * 46; pts.push([x, y]); if (Math.random() < 0.18) br.push([x, y]); }
      return { pts: pts, br: br.map(function (p) { var q = [p], bx = p[0], by = p[1], d = Math.random() < 0.5 ? -1 : 1; for (var j = 0; j < 4; j++) { by += 14 + Math.random() * 16; bx += d * (8 + Math.random() * 18); q.push([bx, by]); } return q; }), age: 0 };
    }
    function line(p, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach(function (q, j) { if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }
    fit(); for (i = 0; i < 16; i++) words.push(word(true));
    addEventListener("resize", fit);
    (function tick(now) {
      if (!ov.isConnected) { removeEventListener("resize", fit); return; }
      var dt = Math.min(50, now - last), t = now - t0; last = now;
      if (stormAt(k) !== undefined && t >= stormAt(k)) { bolts.push(bolt()); flash = STORM_FLASH * (k % 3 === 2 ? 0.6 : 1); if (k !== 1 && k !== 4) Sfx.play("thunder"); k++; }
      g.clearRect(0, 0, W, H);
      g.textAlign = "center"; g.textBaseline = "middle";
      words.forEach(function (w, j) {
        w.age += dt; w.x += w.vx * dt / 1000; w.y += w.vy * dt / 1000;
        if (w.x < -160 || w.x > W + 160 || w.y < -40 || w.y > H + 40) words[j] = word(false);
        g.save(); g.globalAlpha = w.a * Math.min(1, w.age / 400); g.translate(w.x, w.y); g.rotate(w.r); g.font = "700 " + w.z + "px ui-monospace, Menlo, Consolas, monospace"; g.fillStyle = "#9fd4ff"; g.fillText(w.s, 0, 0); g.restore();
      });
      bolts = bolts.filter(function (b) { b.age += dt; return b.age < 320; });
      bolts.forEach(function (b) {
        var a = b.age < 60 ? 1 : 1 - (b.age - 60) / 260; g.save(); g.globalAlpha = a; g.lineJoin = "round"; g.shadowColor = "#8fc8ff"; g.shadowBlur = 18;
        line(b.pts, 6, "rgba(143,200,255,.55)"); line(b.pts, 2.4, "#ffffff"); b.br.forEach(function (q) { line(q, 1.4, "#dff0ff"); }); g.restore();
      });
      if (flash > 0.005) { g.fillStyle = "rgba(220,235,255," + flash.toFixed(3) + ")"; g.fillRect(0, 0, W, H); flash *= Math.exp(-dt / 70); }
      requestAnimationFrame(tick);
    })(t0);
  }
  function itemGet(ui) {
    var it = Mascot.items[ui]; if (!it) return;
    var n = ownedCount(), up = Mascot.stageOf(n) > Mascot.stageOf(n - 1);
    var ending = function () { if (allUnits() && !S.seenEnd) playEnding(); };
    if (document.querySelector(".gearget")) return;
    gearDialog(it, function () { home(); ending(); }, n >= Mascot.items.length, up ? Mascot.stageOf(n) : 0);
  }
  /* 엔딩을 끝까지 보면 킹카 스킨 해금 (처음 한 번은 바로 입혀 줌) */
  function endingDone() {
    var first = !S.seenEnd; S.seenEnd = true;
    /* 엔딩을 처음 본 뒤 한 번: 하드 모드가 열렸다는 안내 */
    var hardNews = allUnits() && !S.hardNews; if (hardNews) S.hardNews = 1;
    save();
    if (first) setTimeout(function () { toast("👑 금왕관이 생겼어요! 장비 탭의 팽수가 킹카 모습이 돼요"); }, 50);
    if (hardNews) setTimeout(function () { popped = true; modal("🔥 하드 모드가 열렸어요!", [h("p", { text: "학습 탭 맨 위의 [기본 | 하드] 스위치에서 '하드'를 누르면 길 전체가 하드 모드로 바뀌어요. 단계 안내 없이 값이 매번 바뀌는 실전 문제예요. 힌트 없이 절반 이상 풀면 💛 황금 상자, 퍼펙트면 🌟 히든 상자!" })], [{ text: "좋아요", cls: "primary" }]); }, 120);
  }
  function playEnding() { Story.play(Story.ENDING, function () { endingDone(); home(); }, "엔딩"); }
  /* ───── 장비 탭: 레이어 아바타 ───── */
  var gearSpark = false;
  /* 전설 옷 이펙트 (v29, js/wearfx.js). 장비 화면에서만. 입기와 저장은 이미 끝난 뒤라 언제 멈춰도 괜찮음.
     wearNext: 다음 장비 화면에서 틀 것 {id, old 바뀌기 전 모습, short 상자에서 막 나옴}. 화면이 바뀌면 screen() 이 stopWear() */
  var wearNow = null, wearNext = null, wearTap = null;
  function stopWear() {
    if (wearTap) { document.removeEventListener("click", wearTap, true); document.removeEventListener("keydown", wearTap, true); wearTap = null; }
    if (wearNow) { var f = wearNow; wearNow = null; f.stop(); }
  }
  /* 옷 입기. 전설이면 바뀌기 전 모습을 남겨 둠. 벗을 때는 아무것도 안 남김 */
  function wearIt(id, short) {
    var old = WearFx.has(id) ? avatarEl(220) : null, w = AV.wear(S.av, id);
    wearNext = w && old ? { id: id, old: old, short: !!short, at: Date.now() } : null;
    if (w) gearSpark = true;
    return w;
  }
  function isDark() { var t = document.documentElement.getAttribute("data-theme"); return t === "dark" || (t !== "light" && !!window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches); }
  function wearStart(main, stage, av) {
    var n = wearNext, id = S.av.cur; wearNext = null;
    if (!WearFx.has(id) || !/\.cos\./.test(AV.look(Assets.A, lookNow()).key)) return;   /* 전설 옷 효과는 그 옷 그림이 보일 때만 (v47: 꽥꽥도. 그림 없는 캐릭터는 장비 그림이라 효과 없음) */
    if (n && (n.id !== id || Date.now() - n.at > 5000)) n = null;
    try { wearNow = WearFx.play({ main: main, stage: stage, avatar: av, id: id, old: n && n.old, short: n && n.short, reduce: calm(), dark: isDark, art: cutPic, sound: Sfx, busy: function () { return !!document.querySelector(".boxov, .modal-bg, .story, .gearget"); } }); } catch (e) { wearNow = null; }
    if (!wearNow || !wearNow.playing()) return;
    window.scrollTo(0, 0);   /* 옷장은 아래쪽에 있어서, 팽수가 보이게 위로 */
    var t0 = performance.now();
    /* 연출 중 탭: 건너뜀 (누른 버튼은 그대로 눌림). 시작하자마자의 탭은 옷을 두 번 누른 것이라 버려서, 위로 올라온 화면의 다른 버튼이 안 눌리게 */
    wearTap = function (e) {
      if (!wearNow || !wearNow.playing()) return;
      if (e.type === "keydown") { if (e.key === "Escape") wearNow.skip(); return; }
      if (document.querySelector(".boxov, .modal-bg")) return;
      if (performance.now() - t0 < WearFx.GUARD) { e.preventDefault(); e.stopPropagation(); return; }
      wearNow.skip();
    };
    document.addEventListener("click", wearTap, true); document.addEventListener("keydown", wearTap, true);
  }
  /* 팽수의 지금 모습 (한 곳): 입은 특별 아바타 > 킹카(엔딩 뒤 장비를 다 입었을 때) > 입고 있는 장비 수.
     장비 화면(avatarEl)과 다른 모든 화면(Mascot.getLook)이 이 값을 같이 써서 서로 다를 수 없음 */
  function lookNow() {
    var show = AV.gearClamp(S.gearShow, ownedCount());
    return { A: Assets.A, n: show, king: !!S.seenEnd && allUnits() && show === Mascot.items.length, cur: S.av.cur, ch: chNow() };
  }
  /* 지금 보이는 캐릭터 (v45): 하드 모드를 켠 동안만 고른 캐릭터 (그림이 있을 때). 기본 모드는 늘 팽수, 고른 값은 저장해 둠 */
  function chNow() { var c = AV.chOf(S.av.ch); return hardMode() && AV.charReady(Assets.A, c) ? c : "hero"; }
  function chName(c) { return AV.CHARS.filter(function (x) { return x.id === AV.chOf(c); })[0].name; }
  function charPick() {
    var hard = hardMode(), now = chNow(), row = h("div", { class: "chpick", role: "group", "aria-label": "캐릭터 고르기" });
    AV.CHARS.forEach(function (c) {
      var ready = AV.charReady(Assets.A, c.id), open = c.id === "hero" || hard && ready, on = now === c.id, pic = Assets.A[c.id + ".gear0"];
      row.append(h("button", { class: "chbtn" + (on ? " on" : "") + (open ? "" : " locked"), "aria-pressed": String(on),
        "aria-label": c.name + (on ? ", 고름" : open ? ", 눌러서 고르기" : ", 잠김. " + (ready ? "하드 모드를 켜면 고를 수 있어요" : "그림 준비 중")),
        onclick: function () {
          endPeek();
          if (!open) { toast(!ready ? c.name + " 그림은 준비 중이에요" : hardUnlocked() ? "학습 탭에서 하드 모드를 켜면 " + c.name + (c.id === "friend" ? "을" : "이를") + " 고를 수 있어요" : HARD_LOCK_MSG); return; }
          if (!on) { S.av.ch = c.id; gearSpark = true; save(); Sfx.play("tap"); toast(c.name + (c.id === "hero" ? "로" : "으로") + " 바꿨어요"); pushScore(); reGear(); }
        } }, [pic && pic.src ? h("img", { class: "chimg", src: pic.src, alt: "", draggable: "false" }) : null, h("b", { text: c.name }), open ? null : h("small", { text: ready ? "🔒 하드" : "준비 중" })]));
    });
    var art = now === "hero" ? null : AV.charArt(Assets.A, now);
    return h("div", { class: "card chcard" }, [h("h3", { text: "캐릭터" }), row,
      h("p", { class: "sub", text: hard ? "하드 모드를 켜 둔 동안 고른 캐릭터로 보여요." + (art ? " " + chName(now) + " 그림: 장비 " + art.gear + "/" + Mascot.items.length + "단계 · 옷 " + art.cos + "/" + art.of + "벌 준비" : "")
        : "하드 모드에서 팽순·꽥꽥을 고를 수 있어요. 기본 모드에서는 팽수예요." })]);
  }
  function avatarEl(size) {
    var o = lookNow(); o.size = size;
    var e = AV.el(o), it = AV.BY[S.av.cur];
    e.setAttribute("aria-label", chName(o.ch) + " 아바타. 장비 " + o.n + "개" + (o.king ? ", 킹카 모습" : "") + (it ? ", " + it.name + " 차림" : ""));
    return e;
  }
  /* 옷 그림: 지금 캐릭터의 그림, 없으면 팽수 그림 (준비 중 표시) */
  function cosArt(it) { return Assets.A[AV.picOf(it, AV.cosReady(Assets.A, it, chNow()) ? chNow() : "hero")]; }
  function cosIcon(it, size) {
    var a = cosArt(it);   /* 전신 그림을 작게 */
    if (a && a.src) return h("img", { class: "cosic", src: a.src, alt: "", style: "width:" + size + "px;height:" + size + "px" });
    return h("span", { class: "cosic", "aria-hidden": "true", style: "font-size:" + Math.round(size * 0.72) + "px", text: it.emoji });
  }
  function reGear() { var y = window.scrollY; gearScreen(); if (!wearNow || !wearNow.playing()) window.scrollTo(0, y); }
  function probModal(kind) {
    var b = AV.BOXES[kind];
    function rows(list) { return h("ul", { class: "probs" }, list.filter(function (x) { return x[1]; }).map(function (x) { return h("li", { style: x[2] ? "--tc:" + x[2] : null }, [h("span", { text: x[0] }), h("b", { text: x[1] + "%" })]); })); }
    modal(boxName(kind, 38, " 확률"), [h("h3", { class: "probh", text: "등급 확률" }),
      rows(AV.TIERS.map(function (t, i) { return [t.name, b.w[i] / 10, t.color]; })),
      h("p", { class: "sub", text: "같은 등급끼리는 확률이 같아요" + (AV.ITEMS.some(function (it) { return it.w > 1; }) ? " (새해 한복은 1월 2일부터 다른 영웅 옷보다 2배)." : ".") + (b.least ? " 없는 옷이 있으면 늘 새 옷이 나와요. 희귀 이상만 나오고, 희귀 이상을 모두 모았으면 남은 고급·일반 옷이 나와요." : b.newOnly ? " 없는 옷이 있으면 늘 새 옷이 나와요. 그 등급을 다 모았으면 한 단계 낮은 등급에서, 그래도 없으면 높은 등급에서 나와요." : " 이미 가진 옷이 나오면 점수(하드 XP)와 조각 1개를 받아요.") }),
      h("p", { class: "sub", text: "모두 모으면 상자마다 하드 +" + AV.dupRange(b.w) + " XP 를 받아요." })].filter(Boolean), [{ text: "닫기", cls: "primary" }]);
  }
  /* 상자 그림: box.<종류>.webp 가 있으면 그것(목록·받는 법·획득 창). 없으면 목록은 이모지, 큰 자리(drawn)는 대신 그린 상자 */
  function boxPic(kind, open) { var a = Assets.A["box." + kind + (open ? ".open" : "")]; return a && a.src ? a.src : null; }
  function boxIcon(kind, size, drawn) {
    var sm = Assets.A["box." + kind + ".s"], src = size <= 80 && sm && sm.src || boxPic(kind), st = "width:" + size + "px;height:" + size + "px";
    if (src) return h("img", { class: "boxic pic", src: src, alt: "", style: "width:" + size + "px;height:" + (size <= 80 && sm && sm.src ? size : Math.round(size * 0.76)) + "px" });   /* 큰 그림의 위쪽은 뚜껑이 열릴 빈자리라 잘라 냄. 작은 그림은 이미 딱 맞게 잘려 있음 */
    if (drawn) { var d = BoxFx.drawn(kind), c = document.createElement("canvas"), g = c.getContext && c.getContext("2d"); if (g) { c.width = c.height = 512; g.drawImage(d, 0, 0); c.className = "boxic"; c.setAttribute("style", st); return c; } }
    return h("span", { class: "boxem", "aria-hidden": "true", text: AV.BOXES[kind].emoji });
  }
  /* 글 속의 상자 이름: 작은 그림(없으면 이모지) + 이름 */
  function boxName(kind, size, tail) { var b = AV.BOXES[kind]; return [boxPic(kind) ? boxIcon(kind, size || 30) : b.emoji, " " + b.name + (tail || "")]; }
  function calm() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  /* 결과 내용 (상자 열기·행운 룰렛·관리자 보기가 같이 씀): "팽수는 [희귀] ○○을 얻었다!" + 입어 보기 */
  function fillPrize(ov, r, close) {
    var it = r.item, ti = AV.TI[r.tier.id];
    ov.classList.add("t-" + r.tier.id);
    ov.style.setProperty("--tc", r.tier.color);
    ov.append.apply(ov, [h("div", { class: "prize" }, [cosIcon(it, 264)]),
      ti === 4 && !r.dup ? h("p", { class: "legendband", text: "✨ 전설 등장! ✨" }) : null,
      r.dup ? h("h2", { tabindex: "-1" }, r.allDone ? ["모두 모았어요! ", h("b", { class: "tname", text: "[" + r.tier.name + "]" }), " " + it.name + " → 하드 +" + r.xp + " XP"]
        : ["이미 가진 " + it.name + josa(it.name, "이에요", "예요") + " → 중복 조각 +1"])
        : h("h2", { tabindex: "-1" }, [chName(chNow()) + josa(chName(chNow()), "은", "는") + " ", h("b", { class: "tname", text: "[" + r.tier.name + "]" }), " " + it.name + josa(it.name, "을", "를") + " 얻었다!"]),
      h("p", { class: "sub", text: r.dup ? r.tier.name : r.roulette ? "행운 룰렛! 새 특별 아바타!" : "새 특별 아바타!" }),
      h("div", { class: "row" }, [h("button", { class: "btn ghost", text: boxRun && boxRun.i < boxRun.n ? "다음 상자" : "닫기", onclick: close }),
        r.demo ? null : h("button", { class: "btn primary", "data-primary": "1", text: S.av.cur === it.id ? "입고 있어요" : "입어 보기", onclick: function () { if (S.av.cur !== it.id) wearIt(it.id, true); gearSpark = true; save(); close(); pushScore(); } })])].filter(Boolean));
  }
  /* 연출 → 결과 창. kind: 상자 종류, "none" 은 상자 없이 끝부분만(룰렛).
     - 상자 (v28, tapBox): 상자가 톡 튀어나와 기다림 → 한 번 누르면 take() 가 그때 뽑고 저장해서 결과를 돌려줌 → 연출 → 결과.
       누르기 전에 [나중에]·Esc·앱 끄기는 아무것도 바꾸지 않음 (상자 그대로). 연출은 등급을 누른 뒤에야 앎.
     - 룰렛 (showResult): 결과 r 이 이미 정해져 저장돼 있어서 기다림 없이 바로.
     연출 중 누르면(또는 Enter·Space·Esc) 결과로 건너뜀. 동작 줄이기거나 캔버스를 못 쓰면 가만히 있는 상자 → 바로 결과 (서서히 나타나기만) */
  function cutPic(n) { var a = Assets.A["cut." + n]; return a && a.src ? a.src : null; }
  function prizeOpt(r) { return { tier: r.tier.id, dup: !!r.dup, scene: r.scene === undefined ? r.item.id : r.scene, pic: (cosArt(r.item) || {}).src, emoji: r.item.emoji }; }
  function showResult(r, kind, after) { return boxStage(kind, r, null, after); }
  function tapBox(kind, take, after) { return boxStage(kind, null, take, after); }
  function boxStage(kind, r, take, after) {
    var bx = AV.BOXES[kind], fx = null, ready = false, t0 = performance.now(), wait = !r, tapEls = [];
    var ov = h("div", { class: "boxov open", role: "dialog", "aria-modal": "true", "aria-label": bx ? bx.name + " 열기" : "행운 룰렛 결과", tabindex: "-1" });
    var hush = null, openEl = null;
    if (boxRun && boxRun.n > 1) ov.append(h("p", { class: "boxno", "aria-label": "상자 " + boxRun.n + "개 중 " + boxRun.i + "번째", text: boxRun.i + " / " + boxRun.n }));
    function end() { if (fx) fx.stop(); if (hush) hush(); ov.remove(); if (after) after(); }
    ov._drop = function () { if (fx) fx.stop(); if (hush) hush(); ov.remove(); afterBoxOv = null; boxRun = null; };
    function show() { ready = true; ov.classList.remove("wait"); ov.classList.add("go"); ov.querySelector("h2").focus(); }
    function plain() { if (ready) return; if (!ov.querySelector(".prize")) fillPrize(ov, r, end); ov.classList.add("still"); if (kind === "gift" || kind === "bok") hush = Sfx.play(kind === "bok" ? "arirang" : "carol", 0, 3.2); else Sfx.play(AV.TI[r.tier.id] >= 2 ? "fanfare" : "ok"); show(); }
    function still() { var b = ov.querySelector(".tapbox"); ov.classList.add("still"); if (wait && b) b.prepend(h("span", { class: "stillbox" }, [boxIcon(kind, 230, true)])); }
    /* 상자를 누름. 튀어나오는 동안(0.25초)의 탭은 '열기'를 두 번 누른 것일 수 있어서 무시. 한 번만 통함 */
    function tap() {
      if (!wait || performance.now() - t0 < 250) return;
      wait = false;
      r = take(); if (!r) return end();
      tapEls.forEach(function (e) { e.remove(); }); ov.focus();
      if (fx) ov.append(openEl = h("p", { class: "opening", role: "status" }, [h("b", { text: "열리는 중…" }), h("small", { text: "기다리면 결과가 나와요" })]));   /* 한 번만 누르면 된다는 걸 알려 줌 (v70) */
      if (!fx) { Sfx.play("boxtap"); return plain(); }
      try { fx.go(prizeOpt(r)); } catch (e) { fx.stop(); fx = null; return plain(); }
      /* 화면이 가려지거나 아주 느린 기기에서 그림이 멈춰 있으면 결과를 바로 보여 줌 (v70) */
      setTimeout(function () { if (ready || !fx || !document.contains(ov)) return; fx.stop(); fx = null; if (openEl) { openEl.remove(); openEl = null; } plain(); }, (fx.plan && fx.plan.total || 6000) * 1.5 + 4000);
    }
    ov.onclick = function () { if (fx && !wait && !ready) fx.skip(); };
    ov.onkeydown = function (e) {
      var ok = e.key === "Enter" || e.key === " ", later = e.target.closest && e.target.closest(".taplater");
      if (wait) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); } else if (ok) { e.stopPropagation(); if (e.repeat || !later) e.preventDefault(); if (!e.repeat && !later) tap(); } }
      else if (!ready && (ok || e.key === "Escape")) { e.preventDefault(); e.stopPropagation(); if (!e.repeat && fx) fx.skip(); }
      else if (ready && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
      else if (e.key === "Enter") e.stopPropagation();   /* 뒤 화면의 큰 버튼이 눌리지 않게 */
    };
    if (wait) {
      var hit = h("button", { class: "tapbox", "aria-label": bx.name + " 열기. 상자를 한 번 눌러요", onclick: function (e) { e.stopPropagation(); tap(); } }, [h("span", { class: "taphint", "aria-hidden": "true", text: "상자를 톡!" })]);
      hit.onpointerdown = function () { if (fx && performance.now() - t0 >= 250) fx.press(true); };
      hit.onpointerup = hit.onpointerleave = hit.onpointercancel = function () { if (fx) setTimeout(function () { if (fx) fx.press(false); }, 60); };
      tapEls = [hit, h("button", { class: "btn ghost taplater", text: "나중에", onclick: function (e) { e.stopPropagation(); end(); } })];
      ov.append(tapEls[0], tapEls[1]);
    }
    document.body.append(ov); (tapEls[0] || ov).focus();
    if (!calm()) try {
      var o = { host: ov, kind: kind, wait: wait, closed: bx && boxPic(kind), open: bx && boxPic(kind, true), art: cutPic, sound: Sfx,
        onReveal: function () { if (openEl) { openEl.remove(); openEl = null; } ov.classList.add("wait"); fillPrize(ov, r, end); return ov.querySelector(".prize"); }, onDone: show,
        onError: function () { fx = null; if (wait) still(); else plain(); } };
      if (r) { var p = prizeOpt(r); for (var k in p) o[k] = p[k]; }
      fx = BoxFx.play(o);
    } catch (e) { fx = null; }
    if (!fx) { if (wait) still(); else plain(); }
    return fx;
  }
  /* 행운 룰렛: 누르는 순간 결과를 정해 저장 → 판이 돌다 그 아이템 칸에서 멈춤 → 결과 화면. 동작 줄이기면 판 없이 바로.
     판·테두리·배경은 js/wheelfx.js. 화면을 누르면 바로 결과로 */
  function wheelColors() { return AV.ITEMS.map(function (x) { return AV.TIERS[AV.TI[x.tier]].color; }); }
  function spinRoulette() {
    var r = AV.roulette(S.av); if (!r) return;
    save();
    function had(x) { return S.av.own[x.id] && x !== r.item; }
    function done() { if (document.querySelector(".av-stage")) reGear(); }
    if (calm()) return showResult(r, "none", done);
    var cells = AV.ITEMS, ti = cells.indexOf(r.item), land = WheelFx.landing(cells.length, ti, Math.random());
    var rim = Math.round(Math.min(innerWidth - 12, 400, Math.max(260, innerHeight - 250)));
    var ov = h("div", { class: "boxov wheelov", role: "dialog", "aria-modal": "true", "aria-label": "행운 룰렛", tabindex: "-1" });
    /* 칸 = 옷 목록 그대로. 바탕은 등급 색, 이미 가진 옷은 흐리게 (거기엔 안 멈춤) */
    var w = WheelFx.make({ rim: rim, colors: wheelColors(), pic: artSrc, icon: function (i, px) { return cosIcon(cells[i], px); }, had: function (i) { return had(cells[i]); }, lights: true });
    ov.append(h("h2", { text: "행운의 룰렛" }), w.el, h("p", { class: "sub", text: "중복 조각 " + AV.ROULETTE_COST + "개를 썼어요" }));
    document.body.append(ov); ov.focus();
    var sky = WheelFx.sky(ov, w.el, rim), over = false;
    Sfx.play("tap"); BoxFx.preload(cutPic);   /* 전설이면 나올 장면 그림을 도는 동안 */
    function fin() { if (over || !ov.isConnected) return; over = true; sky.end && sky.end(); ov.remove(); showResult(r, "none", done); }
    setTimeout(function () { w.el.classList.add("spin"); w.wheel.style.transform = "rotate(" + land + "deg)"; sky.spin(); ov.onclick = fin; }, 500);
    setTimeout(function () { if (over) return; w.win(ti); sky.stop(); Sfx.play("ok"); }, 4000);
    setTimeout(fin, 5200);
  }
  function artSrc(id) { var a = Assets.A[id]; return a && a.src ? a.src : null; }
  /* 룰렛 칸: 늘 보임. 작은 룰렛 그림 + 조각 n/3 + 규칙 한 줄 */
  function rouletteCard() {
    var sh = S.av.dupShards || 0, cost = AV.ROULETTE_COST, ready = AV.rouletteReady(S.av), all = !AV.missing(S.av).length, i, st = [];
    for (i = 0; i < cost; i++) st.push(svg("shard" + (i < sh ? " on" : ""), 26, '<path class="a" d="M12 2.4c.7 0 1 .5 1.3 1.1l2 4.4 4.8.6c1.3.2 1.7 1.3.8 2.2l-3.500 3.400.9 4.800c.2 1.200-.8 1.900-1.900 1.300L12 17.800l-4.400 2.400c-1.100.6-2.100-.1-1.900-1.300l.9-4.800-3.500-3.400c-.9-.9-.5-2 .8-2.200l4.800-.6 2-4.400c.3-.6.6-1.100 1.300-1.100z"/><path class="b" d="M8.200 10.200c1-.3 2.100-.4 2.600-1.600l1-2.200"/>'));
    return h("div", { class: "card roul" }, [
      h("div", { class: "roultop" }, [h("span", { class: "roulpic", "aria-hidden": "true" }, [WheelFx.make({ rim: 112, colors: wheelColors(), pic: artSrc }).el]),
        h("div", null, [h("h3", { class: "shardn", text: "중복 조각 " + sh + "/" + cost }), h("div", { class: "shards", "aria-hidden": "true" }, st)])]),
      h("p", { class: "sub", text: "중복 조각을 " + cost + "개 모으면 새로운 아바타를 드려요. " + (all ? "지금은 모두 모아서, 새 옷이 추가되면 돌릴 수 있어요." : "조각은 상자에서 이미 가진 옷이 나오면 1개씩 받아요.") }),
      h("button", { class: "btn primary", disabled: ready ? null : true, "aria-label": "행운 룰렛 돌리기, 중복 조각 " + cost + "개 사용. 지금 " + sh + "개", onclick: function () { endPeek(); spinRoulette(); } }, ["룰렛 돌리기"])]);
  }
  /* 상자 열기 (v28): 상자가 나와서 기다림 → 누르는 순간 뽑아서 저장하고 나서 연출. 누르기 전엔 상자가 그대로 있고,
     누른 뒤엔 앱을 닫아도 받은 것을 잃지 않고, 다시 뽑을 수도 없음. 다른 상자가 열려 있으면 무시 */
  function openBox(i) {
    if (document.querySelector(".boxov")) return;
    var b = S.av.boxes[i]; if (!b) return;
    tapBox(b.k, function () {
      var at = S.av.boxes.indexOf(b); if (at < 0) return null;
      var r = AV.open(S.av, at);
      if (r.dup) S.hardXp = (S.hardXp || 0) + r.xp;
      save();
      return r;
    }, function () {
      if (document.querySelector(".av-stage")) reGear();
      boxChip();
      if (afterBoxOv) { var f = afterBoxOv; afterBoxOv = null; setTimeout(f, 200); }
    });
  }
  function gearScreen() {
    var s = screen("tabbed"), n = ownedCount(), cn = AV.count(S.av);
    s.append(statsBar(), h("h1", { text: "장비" }));
    var av = avatarEl(220);
    var stage = h("div", { class: "av-stage" + (gearSpark && !WearFx.has(S.av.cur) ? " spark" : "") }, [av, gearSpark && !WearFx.has(S.av.cur) ? h("span", { class: "sparkle", "aria-hidden": "true" }) : null]);
    gearSpark = false;
    s.append(h("div", { class: "av-wrap" }, [stage, h("p", { class: "bubble av-count", text: "장비 " + n + "/" + Mascot.items.length + " · 특별 아바타 " + cn + "/" + AV.ITEMS.length })]));
    s.append(charPick());

    /* 1. 클리어 장비 */
    s.append(h("h2", { class: "sec", text: "클리어 장비" }), h("p", { class: "sub", text: "유닛 최종 평가를 통과할 때마다 하나씩 얻어요. 모은 개수만큼 " + chName(chNow()) + "의 모습이 바뀌어요." }));   /* 지금 보이는 캐릭터 이름 (v48) */
    var grid = h("div", { class: "gear-grid" });
    Mascot.items.forEach(function (it, i) {
      var have = owned(it.id), show = AV.gearClamp(S.gearShow, n), on = have && i + 1 <= show;
      grid.append(h("button", { class: "gear" + (have ? (on ? " worn" : " off") : " locked"), disabled: have ? null : true, "aria-pressed": have ? String(on) : null,
        "aria-label": have ? it.name + (on ? ", 입음. 눌러서 벗기" : ", 벗음. 눌러서 입기") : it.name + ", 잠김. 유닛 " + (i + 1) + " 최종 평가를 통과하면 얻어요",
        onclick: function () {
          endPeek();
          /* 단계식 입기/벗기. 특별 아바타를 입고 있으면 먼저 벗고 장비 모습으로 */
          if (S.av.cur) { AV.wear(S.av, S.av.cur); }
          var r = AV.gearTap(S.gearShow, n, i + 1); S.gearShow = r.show; save();
          var offN = r.off.map(function (k) { return Mascot.items[k - 1].name; });
          toast(r.show >= i + 1 ? it.name + josa(it.name, "을", "를") + " 입었어요" : offN.length ? offN.join(", ") + "도 함께 벗었어요" : it.name + josa(it.name, "을", "를") + " 벗었어요");
          reGear();
        } },
        [have ? Mascot.icon(it.id, 44) : h("span", { class: "lock", "aria-hidden": "true", text: "🔒" }), h("b", { text: have ? it.name : "???" }), h("small", { text: have ? (on ? "입음" : "벗음") : "유닛 " + (i + 1) + " 최종 평가" })]));
    });
    /* 금왕관: 엔딩을 본 뒤 열리는 칸. 이때 아바타는 킹카 그림 */
    var cr = Mascot.crown;
    grid.append(h("button", { class: "gear crown" + (S.seenEnd ? " worn" : " locked"), disabled: S.seenEnd ? null : true,
      "aria-label": S.seenEnd ? cr.name + ", 모음. 눌러서 설명 보기" : cr.name + ", 잠김. 엔딩을 보면 열려요",
      onclick: function () { modal(cr.name, [h("div", { class: "itemget" }, [Mascot.icon(cr.id, 96), h("p", { text: cr.line }), h("p", { class: "say", text: "팽수: \"" + cr.say + "\"" }), h("p", { class: "sub", text: "엔딩 보상 · 킹카 팽수 모습" })])], [{ text: "닫기", cls: "primary" }]); } },
      [S.seenEnd ? Mascot.icon(cr.id, 44) : h("span", { class: "lock", "aria-hidden": "true", text: "🔒" }), h("b", { text: S.seenEnd ? cr.name : "???" }), h("small", { text: S.seenEnd ? "엔딩 보상" : "엔딩" })]));
    s.append(grid);

    /* 2. 선물 상자: 열지 않은 상자 + 받는 법 (상자가 0개면 받는 법만) */
    s.append(h("h2", { class: "sec", text: "선물 상자" }));
    if (S.av.boxes.length) {
      setTimeout(BoxFx.warm, 400);
      var bc = h("div", { class: "card boxes" }, [h("h3", { text: "열지 않은 상자 " + S.av.boxes.length + "개" })]), br = h("div", { class: "boxrow" });
      S.av.boxes.forEach(function (b, i) { var x = AV.BOXES[b.k]; br.append(h("button", { class: "minibox", style: "--bc:" + x.color, "aria-label": x.name + " 열기", onclick: function () { endPeek(); openBox(i); } }, [boxIcon(b.k, 60), h("small", { text: x.name })])); });
      bc.append(br); s.append(bc);
    }
    var att = S.streak > 0 && S.streak % 7 === 0 && S.lastDay === day(0) ? 7 : S.streak % 7, dayN = S.av.day === day(0) ? S.av.dayN : 0, t0 = day(0);
    /* 매일 세 가지: [이름, 오늘 받았는지] */
    var daily = [["첫 레슨 끝내기", S.av.dayFirst === t0], ["복습 한 번 끝내기", S.av.dayRev === t0], ["레슨 3개 끝내기 " + Math.min(3, dayN) + "/3", S.av.dayBox === t0]];
    /* 받는 법: 상자별 한 줄. 진행은 조건 아래에 작게, 줄을 누르면 확률표 */
    var how = h("div", { class: "card howto" }, [h("h3", { text: "상자 받는 법" }), h("p", { class: "sub", text: "줄을 누르면 확률을 볼 수 있어요. 일 년 내내 나와요." })]);
    var ge = AV.eventOn(KDay.wall());
    var hu = hardUnlocked(), later = hu ? null : h("small", { class: "howlater", text: "(하드는 기본 모드를 모두 끝낸 뒤)" });
    [["normal", "매일 1개씩", LESSONBOX + " · 받은 횟수 " + AV.lessonBoxCount(S.av) + " / 최대 " + AV.LESSON_BOX_MAX, null, daily],
      ["gold", "7일 연속 출석 · 유닛 최종 평가 통과 · 하드 모드 힌트 없이 절반 이상", "출석 " + att + "/7 · 최종 평가로 받은 횟수 " + AV.examBoxCount(S.av, "gold") + " / 최대 " + AV.EXAM_BOX_MAX, later],
      ["hidden", "최종 평가 힌트 없이 전부 맞히기 · 하드 모드 퍼펙트", "최종 평가로 받은 횟수 " + AV.examBoxCount(S.av, "hidden") + " / 최대 " + AV.EXAM_BOX_MAX, later && later.cloneNode(true)]].forEach(function (r) {
      var bx = AV.BOXES[r[0]];
      how.append(h("button", { class: "howrow", "aria-label": bx.name + ": " + r[1] + (r[4] ? " " + r[4].map(function (d) { return d[0] + (d[1] ? " 오늘 받음" : ""); }).join(", ") : "") + (r[3] ? " " + r[3].textContent : "") + (r[2] ? ", " + r[2] : "") + ". 눌러서 확률 보기", onclick: function () { probModal(r[0]); } },
        [h("b", { class: "howbox" }, boxName(r[0], 32)), h("span", { class: "howwhat" }, [r[1], r[3] ? " " : "", r[3]].concat((r[4] || []).map(function (d) { return h("span", { class: "hday" + (d[1] ? " on" : "") }, [d[1] ? svg("hck", 16, CHECK) : h("i", { class: "hck" }), d[0]]); }))), r[2] ? h("small", { class: "howprog", text: r[2] }) : null]));
    });
    if (ge && ge.gift) {
      var gn = AV.BOXES[ge.gift.box].name, gp = ge.gift.md.split("-"), gw = +gp[0] + "월 " + +gp[1] + "일에 들어오기";
      how.append(h("button", { class: "howrow", "aria-label": gn + ": " + gw + ". 눌러서 확률 보기", onclick: function () { probModal(ge.gift.box); } },
        [h("b", { class: "howbox gift" }, boxName(ge.gift.box, 32)), h("span", { class: "howwhat", text: gw })]));
    }
    var jh = joinHint("howextra"); if (jh) how.append(jh);
    if (AV.missing(S.av).length) how.append(h("p", { class: "howextra", text: "중복 조각 " + AV.ROULETTE_COST + "개 → 없는 아이템 룰렛" }));
    how.append(h("p", { class: "howextra", text: "🏅 모두 모으면 상자마다 하드 +" + AV.dupRange() + " XP" }));
    s.append(how);
    /* 3. 행운의 룰렛, 4. 특별 아바타(옷장) */
    s.append(h("h2", { class: "sec", text: "행운의 룰렛" }), rouletteCard());
    s.append(h("h2", { class: "sec", text: "특별 아바타" }));
    var wd = h("div", { class: "wardrobe" });
    var chw = chNow(), hid = 0;
    AV.ITEMS.forEach(function (it) {
      if (!AV.wears(it, chw)) { hid++; return; }   /* 고른 캐릭터가 입지 않는 옷은 안 보임 (v45) */
      var have = !!S.av.own[it.id], on = S.av.cur === it.id, t = AV.TIERS[AV.TI[it.tier]], prep = have && !AV.cosReady(Assets.A, it, chNow());
      wd.append(h("button", { class: "cos" + (have ? "" : " no") + (on && !prep ? " worn" : "") + (prep ? " prep" : ""), style: "--tc:" + t.color, disabled: have ? null : true, "aria-pressed": have ? String(on) : null,
        "aria-label": have ? it.name + ", " + t.name + (prep ? ", " + chName(chw) + " 그림 준비 중이라 아직 못 입어요" : on ? ", 입음. 눌러서 벗기" : ", 눌러서 입기") : "아직 없는 " + t.name + " 아이템",
        onclick: function () { endPeek(); if (prep) { toast(chName(chNow()) + "의 " + it.name + " 그림은 준비 중이에요"); return; } var w = wearIt(it.id); save(); toast(it.name + (w ? " 입었어요" : " 벗었어요")); pushScore(); reGear(); } },
        [cosIcon(it, 96), h("b", { text: have ? it.name : "???" }), h("small", { text: prep ? "준비 중" : t.name }), S.av.seenNew[it.id] ? h("i", { class: "newdot", text: "N" }) : null]));
    });
    S.av.seenNew = {};
    s.append(h("div", { class: "card" }, [h("h3", { text: cn + "/" + AV.ITEMS.length + " 모음" }), h("p", { class: "sub", text: "한 번에 한 벌만 입어요. 다시 누르면 벗고 장비 모습으로 돌아가요." + (hid ? " " + chName(chw) + (chw === "friend" ? "이" : "이가") + " 입지 않는 옷 " + hid + "벌은 팽수로 바꾸면 보여요." : "") }), wd]));
    save();
    s.append(badgeShelf());
    s.append(h("div", { class: "card" }, [h("h3", { text: "이야기" }), Boss.won(S, LASTB) ? helmCard() : null].concat(storyText().map(function (t) { return h("p", { class: "sub", text: t }); }), [

      h("div", { class: "row storybtns", style: "margin-top:10px" }, [h("button", { class: "btn ghost", text: "오프닝 다시 보기", onclick: function () { playOpening(gearScreen); } }),
        allUnits() || S.seenEnd ? h("button", { class: "btn ghost", text: "엔딩 다시 보기", onclick: function () { Story.play(Story.ENDING, function () { if (allUnits()) endingDone(); gearScreen(); }, "엔딩"); } }) : null,
        hardUnlocked() ? h("button", { class: "btn ghost", text: "하드 이야기 다시 보기", onclick: function () { playHardStory(false, gearScreen); } }) : null, hardEndBtn(gearScreen)])]).filter(Boolean)));
    app.append(tabbar("gear"));
    wearStart(s, stage, av);
    if (Object.keys(WearFx.LIST).some(function (id) { return S.av.own[id]; })) setTimeout(function () { BoxFx.preload(cutPic); }, 300);   /* 전설 옷이 있으면 장면 그림을 미리 */
  }

  /* ───── 복습 탭 ───── */
  function reviewHome() {
    var s = screen("tabbed"), low = S.hearts < MAXH;
    s.append(statsBar(), h("div", { class: "revtop", id: "revTop" }), h("h1", { text: "복습" }),
      h("p", { class: "sub", text: "복습은 하트를 쓰지 않아요." }));
    var ban = Assets.A["art.hero-scene"], top = s.querySelector("#revTop");
    if (ban && ban.src) top.append(h("div", { class: "banner gearban" }, [h("img", { src: ban.src, alt: "파란 망토를 두른 팽수가 앞을 바라보는 그림. 멀리 황제펭귄과 팽순이 보여요.", onerror: function () { this.parentNode.remove(); } }),
      h("p", { class: "ban-bubble", text: "팽순아, 기다려! 금방 구하러 갈게!" })]));
    var pool = reviewPool(), wi = wrongInfo();
    function card(kind, title, sub, xp, extra, cls) {
      s.append(h("button", { class: "card revcard" + (cls || ""), onclick: function () { startReview(kind); } }, [h("h3", null, title), h("span", { class: "sub", text: sub }), extra || null]));
    }
    card("wrong", ["오답 복습", low ? h("span", { class: "hbadge", text: "♥+3" }) : null],
      wi.wrong ? "틀린 문항 " + wi.items.length + "개 · 지금 유닛에서 틀린 것부터" : (Object.keys(S.miss).length ? "틀린 문항을 모두 복습했어요 · '" : "아직 틀린 문항이 없어서 '") + stageInfo().title + "' 문항 " + wi.items.length + "개" + (low ? " · 끝내면 하트 +3" : ""), 4, null, low ? " stagecard" : "");
    card("mix", ["랜덤 복습"], (S.done[ORDER[0]] ? "완료한 레슨" : "열린 레슨") + " " + pool.ls.length + "개에서 8문제" + (S.set.typing ? "" : " + 짝 맞추기"), 4);
    card("challenge", ["직접 입력 도전"], "8문제 모두 직접 입력", 6, h("p", { class: "promo" + (low ? " hot" : ""), text: "✨ 힌트 2개까지만 보고 맞히면 문제마다 ♥+1" }));
    s.append(noteCard());
    app.append(tabbar("review"));
  }
  /* 오답 노트: 기본/하드 두 칸. 항목마다 다시 풀기·지우기 */
  var noteTab = "basic";
  function noteCard() {
    var c = h("div", { class: "card hnote" }), body = h("div");
    var seg = h("div", { class: "seg", role: "tablist", "aria-label": "오답 노트 종류" });
    [["basic", "기본"], ["hard", "하드"]].forEach(function (t) {
      seg.append(h("button", { "aria-pressed": noteTab === t[0] ? "true" : "false", role: "tab", "aria-selected": noteTab === t[0] ? "true" : "false", text: t[1], onclick: function () { noteTab = t[0]; c.replaceWith(noteCard()); } }));
    });
    c.append(h("h3", { class: "icb" }, ico(FIRE, "오답 노트", 22)), seg, body);
    if (noteTab === "hard") hardRows(body);
    else {
      var weak = weakItems();
      body.append(h("p", { class: "sub", text: weak.length ? "많이 틀린 문항부터 보여요. 맞히면 틀린 횟수가 1씩 줄어요." : "레슨과 복습에서 틀린 문항이 여기에 남아요. 지금은 비어 있어요." }));
      weak.slice(0, 20).forEach(function (it) {
        body.append(h("div", { class: "hrow" }, [h("div", null, [h("b", { text: it.q }), code(it.a), h("small", { text: "문제 " + it.n + " · 틀림 " + S.miss[it.id] })]),
          h("button", { class: "btn ghost small", "aria-label": it.q + " 다시 풀기", text: "다시 풀기", onclick: function () { startReview("one", it); } }),
          h("button", { class: "btn ghost small", "aria-label": it.q + " 노트에서 지우기", text: "지우기", onclick: function () { S.miss[it.id] = 0; save(); c.replaceWith(noteCard()); } })]));
      });
    }
    return c;
  }
  /* ───── 용어 사전 ───── */
  function dictContent(container, autofocus) {
    var inp = h("input", { class: "search", type: "search", placeholder: "명령, 옵션, 뜻으로 찾기 (예: -G, 그룹)", "aria-label": "용어 찾기", autocomplete: "off", autocapitalize: "none", spellcheck: "false" });
    var list = h("div");
    container.append(inp, list);
    function draw() {
      var q = inp.value.trim().toLowerCase(); list.textContent = "";
      var any = false;
      LESSONS.forEach(function (l) {
        var ts = l.terms.filter(function (t) { return !q || (t[0] + " " + t[1]).toLowerCase().indexOf(q) >= 0; });
        var cmds = q ? l.s.filter(function (it) { return (it.a + " " + it.q).toLowerCase().indexOf(q) >= 0; }) : [];
        if (!ts.length && !cmds.length) return;
        any = true;
        var c = h("div", { class: "card" }, [h("h3", { text: "문제 " + l.n + " · " + l.t })]);
        var d = h("div", { class: "terms" });
        ts.forEach(function (t) { d.append(h("div", { class: "term" }, [code(t[0]), h("span", { text: t[1] })])); });
        cmds.forEach(function (it) { d.append(h("div", { class: "term" }, [code(it.a), h("span", { text: it.q })])); });
        c.append(d);
        list.append(c);
      });
      var gs = GLOSS.filter(function (t) { return !q || (t[0] + " " + t[1]).toLowerCase().indexOf(q) >= 0; });
      if (gs.length) {
        any = true;
        var gc = h("div", { class: "card" }, [h("h3", { text: "공통 명령과 옵션" })]), gd = h("div", { class: "terms" });
        gs.forEach(function (t) { gd.append(h("div", { class: "term" }, [code(t[0]), h("span", { text: t[1] })])); });
        gc.append(gd); list.append(gc);
      }
      if (!any) list.append(h("p", { class: "sub", style: "margin-top:12px", text: "찾는 용어가 없어요." }));
    }
    inp.addEventListener("input", draw);
    draw();
    if (autofocus) inp.focus();
  }
  function dictScreen() {
    var s = screen("tabbed");
    s.append(statsBar(), h("h1", { text: "용어 사전" }), h("p", { class: "sub", text: "20문제에 나오는 명령과 옵션의 뜻. 문제를 풀다가도 사전 버튼으로 열 수 있어요." }));
    var box = h("div"); s.append(box); dictContent(box, false);
    app.append(tabbar("dict"));
  }
  function dictOverlay() {
    var box = h("div");
    modal("용어 사전", [box], [{ text: "닫기", cls: "primary" }]);
    dictContent(box, false);
    var hint = h("p", { class: "sub", style: "margin:4px 0 8px", text: "사전은 언제 봐도 XP 가 줄지 않아요." });
    box.prepend(hint);
  }

  /* ───── 설정 ───── */
  /* 앱으로 설치: 크롬은 설치 창을 바로 띄우고, 안 되면 방법을 글로 안내 */
  var installEvt = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvt = e; });
  window.addEventListener("appinstalled", function () { installEvt = null; toast("📲 홈 화면에 팽수링고를 설치했어요!"); });
  function isApp() { return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  function installCard() {
    var c = h("div", { class: "card" }, [h("h3", { text: "📲 앱으로 설치" })]);
    if (isApp()) { c.append(h("p", { class: "sub", text: "지금 앱으로 쓰고 있어요. 홈 화면의 팽수 아이콘으로 바로 들어올 수 있어요." })); return c; }
    var ua = navigator.userAgent || "", kakao = /KAKAOTALK/i.test(ua), ios = /iPhone|iPad|iPod/i.test(ua);
    c.append(h("p", { class: "sub", text: "홈 화면에 팽수 아이콘을 만들어 두면 주소 없이 바로 열려요." }));
    if (installEvt && !kakao) c.append(h("button", { class: "btn primary", style: "margin-top:8px", text: "홈 화면에 설치", onclick: function () {
      var e = installEvt; installEvt = null; e.prompt(); (e.userChoice || Promise.resolve()).then(function () { settings(); }); } }));
    else c.append(h("p", { class: "sub", style: "margin-top:6px", text: kakao ? "카카오톡 안에서는 설치가 안 돼요. 오른쪽 아래 점 세 개 메뉴에서 '다른 브라우저로 열기'로 크롬이나 사파리에서 연 다음 여기서 설치해 주세요."
      : ios ? "사파리 아래쪽의 공유 버튼을 누르고 '홈 화면에 추가'를 눌러 주세요."
      : "크롬 오른쪽 위 점 세 개 메뉴에서 '홈 화면에 추가' 또는 '앱 설치'를 눌러 주세요." }));
    return c;
  }
  function settings() {
    var s = screen("tabbed");
    s.append(statsBar(), h("h1", { text: "설정" }));
    var seg = h("div", { class: "seg", role: "group", "aria-label": "화면 테마" });
    [["system", "기기 설정"], ["light", "라이트"], ["dark", "다크"]].forEach(function (t) {
      seg.append(h("button", { "aria-pressed": S.set.theme === t[0] ? "true" : "false", text: t[1], onclick: function () { S.set.theme = t[0]; save(); applyTheme(); settings(); } }));
    });
    s.append(accountCard());
    s.append(h("div", { class: "card" }, [h("h3", { text: "화면 테마" }), seg]));
    s.append(installCard());
    function toggle(key, title, desc) {
      var id = "opt-" + key;
      var cb = h("input", { type: "checkbox", id: id, checked: S.set[key] ? true : null, onchange: function () { S.set[key] = cb.checked; save(); toast(title + (cb.checked ? " 켬" : " 끔")); if (key === "sound" && cb.checked) Sfx.play("ok"); } });
      return h("label", { class: "opt", for: id }, [h("span", { class: "t" }, [title, h("small", { text: desc })]), cb]);
    }
    s.append(h("div", { class: "card" }, [h("h3", { text: "학습" }),
      toggle("typing", "직접 입력 도전 모드", "모든 문제를 직접 입력으로 내요 (짝 맞추기 제외)"),
      toggle("unlockAll", "모든 레슨 열기", "순서와 상관없이 원하는 문제부터 공부해요. 하드 모드는 기본 모드를 다 끝내야 열려요")]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "스토리" }), h("div", { class: "row storybtns" }, [
      h("button", { class: "btn ghost", text: "오프닝 다시 보기", onclick: function () { playOpening(settings); } }),
      hardUnlocked() ? h("button", { class: "btn ghost", text: "하드 이야기 다시 보기", onclick: function () { playHardStory(false, settings); } }) : null, hardEndBtn(settings),
      h("button", { class: "btn ghost", text: "장비 화면", onclick: gearScreen })])]));
    var nw = newsNow();
    if (nw) s.append(h("div", { class: "card" }, [h("h3", { text: "📢 공지" }), h("button", { class: "btn ghost", text: nw.news.title, onclick: function () { showNews(nw); } })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "소리" }),
      toggle("sound", "효과음", "조각·선택지 누를 때, 정답·오답, 힌트, 레슨 완료 소리"),
      h("div", { class: "opt" }, [h("span", { class: "t" }, ["배경음 크기", h("small", { text: "기본 모드와 하드 모드에 같이 적용돼요. 0 이면 조용해요." })])]), bgmSlider(), window.Bgm && window.indexedDB ? bgmBasic() : null, window.Bgm && window.indexedDB ? bgmFile() : null, window.Voice ? voiceSlider() : null]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "내 기록" }),
      h("p", { text: "총 " + S.xp + " XP · 연속 " + S.streak + "일 · 완료 레슨 " + Object.keys(S.done).length + "/20 · 하트 " + S.hearts + "/" + MAXH }),
      /* 진행 초기화는 관리자 테스트판에만 (v78) */
      window.ADMIN ? h("button", { class: "btn danger", style: "margin-top:10px", text: "진행 초기화", onclick: function () {
        modal("진행을 모두 지울까요?", [h("p", { text: "XP, 연속 학습일, 하트, 완료한 레슨, 틀린 기록이 모두 지워져요. 되돌릴 수 없어요. (테마·효과음 설정은 남아요)" })],
          [{ text: "취소", cls: "ghost" }, { text: "모두 지우기", cls: "danger", fn: function () { var th = S.set.theme, snd = S.set.sound, bv = S.set.bgmVol, op = S.seenOpen; S = fresh(); S.set.theme = th; S.set.sound = snd; S.set.bgmVol = bv; S.seenOpen = op; save(); clearSess(); home(); toast("진행을 초기화했어요"); } }]);
      } }) : null]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "원본 문제" }),
      h("p", { class: "sub", text: "문항은 RHCSA 기출 1~20번을 RHEL 9 기준으로 정리했어요. 시험 문제 캡처는 초대 링크로 들어온 사람에게만 보여요(앱 안에 캡처가 있으면 인터넷 없이). 풀이의 오타는 고쳐서 실었고, 각 레슨의 '풀이에서 고쳐 쓸 점'에 적어 두었어요." })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "키보드" }), h("p", { class: "sub", text: "Tab 으로 이동, Enter 로 누르기·확인·계속, 1~4 로 선택지 고르기, H 로 힌트, Esc 로 창 닫기." })]));
    if (window.ADMIN) s.append(adminCard());
    app.append(tabbar("settings"));
  }
  /* 관리자 테스트판 전용 카드: js/admin-seed.js (dist-admin 에만 있음) 가 window.ADMIN 을 만들 때만 그림. 일반판엔 안 나옴 */
  function adminCard() {
    var A = window.ADMIN;
    function boxBtn(k) { var b = AV.BOXES[k]; return h("button", { class: "btn ghost small", onclick: function () { endPeek(); giveBox(k, "관리자 테스트"); } }, boxName(k, 28)); }
    return h("div", { class: "card admin" }, [h("h3", { text: "🛠 관리자" }), h("p", { class: "sub", text: "관리자 테스트판에서만 보여요." }),
      h("button", { class: "btn primary", text: "모든 것 열린 상태로 다시 채우기", onclick: function () { modal("다시 채울까요?", [h("p", { text: "지금 기록을 지우고 모든 레슨·유닛·엔딩·장비·특별 아바타가 열린 상태로 바꿔요." })],
        [{ text: "취소", cls: "ghost" }, { text: "다시 채우기", cls: "primary", fn: function () { save = function () {}; A.fill(); location.reload(); } }]); } }),
      h("button", { class: "btn ghost", style: "margin-top:8px", text: "처음 상태로 초기화", onclick: function () { modal("처음 상태로 초기화할까요?", [h("p", { text: "모든 기록을 지우고 처음 설치한 상태로 돌아가요." })],
        [{ text: "취소", cls: "ghost" }, { text: "초기화", cls: "primary", fn: function () { save = function () {}; A.reset(); location.reload(); } }]); } }),
      h("button", { class: "btn primary", style: "margin-top:8px", text: "룰렛 해 보기", onclick: tryRoulette }),
      h("p", { class: "sub", text: "옷 8벌을 안 가진 상태로 바꾸고 조각을 " + AV.ROULETTE_COST * 3 + "개로 만들어요. 세 번 돌릴 수 있어요. '다시 채우기'를 누르면 " + AV.ITEMS.length + "벌로 돌아와요." }),
      h("p", { class: "sub", style: "margin-top:10px", text: "상자 하나씩 받기" }),
      h("div", { class: "row admbox" }, [boxBtn("normal"), boxBtn("gold"), boxBtn("hidden")]),
      h("h3", { style: "margin-top:16px", text: "🎬 연출 다시 보기" }), h("p", { class: "sub", text: "보기 전용이라 기록은 바뀌지 않아요." }),
      h("div", { class: "admgrid" }, ADMIN_SHOWS.map(function (x) { return h("button", { class: "btn ghost small", text: x[0], onclick: x[1] }); })), boxLab()]);
  }
  /* 룰렛 해 보기: 등급마다 한두 벌씩 8벌을 빼고 세 번 돌릴 조각. 저장까지 실제와 같음 */
  function lackSome() {
    var left = { common: 2, adv: 2, rare: 2, hero: 1, legend: 1 };
    AV.ITEMS.forEach(function (it) { if (left[it.tier]-- > 0) { delete S.av.own[it.id]; if (S.av.cur === it.id) S.av.cur = ""; } else S.av.own[it.id] = 1; });
  }
  function tryRoulette() {
    endPeek(); lackSome();
    S.av.dupShards = AV.ROULETTE_COST * 3; save(); gearScreen();
    var c = document.querySelector(".roul"); if (c) c.scrollIntoView({ block: "center" });
  }
  /* 연출 다시 보기 목록. peek 로 감싼 것은 저장 안 함 */
  function fakeBox(k) { var b = { k: k, at: Date.now() }; S.av.boxes.push(b); return b; }
  /* 상자 누르기부터 결과까지 연출만. 아무것도 주지 않음. 그 등급의 진짜 옷을 누를 때마다 차례로.
     scene: 전설 장면의 옷 id, "" 은 장면 없이 빛기둥. */
  var prizeN = {};
  /* 입기 이펙트 바로 보기 (저장 안 함). 장비 모습에서 그 옷으로. 장비 화면에서 다른 것을 누르면 진짜 기록으로 돌아감 */
  function wearShow(id, short) { peek(function () { S.av.cur = ""; S.av.own[id] = S.av.own[id] || 1; wearIt(id, short); gearScreen(); }); }
  function showPrize(tier, kind, dup, scene) {
    if (document.querySelector(".boxov")) return;
    var l = AV.ITEMS.filter(function (x) { return x.tier === tier; }), k = prizeN[tier] || 0, it = l[k % l.length], t = AV.TIERS[AV.TI[tier]], sc = scene && BoxScenes.LIST[scene]; prizeN[tier] = k + 1;
    if (sc) it = AV.BY[scene] || { id: scene, name: sc.name, tier: tier, emoji: sc.emoji };
    return tapBox(kind || "gold", function () { return { item: it, tier: t, dup: !!dup, xp: dup ? t.dup : 0, shard: dup ? 1 : 0, demo: true, scene: scene }; });
  }
  /* 상자 × 등급을 골라 처음부터 끝까지 보기. 등급이 전설이면 옷(장면)도 고름 */
  var labKind = "normal", labTier = "legend", labScene = Object.keys(BoxScenes.LIST)[0];
  function boxLab() {
    function sel(label, list, cur, fn) { return h("label", { class: "lab" }, [h("small", { text: label }), h("select", { onchange: function (e) { fn(e.target.value); } }, list.map(function (x) { return h("option", { value: x[0], text: x[1], selected: x[0] === cur ? true : null }); }))]); }
    var sc = sel("옷 (전설 장면)", Object.keys(BoxScenes.LIST).map(function (k) { var x = BoxScenes.LIST[k]; return [k, x.name + " · " + x.label]; }).concat([["", "장면 없음 · 빛기둥"]]), labScene, function (v) { labScene = v; });
    function sync() { sc.hidden = labTier !== "legend"; }
    function run(dup) { showPrize(labTier, labKind, dup, labTier === "legend" ? labScene : undefined); }
    sync();
    return h("div", { class: "boxlab" }, [h("b", { text: "📦 상자 × 등급 연출" }),
      h("div", { class: "labrow" }, [sel("상자", Object.keys(AV.BOXES).map(function (k) { return [k, AV.BOXES[k].name]; }), labKind, function (v) { labKind = v; }), sel("등급", AV.TIERS.map(function (t) { return [t.id, t.name]; }), labTier, function (v) { labTier = v; sync(); })]), sc,
      h("div", { class: "labrow" }, [h("button", { class: "btn primary small", text: "보기", onclick: function () { run(false); } }), h("button", { class: "btn ghost small", text: "중복으로 보기", onclick: function () { run(true); } })])]);
  }
  /* 최종 평가 결과부터 상자, 장비 획득까지. wrong 0 이면 만점(히든 상자도) */
  function examShow(wrong) {
    peek(function () {
      var ui = UNITS.length - 1; delete S.unitDone[ui]; S.av.examBox = {}; S.gearShow = ownedCount(); S.lastDay = day(0); S.chestDay = day(0);
      sess = { cfg: { mode: "unit", unit: ui, hearts: true, title: "유닛 " + (ui + 1) + " 최종 평가" }, total: 8, solved: 8, first: 8 - wrong, wrong: wrong, xp: 80 - wrong * 10, hints: 0, hintOk: 0, paid: 0, paidRaw: 0, hgain: 0, missed: [], t0: Date.now() - 180000 };
      finishSession();
    });
  }
  var ADMIN_SHOWS = [
    ["🐉 용기사 입기", function () { wearShow("aurora-knight"); }],
    ["🐢 대장군 입기", function () { wearShow("joseon-general"); }],
    ["🌌 여왕 입기", function () { wearShow("galaxy-queen"); }],
    ["🌸 선녀 입기", function () { wearShow("cherry-fairy"); }],
    ["🐉 용기사 (짧게)", function () { wearShow("aurora-knight", true); }],
    ["🐢 대장군 (짧게)", function () { wearShow("joseon-general", true); }],
    ["🎬 오프닝", function () { peek(function () { playOpening(function () { go("settings"); }, "오프닝"); }); }],
    ["🎬 엔딩", function () { peek(function () { Story.play(Story.ENDING, function () { go("settings"); }, "엔딩"); }); }],
    ["🔥 하드 열림 안내", function () { peek(function () { S.hardNews = 0; endingDone(); }); }],
    ["🧣 장비 획득 (망토)", function () { gearDialog(Mascot.items[4], null); }],
    ["⚡ 장비 모두 모음", function () { var L = Mascot.items; gearDialog(L[L.length - 1], null, true); }],
    ["🏆 최종 평가 → 장비", function () { examShow(1); }],
    ["🏆 최종 평가 만점", function () { examShow(0); }],
    ["🎒 입학 선물", function () { peek(function () {   /* 이 선물의 옷을 뺀 상태에서 실제로 열어 봄 */
      var g = AV.EVENTS[0].join; g.items.forEach(function (id) { delete S.av.own[id]; if (S.av.cur === id) S.av.cur = ""; });
      boxGet(AV.joinGive(S.av, KDay.wall(), g), JOIN_MSG); }); }],
    ["🎁 상자 획득 3종", function () { peek(function () { ["normal", "gold", "hidden"].forEach(function (k) { boxGet(fakeBox(k), "연출 보기"); }); }); }],
    ["📦 상자 열기", function () { peek(function () { fakeBox("gold"); openBox(S.av.boxes.length - 1); }); }],
    ["🎄 25일 선물 받아 보기", function () { peek(function () { lackSome(); boxGet(fakeBox("gift"), GIFT_MSG); }); }],
    ["🧧 새해 복주머니 받아 보기", function () { peek(function () { var b = fakeBox("bok"); b.set = ["seol-dorong", "seol-gaksi"]; boxGet(b, "새해 복 많이 받으세요! 복주머니예요"); }); }],
    ["📢 공지 다시 보기", function () { showNews(AV.EVENTS[0]); }],
    ["📢 공지 (선물 받은 뒤)", function () { showNews(AV.EVENTS[0], true); }],
    ["✨ 전설 연출", function () { showPrize("legend"); }],
    ["💜 영웅 연출", function () { showPrize("hero"); }]
  ];

  /* ───── 키보드 ───── */
  document.addEventListener("keydown", function (e) {
    if (document.querySelector(".story")) return;
    if (e.key === "Escape" && modalEl) { e.preventDefault(); closeModal(); return; }
    if (modalEl) return;
    var tg = e.target, tag = tg && tg.tagName;
    var typing = tag === "INPUT" || tag === "TEXTAREA";
    /* 고른 보기에서 Enter = 확인 (v76) */
    if (e.key === "Enter" && tag === "BUTTON" && tg.hasAttribute("data-choice") && tg.getAttribute("aria-pressed") === "true") {
      var ck = document.getElementById("checkBtn"); if (ck && !ck.disabled) { e.preventDefault(); if (!e.repeat) ck.click(); return; }
    }
    if (e.key === "Enter" && !typing && tag !== "BUTTON" && tag !== "A" && tag !== "SUMMARY") {
      var p = (document.querySelector(".boxov") || app).querySelector("[data-primary]:not(:disabled)");   /* 상자 창이 떠 있으면 그 창의 단추 (v76) */
      if (p) { e.preventDefault(); p.click(); }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (Q && !Q.done && sess && /^[1-9]$/.test(e.key)) {
      var c = app.querySelector('[data-choice="' + e.key + '"]:not(:disabled)');
      if (c) { e.preventDefault(); c.click(); c.focus(); }
    }
    if (Q && !Q.done && sess && (e.key === "h" || e.key === "H")) { e.preventDefault(); useHint(); }
  });

  /* 홈 화면의 하트 타이머 갱신 */
  setInterval(function () {
    var el = document.getElementById("heartStat");
    if (!el) return;
    var before = S.hearts; regen(); if (S.hearts !== before) save();
    el.replaceWith(statsBar().querySelector("#heartStat"));
  }, 30000);

  load();
  if (!Array.isArray(S.equip)) S.equip = [];
  dayGift(1500);
  Mascot.getStage = stageNow;
  Mascot.getLook = function () { return AV.look(Assets.A, lookNow()).key; };
  /* 눈송이 (24개, 동작 줄이기면 CSS 가 멈춤) */
  (function () {
    var sn = h("div", { class: "snow", "aria-hidden": "true" });
    for (var i = 0; i < 24; i++) sn.append(h("i", { style: "--l:" + Math.round(Math.random() * 100) + "%;--d:" + (7 + Math.random() * 8).toFixed(1) + "s;--t:-" + (Math.random() * 15).toFixed(1) + "s;--s:" + (3 + Math.random() * 5).toFixed(1) + "px;--o:" + (.45 + Math.random() * .5).toFixed(2) }));
    document.body.prepend(sn);
  })();
  applyTheme();
  save();
  home();
  /* 초대 링크: 코드를 보관하고 주소에서 지움. 이미 등록했으면 바로 redeem */
  (function () {
    var pi = Net.parseInvite(location.search);
    if (pi.code) { Net.setInvite(pi.code); try { history.replaceState(null, "", location.pathname + pi.search + location.hash); } catch (e) {} }
    var a = Net.acct(), c = Net.invite();
    if (a && c && !a.invited) Net.redeem(c).then(function (ok) { if (ok) toast("🎟 초대 확인! 문제 캡처를 볼 수 있어요"); }, function () {});
    else if (a && c && a.invited) Net.setInvite(null);
  })();
  pushScore();
  joinGift();   /* 이미 등록한 사람: 새 버전을 처음 열 때 한 번 */
  setTimeout(newsTick, 2000);
  if (S.freezeNote) { var fu = S.freezeNote; S.freezeNote = 0; save();
    setTimeout(function () { modal("🧊 연속 보호권을 썼어요", [h("p", { text: "어제 " + (fu > 1 ? "포함 " + fu + "일을 " : "") + "쉬어서 보호권 " + fu + "개로 🔥 " + S.streak + "일 연속을 지켰어요. 남은 보호권 " + S.freezes + "개." })], [{ text: "오늘도 해 볼게요", cls: "primary" }]); }, 300); }
  /* 닉네임이 없으면 접속하자마자 등록 화면부터 (나중에 등록 가능), 그다음 오프닝 */
  /* 홈 길 끝 엔딩 노드: 20개 레슨을 모두 끝내면 열림 */
  function endingNode() {
    var left = ORDER.filter(function (n) { return !S.done[n]; }).length, open = !left;
    var ne = Assets.A["node.ending"], ig = Assets.A["deco.igloo"], cr = Assets.A["crush.idle"];
    var pic = ne && ne.src ? [h("img", { src: ne.src, alt: "" })]
      : [ig && ig.src ? h("img", { class: "en-igloo", src: ig.src, alt: "" }) : h("span", { class: "en-emo", text: "🏰" }), Mascot.el("happy", 60, "en-crush", { who: "crush" })];
    var bub = h("p", { class: "en-bubble", hidden: true, text: "팽순이 기다리고 있어요… 남은 레슨 " + left + "개" });
    return h("div", { class: "endnode" + (open ? " open" : " locked") }, [
      h("button", { class: "en-btn", "aria-label": open ? "엔딩, 열림. 눌러서 엔딩 보기" : "엔딩, 잠김. 남은 레슨 " + left + "개",
        onclick: function () { if (open) Story.play(Story.ENDING, function () { endingDone(); home(); }, "엔딩"); else { bub.hidden = false; Sfx.play("tap"); } } },
        [h("span", { class: "en-pic", "aria-hidden": "true" }, pic), open ? null : h("span", { class: "en-lock", "aria-hidden": "true", text: "🔒" })]),
      h("span", { class: "lab", text: open ? "엔딩 · 다시 보기" : "엔딩 · 20개 레슨을 끝내면 열려요" }), bub]);
  }
  /* 오프닝 다음 설명 카드 3장 → then */
  function introCards(then) {
    var i = 0, king = Assets.A["hero.king"];
    var CARDS = [
      { ic: "📚", t: "이렇게 배워요", d: "레슨을 풀며 RHCSA 명령어를 익혀요. 조각을 맞추고, 직접 입력하고, 막히면 💡 힌트를 써요." },
      { ic: "🔥", t: "매일 조금씩", d: "연속 학습 🔥 을 이어 가고, 하트 ♥ 를 아끼고, 랭킹에서 친구와 겨뤄요." },
      { sil: true, t: "엔딩 예고", d: "20개 레슨을 모두 끝내면… 팽수에게 무슨 일이?" }];
    var ov = h("div", { class: "story intro", role: "dialog", "aria-modal": "true", "aria-label": "시작 안내" });
    function show() {
      var c = CARDS[i];
      ov.innerHTML = "";
      ov.append(h("div", { class: "story-top" }, [h("span", { class: "story-pg", "aria-hidden": "true", text: (i + 1) + " / " + CARDS.length }), h("button", { class: "btn ghost small", text: "건너뛰기", onclick: done })]),
        h("div", { class: "intro-card" }, [c.sil ? h("div", { class: "intro-sil", "aria-hidden": "true" }, king && king.src ? [h("img", { src: king.src, alt: "" })] : [Mascot.el("cheer", 170, "", { who: "king" })]) : h("div", { class: "intro-ic", "aria-hidden": "true", text: c.ic }),
          h("h2", { tabindex: "-1", text: c.t }), h("p", { text: c.d })]),
        h("div", { class: "story-foot" }, [h("button", { class: "btn primary", "data-primary": "1", text: i === CARDS.length - 1 ? "시작하기" : "다음", onclick: function () { if (++i < CARDS.length) show(); else done(); } })]));
      ov.querySelector("h2").focus();
    }
    function done() { ov.remove(); if (then) then(); }
    document.body.append(ov); show();
  }
  function playOpening(then, label) { Story.play(Story.OPENING, function () { introCards(then); }, label || "오프닝"); }
  function afterOpening() { S.seenOpen = true; save(); home(); }
  function startStory() { if (!S.seenOpen) playOpening(afterOpening); else home(); }
  if (!Net.acct()) nickScreen(startStory); else if (!S.seenOpen) playOpening(afterOpening);
})();
