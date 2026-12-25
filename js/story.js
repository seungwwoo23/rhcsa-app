/* 스토리: 오프닝·엔딩 컷 재생기 (패러디 코미디 톤, 고유 캐릭터·대사).
   컷마다 등장인물 {who, m, x(왼쪽 %), size, anim} 과 자막. 자동으로 넘기지 않고 '다음'·화면 탭으로 넘김.
   등장 움직임은 0.8초 안에 끝남. 건너뛰기, 동작 줄이기면 정지 컷 */
(function (root) {
  "use strict";
  /* 오프닝의 팽수는 늘 아무것도 안 입은 모습 (who: "bare" = hero.gear0). 옷을 입고 다시 봐도 같음 */
  var OPENING = [
    { bg: "art.server-room", cast: [{ who: "bare", m: "idle", x: 8, anim: "in-left" }, { who: "crush", m: "happy", x: 56, anim: "pop" }],
      say: [["N", "평화로운 남극 서버실. 셸을 공부하는 팽수에게 명령어보다 신경 쓰이는 건 팽순이었다."], ["P", "오늘은 꼭 말을 걸어야지!"]],
      text: "평화로운 남극 서버실. 셸을 공부하는 팽수에게 명령어보다 신경 쓰이는 건 팽순이었다. '오늘은 꼭 말을 걸어야지…!'" },
    { fx: "beach", art: "art.beach", cast: [],
      say: [["N", "남극 바닷가를 걷던 꽥꽥이 파도에 밀려온 은빛 투구를 발견했다."], ["K", "아직도 반짝이네? 한번 써 볼까?"]],
      text: "남극 바닷가를 걷던 꽥꽥이 파도에 밀려온 은빛 투구를 발견했다. \"아직도 반짝이네? 한번 써 볼까?\"" },
    { fx: "emperor", cast: [{ who: "alpha", m: "idle", x: 26, size: 150, anim: "grow" }],
      say: [["N", "투구를 쓰는 순간, 은빛 문양이 번쩍였다!"], ["E", "하하하! 이제 내가 남극의 황제다!"], ["N", "전설의 절대투구가 깨어났다."]],
      text: "투구를 쓰는 순간 은빛 문양이 번쩍였다! \"하하하! 이제 내가 남극의 황제다!\" 전설의 절대투구가 깨어났다." },
    { cast: [{ who: "bare", m: "sad", x: 2, anim: "shake" }, { who: "alpha", m: "idle", x: 38, anim: "walk-off" }, { who: "crush", m: "hypno", x: 64, anim: "walk-off" }],
      say: [["N", "투구에 홀린 꽥꽥은 절대투구의 힘으로 팽순을 홀려 데려가 버렸다."], ["P", "팽순의 눈빛이 이상해… 저 투구 때문이야!"]],
      text: "투구에 홀린 꽥꽥은 절대투구의 힘으로 팽순을 홀려 데려가 버렸다. \"팽순의 눈빛이 이상해… 저 투구 때문이야!\"" },
    { cast: [{ who: "bare", m: "cheer", x: 28, size: 140, anim: "pop" }],
      art: "art.hero-scene", 
      say: [["P", "투구의 힘을 꺾으려면 내가 더 강해져야 해. 하나씩 배워서, 꼭 팽순을 되찾겠어!"]],
      text: "\"투구의 힘을 꺾으려면 내가 더 강해져야 해. 하나씩 배워서 꼭 팽순을 되찾겠어!\" (유닛 복습을 끝낼 때마다 장비를 얻어요)" }
  ];
  var ENDING = [
    /* 1~3컷 팽수는 장비 8개를 다 갖춘 모습 (who: "full" = hero.gear8) */
    { cast: [{ who: "full", m: "cheer", x: 0, size: 150, anim: "in-left" }, { who: "alpha", m: "idle", x: 50, size: 140, anim: "in-right" }],
      say: [["N", "절대투구로 서버실을 장악한 황제 꽥꽥."], ["E", "아직도 그 낡은 장비야? 나를 이길 수 있겠어?"]],
      text: "절대투구로 서버실을 장악한 황제 꽥꽥. \"아직도 그 낡은 장비야? 나를 이길 수 있겠어?\"" },
    { cast: [{ who: "full", m: "idle", x: 0, size: 150 }, { who: "alpha", m: "idle", x: 50, size: 140, anim: "shake" }],
      say: [["E", "절대투구의 힘은 무적이다!"], ["P", "모든 서비스에는 종료 명령이 있지! 시스템 컨트롤, 스톱, 엠퍼러 에고!"]],
      text: "황제: \"절대투구의 힘은 무적이다!\"  팽수: \"모든 서비스에는 종료 명령이 있지!\"  systemctl stop emperor-ego" },
    { cast: [{ who: "full", m: "happy", x: 0, size: 150, anim: "pop" }, { who: "alpha", m: "lose", x: 50, size: 120, anim: "shrink" }],
      say: [["N", "치지직! 투구의 빛이 꺼지고 꽥꽥이 원래대로 돌아왔다."], ["K", "어라? 내 힘이 어디 갔지?!"]],
      text: "치지직—! 투구의 빛이 꺼지고 꽥꽥이 원래대로 돌아왔다. \"어라? 내 힘이 어디 갔지?!\"" },
    /* 변신: 하얀 번쩍 → 반짝이 → 킹카 팽수 → 금왕관 */
    { fx: "transform", cast: [{ who: "king", m: "idle", x: 24, size: 170, anim: "kingpop" }],
      say: [["N", "그 순간, 모아 온 장비들이 하나로 빛났다. 왕관, 망토, 은갑옷, 무지개 키보드 검. 킹카 팽수 탄생!"]],
      text: "그 순간, 모아 온 장비들이 하나로 빛났다. 왕관, 망토, 은갑옷, 무지개 키보드 검… 킹카 팽수 탄생!" },
    /* 재회: 그림 천천히 줌인 + 하트 */
    { fx: "reunion", art: "art.ending-reunion", cast: [],
      say: [["P", "팽순… 처음부터 하고 싶은 말이 있었어. 나랑 같이 알에이치씨에스에이 시험에 도전할래?"], ["M", "응! 같이 가자!"]],
      text: "\"팽순… 처음부터 하고 싶은 말이 있었어. 나랑 같이 RHCSA 시험에 도전할래?\"  팽순: \"…응! 같이 가자!\"" },
    /* 꽥꽥이 머쓱하게 들어와서 셋이 나란히 */
    { fx: "trio", cast: [{ who: "king", m: "idle", x: 0, size: 120 }, { who: "crush", m: "happy", x: 34, size: 104 }, { who: "friend", m: "sad", x: 64, size: 104, anim: "sheepish" }],
      say: [["K", "그런데… 나도 같이 가면 안 돼?"], ["P", "당연하지! 우리 셋이 함께 가는 거야!"]],
      text: "꽥꽥: \"그런데… 나도 같이 가면 안 돼?\"  팽수: \"당연하지! 우리 셋이 함께 가는 거야!\"" },
    { fx: "hard", cast: [{ who: "king", m: "idle", x: 26, size: 160, anim: "pop" }],
      say: [["N", "기본 수련 완료! 하지만 진짜 모험은 이제부터. 하드 모드가 열렸어요!"]],
      text: "기본 수련 완료! 하지만 진짜 모험은 이제부터. 하드 모드가 열렸어요!" }
  ];

  /* 하드 모드 이야기 (v67 새 줄거리): 대마왕이 꽥꽥의 절대투구(와 왕관)를 빼앗음 → 셋이 성으로 → 되찾고 평화.
     화면 글은 say 에서 자동으로 만듦 (읽는 말 = 화면 글). say 의 말하는 이: js/voice.js ROLE + L 앞장선 캐릭터, W 나머지 둘 (목소리는 그중 첫째).
     who "lead"·"mate1"·"mate2" 는 hardScenes 가 바꿈, "pp"·"mm"·"kk" = 늘 팽수·팽순·꽥꽥. 갑옷은 앞장선 주인공만 (v68), 동료는 처음 모습 그대로에 팽순은 작은 왕관, 꽥꽥은 투구만. lost: 1 = 투구·왕관을 빼앗긴 동안 (주인공은 장비만 입은 gear8, 동료는 맨머리). 배경은 대마왕 성 그림(art.castle, 있을 때) */
  var HARD_IN = [
    { vo: "hi1", fx: "glow", bg: "art.server-room", cast: [{ who: "pp", m: "idle", x: 0, size: 112, anim: "in-left" }, { who: "mm", m: "idle", x: 32, size: 104 }, { who: "kk", m: "idle", x: 62, size: 116, anim: "pop" }],
      say: [["N", "꽥꽥이 바닷가에서 주운 절대투구는 사실 대마왕 범고래가 잃어버린 것이었다."], ["K", "이 힘은 친구들을 지킬 때만 쓸 거야."]] },
    { vo: "hi2", fx: "storm", bg: "art.castle", cast: [{ prop: "boss.orca-king", x: 8, size: 300, anim: "grow", shadow: 1, emo: "🐋" }],
      say: [["N", "어느 폭풍 치는 밤, 대마왕 범고래가 마을에 나타났다."], ["B", "바다에서 잃어버린 내 투구다. 내놓아라!"]] },
    { vo: "hi3", fx: "steal", bg: "art.castle", cast: [{ prop: "boss.orca-king", x: 8, size: 280, shadow: 1, emo: "🐋" }, { prop: "prop.helm", x: 6, size: 92, anim: "stolen" }, { prop: "gear.crown", x: 66, size: 76, anim: "stolen" }, { prop: "gear.crown", x: 44, size: 52, anim: "stolen", only: "hero" }],   /* 팽수가 앞장서면 왕관이 둘 (팽수·팽순) */
      say: [["N", "대마왕은 투구와 왕관을 모두 빼앗아 검은 성으로 가 버렸다."], ["B", "이제 온 바다가 내 것이다!"]] },
    { vo: "hi4", fx: "dim", bg: "art.server-room", lost: 1, cast: [{ who: "mate1", m: "sad", x: 0, size: 108 }, { who: "lead", m: "sad", x: 32, size: 112 }, { who: "mate2", m: "sad", x: 65, size: 108 }],
      say: [["N", "대마왕이 투구의 힘을 쓰자 마을의 서버가 모두 꺼졌다."], ["M", "투구를 되찾아야 서버를 다시 켤 수 있어!"]] },
    { vo: "hi5", fx: "path", bg: "art.castle", cast: [{ prop: "boss.seal-trident", x: 0, size: 112, shadow: 1, black: 1 }, { prop: "boss.shark-harpoon", x: 32, size: 122, shadow: 1, black: 1, emo: "🦈" }, { prop: "boss.orca-sword", x: 64, size: 130, shadow: 1, black: 1, emo: "🐋" }],
      say: [["N", "성으로 가는 길은 부하 일곱이 지킨다. 모두 투구의 힘을 조금씩 나눠 받았다."]] },
    { vo: "hi6-{lead}", fx: "hardgo", lost: 1, cast: [{ who: "lead", m: "cheer", x: 26, size: 150, anim: "pop" }, { who: "mate1", m: "happy", x: 0, size: 96 }, { who: "mate2", m: "happy", x: 66, size: 96 }],
      say: [["L", "셋이 힘을 합치면 이길 수 있어. 대마왕 성으로 가자!"], ["W", "좋아, 같이 가자!"]], note: "(하드 모드: 단계 안내 없이, 값이 매번 바뀌어요)" }
  ];
  /* 대마왕전 바로 앞 2컷 (처음 도전할 때) */
  var HARD_KING = [
    { vo: "hk1", fx: "king", bg: "art.castle", lost: 1, cast: [{ prop: "boss.orca-king", x: 12, size: 250, anim: "grow", shadow: 1, emo: "🐋", cls: "up" }, { who: "mate1", m: "idle", x: 2, size: 88, cls: "crew" }, { who: "lead", m: "idle", x: 36, size: 96, cls: "crew" }, { who: "mate2", m: "idle", x: 71, size: 88, cls: "crew" }],   /* '셋은'이라고 말하는 컷에는 셋이 다 보이게 (v73) */
      say: [["N", "셋은 마침내 성의 맨 위층에 닿았다."], ["B", "여기까지 오다니. 하지만 투구는 이제 내 것이다!"]] },
    { vo: "hk2", fx: "", bg: "art.castle", lost: 1, cast: [{ who: "mate1", m: "idle", x: 0, size: 104 }, { who: "mate2", m: "idle", x: 66, size: 104 }, { who: "lead", m: "idle", x: 30, size: 132, anim: "pop" }],
      say: [["K", "힘은 빼앗는 데 쓰는 게 아니야. 투구를 되찾아 서버를 켜겠어!"]] }
  ];
  /* 하드 완주 엔딩 5컷: 폭풍이 걷힘 → 투구와 왕관을 되찾음 → 대마왕의 사과 → 마을의 평화 → 오로라 */
  var HARD_END = [
    { vo: "he1", fx: "clear", bg: "art.castle", cast: [{ prop: "boss.orca-king", x: 10, size: 240, anim: "shrink", emo: "🐋" }],
      say: [["N", "대마왕이 쓰러지자 성을 덮은 폭풍이 걷혔다."]] },
    { vo: "he2", fx: "glow", bg: "art.castle-calm", cast: [{ who: "pp", m: "happy", x: 0, size: 112 }, { who: "mm", m: "happy", x: 32, size: 104 }, { who: "kk", m: "happy", x: 60, size: 124, anim: "pop" }],
      say: [["N", "셋은 투구와 왕관을 모두 되찾았다."], ["K", "이제 이 힘은 친구들을 지킬 때만 쓸게!"]] },
    { vo: "he3", fx: "sorry", bg: "art.castle-calm", cast: [{ prop: "boss.orca-king", x: 0, size: 132, emo: "🐋" }, { who: "mm", m: "idle", x: 43, size: 80, cls: "crew" }, { who: "pp", m: "idle", x: 58, size: 86, cls: "crew" }, { who: "kk", m: "idle", x: 74, size: 82, cls: "crew" }],
      say: [["B", "힘만 있으면 다 될 줄 알았다. 미안하다. 투구는 너희가 맡아 다오."], ["K", "그럼 이제 같이 바다를 지키자!"]] },
    { vo: "he4", fx: "snow", bg: "art.server-room", cast: [{ prop: "boss.seal-twin", x: 0, size: 112, anim: "pop" }, { prop: "boss.shark-harpoon", x: 32, size: 122, anim: "pop", emo: "🦈" }, { prop: "boss.orca-shield", x: 64, size: 128, anim: "pop", emo: "🐋" }],
      say: [["N", "마을의 서버에 다시 불이 켜졌다. 부하들은 이제 마을을 지키는 든든한 이웃이 되었다."]] },
    { vo: "he5-{lead}", fx: "aurora", bg: "art.castle-calm", cast: [{ who: "lead", m: "happy", x: 28, size: 140, anim: "pop" }, { who: "mate1", m: "happy", x: 0, size: 100 }, { who: "mate2", m: "happy", x: 66, size: 100 }],
      say: [["N", "남극 바다에 평화가 찾아왔다."], ["L", "이제 진짜 시험장에서 만나자!"]] }
  ];
  var NAMES = { hero: "팽수", crush: "팽순", friend: "꽥꽥" };
  var SAYER = { P: "팽수", M: "팽순", K: "꽥꽥", B: "대마왕" };
  /* 고른 캐릭터에 맞춰 이름·등장인물을 채운 장면. lead = hero | crush | friend */
  function hardScenes(list, lead) {
    lead = NAMES[lead] ? lead : "hero";
    var mates = ["hero", "crush", "friend"].filter(function (c) { return c !== lead; });
    var A = root.Assets && root.Assets.A || {};
    /* 주인공: 왕 모습(king·crush.king·friend.king), 빼앗긴 동안 full. 동료: 처음 모습 (그림이 없으면 Mascot 이 평소 모습으로) */
    var MATE = { hero: ["bare", "bare"], crush: ["crush.crown", "crush.base"], friend: ["friend.helm", "friend.base"] };
    function who(w, lost) {
      var c = w === "lead" ? lead : w === "mate1" ? mates[0] : w === "mate2" ? mates[1] : { pp: "hero", mm: "crush", kk: "friend" }[w];
      return !c ? w : c !== lead ? MATE[c][lost ? 1 : 0] : lost ? (c === "hero" ? "full" : c + ".full") : c === "hero" ? "king" : c + ".king";
    }
    var ROLE = { hero: "P", crush: "M", friend: "K" };
    return list.map(function (sc) {
      var o = {}; for (var k in sc) o[k] = sc[k];
      o.say = sc.say.map(function (p) { return [p[0] === "L" ? ROLE[lead] : p[0] === "W" ? ROLE[mates[0]] : p[0], p[1]]; });
      o.text = sc.say.map(function (p) {
        var nm = p[0] === "L" ? NAMES[lead] : p[0] === "W" ? mates.map(function (c) { return NAMES[c]; }).join("·") : SAYER[p[0]];
        return nm ? nm + ": \"" + p[1] + "\"" : p[1];
      }).concat(sc.note || []).join("\n");
      if (o.vo) o.vo = o.vo.replace("{lead}", lead);   /* 목소리 파일: 앞장서는 캐릭터가 말하는 컷은 캐릭터마다 다름 */
      o.cast = sc.cast.filter(function (c) { return !c.only || c.only === lead; }).map(function (c) { var d = {}; for (var k2 in c) d[k2] = c[k2]; if (d.who) d.who = who(d.who, sc.lost); if (d.prop && A[d.prop] && A[d.prop].src) { delete d.emo; if (!d.black) delete d.shadow; } else if (d.prop) { delete d.prop; d.emo = d.emo || "🐋"; d.shadow = 1; } return d; });   /* 보스 그림이 아직 없으면 검은 고래 그림자 */
      return o;
    });
  }

  /* 모든 목소리 파일 이름 → 읽을 말 (tools/make-voice.py 와 검사가 씀). 보스 대사는 js/boss.js */
  function voices(Boss) {
    var o = {};
    OPENING.forEach(function (s, i) { o["op" + (i + 1)] = s.say; });
    ENDING.forEach(function (s, i) { o["ed" + (i + 1)] = s.say; });
    ["hero", "crush", "friend"].forEach(function (c) { hardScenes(HARD_IN.concat(HARD_KING, HARD_END), c).forEach(function (s) { o[s.vo] = s.say; }); });
    if (Boss) { var b = Boss.voices(); for (var k in b) o[k] = b[k]; }
    return o;
  }

  function reduced() { try { return root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  /* 재생: scenes, 끝나면 onDone(). 모든 화면 위 오버레이 */
  function play(scenes, onDone, label) {
    var still = reduced(), i = 0, timer = null, V = root.Voice, vox = V ? V.pref() : false;
    /* 배경음: 오프닝·엔딩 동안은 쉼 (v52). 하드 이야기(v64)는 분위기 음악을 목소리 아래로: 시작은 어둡게, 완주는 잔잔하게. 🔇 이면 음악도 쉼 */
    var v0 = (scenes[0] || {}).vo || "", mood = /^h[ik]/.test(v0) ? "dark" : /^he/.test(v0) ? "calm" : null;
    function music() { if (root.Bgm) { root.Bgm.hold("story", !(mood && vox)); if (root.Bgm.scene) root.Bgm.scene(mood); } }
    music();
    var ov = document.createElement("div");
    ov.className = "story" + (still ? " still" : "");
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", label || "스토리");
    ov.innerHTML = '<div class="story-top"><span class="story-pg" aria-hidden="true"></span><span class="story-tr"><button type="button" class="story-vox" aria-label="목소리"></button><button type="button" class="btn ghost small story-skip">건너뛰기</button></span></div>' +
      '<div class="story-stage" aria-hidden="true"></div><p class="story-text" aria-live="polite"></p>' +
      '<div class="story-foot"><button type="button" class="btn primary story-next" data-primary="1">다음</button></div>';
    var stage = ov.querySelector(".story-stage"), text = ov.querySelector(".story-text"), pg = ov.querySelector(".story-pg"), next = ov.querySelector(".story-next");
    var vb = ov.querySelector(".story-vox");
    function voxLabel() { vb.textContent = vox ? "🔊" : "🔇"; vb.setAttribute("aria-pressed", vox ? "true" : "false"); vb.setAttribute("aria-label", vox ? "목소리 켜짐, 누르면 끔" : "목소리 꺼짐, 누르면 켬"); }
    vb.onclick = function () { vox = !vox; if (V) V.setPref(vox); voxLabel(); music(); if (vox) voice(i); else stopVoice(); };
    voxLabel();
    function end() { stopVoice(); if (root.Bgm) { if (root.Bgm.scene) root.Bgm.scene(null); root.Bgm.hold("story", false); } clearTimeout(timer); document.removeEventListener("keydown", key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); if (onDone) onDone(); }
    function show() {
      clearTimeout(timer);
      var sc = scenes[i], A = root.Assets.A;
      stage.innerHTML = "";
      /* 그림 한 장이 있으면 그걸로: assets/art/opening-<n>.webp (art-list 에 있을 때) → 장면의 art → SVG 등장인물 */
      var art = (scenes === OPENING && A["art.opening-" + (i + 1)]) || (sc.art && A[sc.art]);
      if (art && art.src) {
        var im = document.createElement("img"); im.className = "story-art" + (still ? "" : " a-fade"); im.src = art.src; im.alt = "";
        stage.appendChild(im);
      } else {
        /* 배경 그림 (등장인물 뒤): 오프닝 1컷 서버실 */
        var bg = sc.bg && A[sc.bg];
        if (bg && bg.src) { var bi = document.createElement("img"); bi.className = "story-art story-bg"; bi.src = bg.src; bi.alt = ""; stage.appendChild(bi); }
        sc.cast.forEach(function (c, k) {
        var e = c.emo ? emoEl(c.emo, c.size) : c.prop ? propEl(c.prop, c.size) : root.Mascot.el(c.m, c.size || 110, "", { who: c.who });
        if (c.shadow) e.classList.add("shadowboss");
        e.classList.add("actor"); if (c.cls) e.classList.add(c.cls);
        if (c.anim && !still) { e.classList.add("a-" + c.anim); e.style.animationDelay = (k * 0.1) + "s"; }
        e.style.left = c.x + "%";
        stage.appendChild(e);
        });
      }
      /* 엔딩 연출 (CSS 만, 1초 안팎). 동작 줄이기면 정지 컷 */
      if (sc.fx && !still) {
        if (sc.fx === "transform") {
          fxEl("fx-flash", "");
          for (var p = 0; p < 10; p++) { var sp = fxEl("fx-spark", "✦"); sp.style.setProperty("--a", (p * 36) + "deg"); sp.style.animationDelay = (0.25 + (p % 3) * 0.05) + "s"; }
          fxEl("fx-crown", "👑");
        }
        if (sc.fx === "reunion") { var im2 = stage.querySelector(".story-art"); if (im2) im2.classList.add("a-kenburns"); for (var q = 0; q < 3; q++) { var hh = fxEl("fx-heart", "❤️"); hh.style.left = (44 + q * 6) + "%"; hh.style.animationDelay = (0.3 + q * 0.25) + "s"; } }
        if (sc.fx === "trio") { var tr = fxEl("fx-tear", "💧"); tr.style.left = "77%"; tr.style.animationDelay = ".7s"; }
        if (sc.fx === "beach") { var im3 = stage.querySelector(".story-art"); if (im3) im3.classList.add("a-kenburns"); fxEl("fx-helm", "✦"); var ex = fxEl("fx-bang", "!"); ex.style.left = "38%"; }
        if (sc.fx === "king") { fxEl("fx-flash", ""); if (!stage.querySelector(".actor img")) fxEl("fx-crown", "👑").classList.add("kingcrown"); }   /* 대마왕 그림엔 왕관이 그려져 있음 (v62) */
        if (sc.fx === "glow") { for (var g = 0; g < 6; g++) { var gs = fxEl("fx-spark", "✦"); gs.style.setProperty("--a", (g * 60) + "deg"); gs.style.left = "80%"; gs.style.animationDelay = (0.2 + g * 0.05) + "s"; } }
        if (sc.fx === "steal") fxEl("fx-flash", "");
        if (sc.fx === "storm") { fxEl("fx-flash", ""); var bo = fxEl("fx-bolt", "⚡"); bo.style.left = "70%"; }
        /* v61: 어둠이 걷히고 서버 불빛이 하나씩 켜짐 / 눈 / 오로라 반짝임 */
        if (sc.fx === "clear") { fxEl("fx-dark", ""); [18, 34, 52, 68, 84].forEach(function (x, i) { var l = fxEl("fx-lamp", "✦"); l.style.left = x + "%"; l.style.animationDelay = (0.6 + i * 0.25) + "s"; }); }
        if (sc.fx === "snow") for (var f = 0; f < 14; f++) { var sn = fxEl("fx-snow", "❄"); sn.style.left = (f * 7 + 3) + "%"; sn.style.animationDelay = (f % 5) * 0.6 + "s"; sn.style.fontSize = (12 + f % 3 * 5) + "px"; }
        if (sc.fx === "aurora") for (var au2 = 0; au2 < 5; au2++) { var as = fxEl("fx-spark", "✦"); as.style.setProperty("--a", (au2 * 72) + "deg"); as.style.left = (20 + au2 * 15) + "%"; as.style.top = "22%"; as.style.animationDelay = (0.4 + au2 * 0.2) + "s"; }
        if (sc.fx === "emperor") { fxEl("fx-flash", ""); for (var r = 0; r < 8; r++) { var s2 = fxEl("fx-spark", "✦"); s2.style.setProperty("--a", (r * 45) + "deg"); s2.style.animationDelay = (0.2 + (r % 3) * 0.05) + "s"; } }
      }
      /* 마지막 컷 배지는 정지 컷에서도 보이게 */
      if (sc.fx === "hard") fxEl("fx-hardbadge", "HARD MODE UNLOCKED!");
      if (sc.fx === "hardgo") fxEl("fx-hardbadge", "대마왕의 성으로!");
      if (sc.fx === "path") fxEl("fx-hardbadge", "부하 일곱");
      if (sc.fx === "aurora") fxEl("fx-hardbadge", "하드 모드 완주!");
      stage.setAttribute("data-fx", sc.fx || "");
      voice(i);
      text.textContent = sc.text;
      pg.textContent = (i + 1) + " / " + scenes.length;
      next.textContent = i < scenes.length - 1 ? "다음" : scenes === ENDING || /^he/.test(sc.vo || "") ? "끝" : "시작하기";
      next.focus();
    }
    /* 컷 목소리 (js/voice.js): assets/voice/op<n>·ed<n>·하드 hi·hk·he<n>.mp3, 없으면 브라우저가 say 를 읽음.
       다음·건너뛰기 때 바로 끊김. 설정 '효과음' 끔·목소리 크기 0·컷 화면 🔇 이면 안 나옴 */
    function voice(n) {
      stopVoice();
      var f = scenes === OPENING ? "op" + (n + 1) : scenes === ENDING ? "ed" + (n + 1) : scenes[n].vo;   /* 하드 이야기는 컷마다 vo 에 적어 둠 */
      if (!V || !vox || !f) return;
      V.play(f, scenes[n].say);
    }
    function stopVoice() { if (V) V.stop(); }
    function fxEl(cls, t) { var e = document.createElement("span"); e.className = "fx " + cls; e.textContent = t; stage.appendChild(e); return e; }
    function emoEl(t, size) { var e = document.createElement("span"); e.className = "mascot emoprop"; e.style.width = e.style.height = (size || 90) + "px"; e.style.fontSize = Math.round((size || 90) * 0.8) + "px"; var i = document.createElement("span"); i.className = "emoin"; i.textContent = t; e.appendChild(i); return e; }
    function propEl(id, size) {
      var e = document.createElement("span"), a = root.Assets.A[id];
      e.className = "mascot"; e.style.width = e.style.height = (size || 90) + "px";
      e.innerHTML = a.src ? '<img src="' + a.src + '" alt="">' : '<svg viewBox="' + (a.box || "0 0 120 120") + '">' + a.svg + "</svg>";
      return e;
    }
    function go() { if (i < scenes.length - 1) { i++; show(); } else end(); }
    function key(e) { if (e.key === "Escape") { e.preventDefault(); end(); } }
    ov.querySelector(".story-skip").onclick = end;
    next.onclick = go;
    stage.onclick = go;
    document.addEventListener("keydown", key, true);
    document.body.appendChild(ov);
    show();
    return { end: end };
  }
  var Story = { OPENING: OPENING, ENDING: ENDING, HARD_IN: HARD_IN, HARD_KING: HARD_KING, HARD_END: HARD_END, voices: voices, hardScenes: hardScenes, play: play };
  if (typeof module !== "undefined" && module.exports) module.exports = Story;
  else root.Story = Story;
})(this);
