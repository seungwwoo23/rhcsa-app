/* 스토리: 오프닝·엔딩 컷 재생기 (패러디 코미디 톤, 고유 캐릭터·대사).
   컷마다 등장인물 {who, m, x(왼쪽 %), size, anim} 과 자막. 자동으로 넘기지 않고 '다음'·화면 탭으로 넘김.
   등장 움직임은 0.8초 안에 끝남. 건너뛰기, 동작 줄이기면 정지 컷 */
(function (root) {
  "use strict";
  /* 오프닝의 팽수는 늘 아무것도 안 입은 모습 (who: "bare" = hero.gear0). 옷을 입고 다시 봐도 같음 */
  var OPENING = [
    { bg: "art.server-room", cast: [{ who: "bare", m: "idle", x: 8, anim: "in-left" }, { who: "crush", m: "happy", x: 56, anim: "pop" }],
      text: "평화로운 남극 서버실. 셸을 공부하는 팽수에게 명령어보다 신경 쓰이는 건 팽순이었다. '오늘은 꼭 말을 걸어야지…!'" },
    { fx: "beach", art: "art.beach", cast: [],
      text: "남극 바닷가를 걷던 꽥꽥이 파도에 밀려온 은빛 투구를 발견했다. \"아직도 반짝이네? 한번 써 볼까?\"" },
    { fx: "emperor", cast: [{ who: "alpha", m: "idle", x: 26, size: 150, anim: "grow" }],
      text: "투구를 쓰는 순간 은빛 문양이 번쩍였다! \"하하하! 이제 내가 남극의 황제다!\" 전설의 절대투구가 깨어났다." },
    { cast: [{ who: "bare", m: "sad", x: 2, anim: "shake" }, { who: "alpha", m: "idle", x: 38, anim: "walk-off" }, { who: "crush", m: "hypno", x: 64, anim: "walk-off" }],
      text: "투구에 홀린 꽥꽥은 절대투구의 힘으로 팽순을 홀려 데려가 버렸다. \"팽순의 눈빛이 이상해… 저 투구 때문이야!\"" },
    { cast: [{ who: "bare", m: "cheer", x: 28, size: 140, anim: "pop" }],
      art: "art.hero-scene", text: "\"투구의 힘을 꺾으려면 내가 더 강해져야 해. 하나씩 배워서 꼭 팽순을 되찾겠어!\" (유닛 복습을 끝낼 때마다 장비를 얻어요)" }
  ];
  var ENDING = [
    /* 1~3컷 팽수는 장비 8개를 다 갖춘 모습 (who: "full" = hero.gear8) */
    { cast: [{ who: "full", m: "cheer", x: 0, size: 150, anim: "in-left" }, { who: "alpha", m: "idle", x: 50, size: 140, anim: "in-right" }],
      text: "절대투구로 서버실을 장악한 황제 꽥꽥. \"아직도 그 낡은 장비야? 나를 이길 수 있겠어?\"" },
    { cast: [{ who: "full", m: "idle", x: 0, size: 150 }, { who: "alpha", m: "idle", x: 50, size: 140, anim: "shake" }],
      text: "황제: \"절대투구의 힘은 무적이다!\"  팽수: \"모든 서비스에는 종료 명령이 있지!\"  systemctl stop emperor-ego" },
    { cast: [{ who: "full", m: "happy", x: 0, size: 150, anim: "pop" }, { who: "alpha", m: "lose", x: 50, size: 120, anim: "shrink" }],
      text: "치지직—! 투구의 빛이 꺼지고 꽥꽥이 원래대로 돌아왔다. \"어라? 내 힘이 어디 갔지?!\"" },
    /* 변신: 하얀 번쩍 → 반짝이 → 킹카 팽수 → 금왕관 */
    { fx: "transform", cast: [{ who: "king", m: "idle", x: 24, size: 170, anim: "kingpop" }],
      text: "그 순간, 모아 온 장비들이 하나로 빛났다. 왕관, 망토, 은갑옷, 무지개 키보드 검… 킹카 팽수 탄생!" },
    /* 재회: 그림 천천히 줌인 + 하트 */
    { fx: "reunion", art: "art.ending-reunion", cast: [],
      text: "\"팽순… 처음부터 하고 싶은 말이 있었어. 나랑 같이 RHCSA 시험에 도전할래?\"  팽순: \"…응! 같이 가자!\"" },
    /* 꽥꽥이 머쓱하게 들어와서 셋이 나란히 */
    { fx: "trio", cast: [{ who: "king", m: "idle", x: 0, size: 120 }, { who: "crush", m: "happy", x: 34, size: 104 }, { who: "friend", m: "sad", x: 64, size: 104, anim: "sheepish" }],
      text: "꽥꽥: \"그런데… 나도 같이 가면 안 돼?\"  팽수: \"당연하지! 우리 셋이 함께 가는 거야!\"" },
    { fx: "hard", cast: [{ who: "king", m: "idle", x: 26, size: 160, anim: "pop" }],
      text: "기본 수련 완료! 하지만 진짜 모험은 이제부터. 하드 모드가 열렸어요!" }
  ];

  var VOX_KEY = "rhcsa-voice";
  function voiceOn() { try { return localStorage.getItem(VOX_KEY) !== "0"; } catch (e) { return true; } }
  function reduced() { try { return root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  /* 재생: scenes, 끝나면 onDone(). 모든 화면 위 오버레이 */
  function play(scenes, onDone, label) {
    var still = reduced(), i = 0, timer = null, au = null, vox = voiceOn();
    var ov = document.createElement("div");
    ov.className = "story" + (still ? " still" : "");
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", label || "스토리");
    ov.innerHTML = '<div class="story-top"><span class="story-pg" aria-hidden="true"></span><span class="story-tr"><button type="button" class="story-vox" aria-label="목소리"></button><button type="button" class="btn ghost small story-skip">건너뛰기</button></span></div>' +
      '<div class="story-stage" aria-hidden="true"></div><p class="story-text" aria-live="polite"></p>' +
      '<div class="story-foot"><button type="button" class="btn primary story-next" data-primary="1">다음</button></div>';
    var stage = ov.querySelector(".story-stage"), text = ov.querySelector(".story-text"), pg = ov.querySelector(".story-pg"), next = ov.querySelector(".story-next");
    var vb = ov.querySelector(".story-vox");
    function voxLabel() { vb.textContent = vox ? "🔊" : "🔇"; vb.setAttribute("aria-pressed", vox ? "true" : "false"); vb.setAttribute("aria-label", vox ? "목소리 켜짐, 누르면 끔" : "목소리 꺼짐, 누르면 켬"); }
    vb.onclick = function () { vox = !vox; try { localStorage.setItem(VOX_KEY, vox ? "1" : "0"); } catch (e) {} voxLabel(); if (vox) voice(i); else stopVoice(); };
    voxLabel();
    function end() { stopVoice(); clearTimeout(timer); document.removeEventListener("keydown", key, true); if (ov.parentNode) ov.parentNode.removeChild(ov); if (onDone) onDone(); }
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
        var e = c.prop ? propEl(c.prop) : root.Mascot.el(c.m, c.size || 110, "", { who: c.who });
        e.classList.add("actor");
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
        if (sc.fx === "emperor") { fxEl("fx-flash", ""); for (var r = 0; r < 8; r++) { var s2 = fxEl("fx-spark", "✦"); s2.style.setProperty("--a", (r * 45) + "deg"); s2.style.animationDelay = (0.2 + (r % 3) * 0.05) + "s"; } }
      }
      /* 마지막 컷 배지는 정지 컷에서도 보이게 */
      if (sc.fx === "hard") fxEl("fx-hardbadge", "HARD MODE UNLOCKED!");
      stage.setAttribute("data-fx", sc.fx || "");
      voice(i);
      text.textContent = sc.text;
      pg.textContent = (i + 1) + " / " + scenes.length;
      next.textContent = i === scenes.length - 1 ? "시작하기" : "다음";
      next.focus();
    }
    /* 컷 목소리: assets/voice/op<n>.mp3 · ed<n>.mp3 가 있으면 재생 (탭 안에서 부르므로 자동 재생 막힘 없음).
       파일이 없으면 조용히 넘어감. 설정 '효과음' 끔이나 컷 화면 🔇 이면 재생 안 함 */
    function voice(n) {
      stopVoice();
      if (!vox || !(root.Sfx && root.Sfx.enabled ? root.Sfx.enabled() : true) || typeof Audio === "undefined") return;
      try {
        au = new Audio(); au.onerror = function () {}; au.src = "assets/voice/" + (scenes === ENDING ? "ed" : "op") + (n + 1) + ".mp3";
        var pr = au.play(); if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
    function stopVoice() { if (au) { try { au.onerror = null; au.pause(); au.removeAttribute("src"); au.load(); } catch (e) {} au = null; } }
    function fxEl(cls, t) { var e = document.createElement("span"); e.className = "fx " + cls; e.textContent = t; stage.appendChild(e); return e; }
    function propEl(id) {
      var e = document.createElement("span"), a = root.Assets.A[id];
      e.className = "mascot"; e.style.width = e.style.height = "90px";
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
  var Story = { OPENING: OPENING, ENDING: ENDING, play: play };
  if (typeof module !== "undefined" && module.exports) module.exports = Story;
  else root.Story = Story;
})(this);
