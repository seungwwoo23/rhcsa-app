/* 하드 모드 보스 (v53): 대마왕의 부하 천적이 하드 맵 유닛마다 한 마리씩 지킴.
   - 유닛 1~2 얼룩무늬물범, 3 상어, 4~7 범고래(부하), 8 대마왕 범고래 (v54). 난이도 별 ★1,2,2,3,3,4,4,5 (1 + 유닛 × 4/7 반올림).
   - 그 유닛 하드 문제를 모두 깨기 전엔 그림자. 다 깨면 도전 가능 → 보스전 통과하면 '물리침', 다음 유닛 하드가 열림.
   - 이미 한 번이라도 푼 하드 문제는 유닛이 잠겨도 계속 열려 있음 (진행이 갑자기 잠기지 않게).
   - 그림: assets/chars/boss.<art>.webp (assets/raw/boss.<art>.png → tools/cutout.py). 없으면 🏆 관문 노드. */
(function (root) {
  "use strict";
  /* v54: 1~2 물범 < 3 상어 < 4~7 범고래(부하) < 8 대마왕 범고래. emo = 그림이 없을 때 대결 무대의 그림자.
     v67: 여덟 마리가 모두 다른 무기·이름·대사. 모두 '빼앗긴 투구' 줄거리와 이어짐 (js/story.js HARD_IN).
     line 소개 화면 대사, come 등장, win 우리가 이겼을 때 보스의 말, lose 우리가 졌을 때 보스의 말 */
  var EMO = { "leopard-seal": "", shark: "🦈", orca: "🐋", "orca-king": "🐋" };
  /* 물범 이모지(🦭)는 옛 기기에 없어 네모로 보임 → 그림자용 SVG */
  var SIL = { "leopard-seal": '<svg viewBox="0 0 120 80" width="120" height="80"><path d="M8 62 C20 40 44 30 70 32 C84 22 104 22 112 34 C118 44 108 52 98 52 C96 62 88 70 74 72 L18 74 C10 74 4 70 8 62 Z M30 72 L14 80 L40 74 Z M60 60 L70 78 L78 64 Z"/></svg>' };
  var UNIT = ["leopard-seal", "leopard-seal", "shark", "orca", "orca", "orca", "orca", "orca-king"];
  var FOE = [
    { art: "seal-trident", name: "삼지창 물범", come: "삼지창 물범이 성으로 가는 길을 막아섰다!",
      line: "나는 첫 번째 문지기다. 대마왕님께 받은 투구의 힘을 보여 주마!", win: "으윽, 투구의 힘이 빠져나간다…", lose: "그 실력으로 투구를 되찾겠다고?" },
    { art: "seal-twin", name: "쌍검 물범", come: "쌍검 물범이 칼 두 자루를 빼 들었다!",
      line: "투구를 잘 지키면 물고기를 산더미로 받기로 했어. 절대 못 지나가!", win: "두 자루로도 안 되다니… 내 물고기!", lose: "두 자루를 막기엔 아직 느려!" },
    { art: "shark-harpoon", name: "작살 상어", come: "작살 상어가 물살을 가르며 나타났다!",
      line: "투구를 찾으러 왔다고? 내 작살은 실수를 놓치지 않는다!", win: "내 작살이 빗나가다니!", lose: "실수 하나면 충분하지!" },
    { art: "orca-axe", name: "도끼 범고래", come: "도끼 범고래가 얼음을 쪼개며 다가왔다!",
      line: "느껴지나? 이 도끼에도 투구의 힘이 깃들어 있다!", win: "도끼의 빛이 꺼졌어… 대마왕님, 죄송합니다!", lose: "도끼 한 번에 무너지는군!" },
    { art: "orca-mace", name: "철퇴 범고래", come: "쿵! 철퇴 범고래가 성문 앞에 내려섰다!",
      line: "여기가 대마왕 성의 문이다. 투구를 보고 싶으면 나부터 넘어라!", win: "성문이… 열려 버렸다!", lose: "성문은 오늘도 튼튼하다!" },
    { art: "orca-shield", name: "방패 범고래", come: "방패 범고래가 성안 복도를 막아섰다!",
      line: "투구는 이 방패 뒤에 있다. 뚫을 수 있겠나?", win: "내 방패를 뚫다니, 정말 강하구나.", lose: "내 방패에는 흠집 하나 없다!" },
    { art: "orca-sword", name: "대검 범고래", come: "마지막 부하, 대검 범고래가 칼을 뽑았다!",
      line: "나는 대마왕님의 오른팔이다. 투구를 가진 그분께는 아무도 못 간다!", win: "졌다. 대마왕님은 맨 위층에 계신다.", lose: "돌아가라. 그분은 나보다 훨씬 강하다." },
    { art: "orca-king", name: "대마왕 범고래", come: "대마왕 범고래가 모습을 드러냈다!",
      line: "투구의 절대적인 힘 앞에 무릎 꿇어라!", win: "내 힘이… 투구가 나를 떠난다!", lose: "하하하! 투구도 바다도 영원히 내 것이다!" }
  ];
  var ROLE = { "leopard-seal": "S", shark: "H", orca: "O", "orca-king": "B" };   /* 목소리 (js/voice.js) */
  /* 우리 편의 대답: 보스마다 다름 (v70) */
  var GO = ["빌린 힘은 무섭지 않아. 길을 열어 줘!", "물고기보다 소중한 걸 찾으러 왔어. 지나갈게!", "실수해도 다시 일어나면 돼. 덤벼!", "투구의 힘을 나쁜 데 쓰게 둘 수 없어!",
    "문이 아무리 무거워도 명령어로 열겠어!", "힘이 아니라 정확한 한 줄로 뚫을 거야!", "대마왕의 오른팔이라고? 우리 셋이면 넘을 수 있어!", "투구도 왕관도 돌려받겠어!"];
  /* 이긴 결과 화면의 한마디: [주인공, 동료들] (v71). 대마왕은 app.js 에 따로 */
  var CHEER = [[["첫 문을 열었어!", "이 기세로 가자!"], ["삼지창도 별거 아니네!", "시작이 좋아!"], ["첫 승리야!", "다음 길도 같이 가자!"]],
    [["칼 두 자루도 문제없어!", "물고기는 나눠 먹자!"], ["두 자루 다 피했어!", "손이 정말 빨랐어!"], ["정확한 한 줄이 이겼어!", "배고픈데 물고기부터 먹자!"]],
    [["작살보다 내 손이 빨랐어!", "바다가 조용해졌어!"], ["작살을 모두 피했어!", "이제 마음 놓고 건너자!"], ["실수해도 다시 일어났어!", "그게 제일 멋져!"]],
    [["도끼의 빛이 꺼졌어!", "투구에 한 걸음 가까워졌어!"], ["얼음 벌판을 건넜어!", "저기 성이 보여!"], ["도끼보다 명령어가 강해!", "맞아, 끝까지 가자!"]],
    [["성문이 활짝 열렸어!", "드디어 성 안이다!"], ["무거운 문도 한 줄로 열었어!", "조용히 들어가자!"], ["철퇴도 우리를 못 막아!", "이제 성 안이야!"]],
    [["방패의 빈틈을 찾았어!", "역시 정확한 한 줄이야!"], ["단단한 방패도 뚫었어!", "위층으로 올라가자!"], ["힘보다 정확함이야!", "투구가 가까이 있어!"]],
    [["마지막 부하까지 이겼어!", "이제 대마왕만 남았어!"], ["대마왕의 오른팔을 이겼어!", "맨 위층으로 가자!"], ["부하 일곱을 모두 이겼어!", "셋이면 할 수 있어!"]],
    [["되찾았어! 마을 서버를 켜러 가자!", "우리가 해냈어!"], ["투구도 왕관도 돌아왔어!", "이제 집에 가자!"]]];
  var RECHEER = [["좋은 시합이었어!", "다음에 또 하자!"], ["실력이 더 늘었어!", "정말 멋진 승부였어!"], ["오늘도 재미있었어!", "모두 수고했어!"]];
  /* 장비 탭 이야기: 물리친 부하 수(0~7)마다 (v71) */
  var ROAD = ["셋은 대마왕의 성으로 떠났어요. 길목마다 부하 일곱이 기다려요.", "첫 문지기 삼지창 물범을 지났어요. 다음은 칼 두 자루를 쓰는 쌍검 물범이에요.", "쌍검 물범도 길을 비켰어요. 깊은 바다에서 작살 상어가 노리고 있어요.",
    "작살 상어의 바다를 건넜어요. 얼음 벌판에는 도끼 범고래가 서 있어요.", "도끼의 빛이 꺼졌어요. 멀리 대마왕의 성문과 철퇴 범고래가 보여요.", "성문을 열고 성 안으로 들어왔어요. 복도는 방패 범고래가 막고 있어요.",
    "방패를 뚫고 위층으로 올라왔어요. 대마왕의 오른팔, 대검 범고래만 넘으면 돼요.", "부하 일곱을 모두 이겼어요! 이제 맨 위층의 대마왕만 남았어요."];
  function road(S) { var n = 0; while (n < 7 && won(S, n)) n++; return ROAD[n]; }
  /* 대마왕을 이긴 뒤의 재도전 (v70): 투구를 되찾았고 모두 화해했으니 연습 시합. 종족마다 한 벌 */
  var RE = {
    S: { line: "투구의 힘은 없지만 실력은 그대로야. 한 판 붙자!", win: "역시 강하네. 또 졌다!", lose: "이번엔 내가 이겼다! 또 와." },
    H: { line: "작살 연습 상대가 필요했어. 사양 않고 간다!", win: "아이고, 또 빗나갔네!", lose: "하하, 오늘은 내 작살이 더 빨랐어!" },
    O: { line: "이제 우리는 마을의 친구다. 실력을 겨뤄 보자!", win: "좋은 승부였다!", lose: "오늘은 내가 이겼군. 언제든 다시 와라." },
    B: { line: "이번엔 투구 없이 내 힘으로 겨뤄 보고 싶다. 덤벼라!", win: "졌다! 힘은 이렇게 겨뤄야 재미있지.", lose: "하하! 이번엔 내 승리다. 또 놀러 와라." }
  };
  var REGO = "오늘은 연습 시합이야. 한 판 더!", REDOWN = "연습 시합에서 이겼다! 모두 웃으며 손을 흔들었다.", WHO = { hero: "P", crush: "M", friend: "K" };
  var DOWN = "하트를 모두 잃었다… 숨을 고르고 다시 도전하자!";
  /* 별에 따라: 문제 수, 하트, 힌트(보스전 전체에서 쓸 수 있는 횟수), 시나리오·문제 해결 유형 최소 개수 */
  var RULE = { 1: { q: 3, hearts: 3, hints: 1, st: 0 }, 2: { q: 4, hearts: 3, hints: 1, st: 0 }, 3: { q: 4, hearts: 2, hints: 0, st: 0 },
    4: { q: 5, hearts: 2, hints: 0, st: 1 }, 5: { q: 6, hearts: 2, hints: 0, st: 2 } };
  function star(ui, n) { n = n || UNIT.length; return Math.round(1 + ui * 4 / (n - 1)); }
  /* re = 대마왕을 이긴 뒤 (연습 시합 대사) */
  function of(ui, re) {
    var k = UNIT[ui], s = star(ui), f = re ? RE[ROLE[k]] : FOE[ui];
    return { ui: ui, re: !!re, kind: k, name: FOE[ui].name, star: s, rule: RULE[s], line: f.line, come: FOE[ui].come, win: f.win, lose: f.lose, role: ROLE[k], vo: "b" + (ui + 1), vr: re ? "re-" + ROLE[k] : "b" + (ui + 1), vd: re ? "re-down" : "b" + (ui + 1) + "-down", go: re ? REGO : GO[ui], cheer: re ? RECHEER : CHEER[ui], vgo: (re ? "re-go-" : "b" + (ui + 1) + "-go-"), emo: EMO[k], art: "boss." + FOE[ui].art, last: ui === UNIT.length - 1, xp: 10 * s };
  }
  /* 받침에 맞는 조사: ga("상어") → "상어가", ga("범고래 대마왕") ... */
  function jong(w) { var c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 > 0; }
  function ga(w) { return w + (jong(w) ? "이" : "가"); }
  function eui(w) { return w + "의"; }
  /* 대결 문구 (턴마다) */
  var HIT = [" 공격! 정확한 명령어가 꽂혔다!", " 한 줄이 보스의 빈틈에 꽂혔다!", " 명령어가 번개처럼 날아갔다!", " Enter 한 방에 보스가 휘청거린다!"];   /* 맞힐 때마다 차례로 (v73) */
  /* 물리친 순간의 한 줄: 보스마다 다름 (v74). 대마왕은 따로 */
  var FELL = ["성으로 가는 첫 길이 열렸다.", "칼 두 자루가 얼음 위로 떨어졌다.", "거친 바다가 조용해졌다.", "도끼에서 투구의 빛이 꺼졌다.", "잠긴 성문이 활짝 열렸다.", "막혀 있던 복도가 뚫렸다.", "이제 대마왕만 남았다."];
  function say(kind, b, lead, n) {
    if (kind === "hit") return eui(lead) + HIT[(n || 0) % HIT.length];
    if (kind === "hurt") return eui(b.name) + " 반격! 하트를 하나 잃었다.";
    if (kind === "lose") return DOWN;
    if (kind === "win") return b.re ? REDOWN : b.last ? "대마왕 범고래가 쓰러지고, 투구가 원래 빛을 되찾았다!" : ga(b.name) + " 쓰러졌다! " + FELL[b.ui];
    return "";
  }
  /* 보스 목소리 파일 이름 → 읽을 말: b<n>-line·come·win·down·lose, 우리 편 대답 b<n>-go-<캐릭터>, 졌을 때 blost, 연습 시합 re-<종족>-line·win·lose, re-go-<캐릭터>, re-down */
  function voices() {
    var o = { blost: [["N", DOWN]] };
    UNIT.forEach(function (k, ui) {
      var b = of(ui);
      o[b.vo + "-line"] = [[b.role, b.line]]; o[b.vo + "-come"] = [["N", b.come]]; o[b.vo + "-win"] = [[b.role, b.win]]; o[b.vo + "-lose"] = [[b.role, b.lose]]; o[b.vo + "-down"] = [["N", say("win", b)]];
    });
    Object.keys(WHO).forEach(function (c) { GO.forEach(function (t, i) { o["b" + (i + 1) + "-go-" + c] = [[WHO[c], t]]; }); o["re-go-" + c] = [[WHO[c], REGO]]; });
    Object.keys(RE).forEach(function (r) { ["line", "win", "lose"].forEach(function (k) { o["re-" + r + "-" + k] = [[r, RE[r][k]]]; }); });
    o["re-down"] = [["N", REDOWN]];
    return o;
  }
  function won(S, ui) { return !!(S && S.boss && S.boss[ui]); }
  /* 관리자 테스트판(js/admin-seed.js 가 있을 때만)에서는 순서와 상관없이 모든 보스에 도전 가능 (v64). 일반판엔 ADMIN 이 없음 */
  function admin() { return !!root.ADMIN; }
  /* 유닛 하드가 열렸는지: 첫 유닛은 늘, 다음은 앞 보스를 물리쳐야 */
  function unitOpen(S, ui) { return admin() || ui === 0 || won(S, ui - 1); }
  /* 보스 상태: beaten / ready / shadow. left = 도전까지 남은 하드 문제 수 */
  function state(S, ui, ls) {
    var left = (ls || []).filter(function (n) { return !(S.hardDone && S.hardDone[n]); }).length;
    if (won(S, ui)) return { st: "beaten", left: 0 };
    return { st: unitOpen(S, ui) && (!left || admin()) ? "ready" : "shadow", left: left, open: unitOpen(S, ui) };
  }
  var ST = { scenario: 1, trouble: 1 };
  /* 보스전 문제: 레슨들(ns)의 하드 문제에서 rule.q 개. 레슨을 돌아가며 고르고, 시나리오·문제 해결 유형을 rule.st 개 이상.
     v70: 속도전은 한 판에 하나까지, 첫 문제로는 안 나옴. 대마왕전(별 5)의 마지막은 늘 HB.KING.
     v71: 대마왕전에는 앞 보스전에서 본 문제(seen = {문제 id: 1})를 빼고 냄. 남은 문제로 규칙을 못 채울 만큼 많이 봤을 때만 다시 섞음 */
  function unseen(list, seen, need, st) {
    var a = list.filter(function (p) { return !(seen && seen[p.id]); });
    return a.filter(function (p) { return p.type !== "speed"; }).length >= need && a.filter(function (p) { return ST[p.type]; }).length >= st ? a : list;
  }
  /* v72: 핵심 명령 묶음(HB.kits)이 같은 문제는 한 판에 하나만, 대마왕의 마지막 문제와 겹치는 묶음도 뺌 */
  function clash(HB, p, ids) { var k = HB.kits(p.id); return ids.some(function (id) { return HB.kits(id).some(function (x) { return k.indexOf(x) >= 0; }); }); }
  /* v74: 한 유형은 마지막 문제까지 합쳐 많아야 두 번, 같은 유형은 연달아 안 나오고, 속도전은 첫 문제가 아님.
     같은 레슨(주제)·같은 명령 묶음도 되도록 떨어뜨림. 순서를 못 만들면 null */
  function order(HB, o, king, r) {
    var best = null, bs = 1e9;
    for (var t = 0; t < 60 && bs > 0; t++) {
      var q = r.shuffle(o), s = q[0].type === "speed" ? 1000 : 0, w = king ? q.concat([king]) : q;
      for (var i = 1; i < w.length; i++) s += (w[i].type === w[i - 1].type ? 1000 : 0) + (w[i].n === w[i - 1].n ? 1 : 0) + (clash(HB, w[i], [w[i - 1].id]) ? 5 : 0);
      if (s < bs) { bs = s; best = q; }
    }
    return bs < 1000 ? best : null;
  }
  function kinds(o, king) { var c = {}; o.forEach(function (p) { c[p.type] = (c[p.type] || 0) + 1; }); if (king) c[king.type] = (c[king.type] || 0) + 1; return c; }
  function typesOk(c, maxSpeed) { return Object.keys(c).every(function (t) { return c[t] <= (t === "speed" ? maxSpeed : 2); }); }
  /* 유닛 보스: 되는 조합을 모두 만들어 둠. 묶음이 안 겹치는 조합만으로 문제가 고루 안 나오면(늘 나오거나 한 번도 안 나옴) 한 쌍까지만 겹침을 허용 */
  var SETS = {};
  function unitSets(HB, full, k, st) {
    var key = full.map(function (p) { return p.id; }).join() + k; if (SETS[key]) return SETS[key];
    var all = [], r = HB.rng(7);
    (function go(i, o) {
      if (o.length === k) {
        if (o.filter(function (p) { return ST[p.type]; }).length < Math.min(st, k) || !typesOk(kinds(o), 2) || !order(HB, o, null, r)) return;
        var c = 0; o.forEach(function (p, a) { o.slice(a + 1).forEach(function (q) { if (clash(HB, p, [q.id])) c++; }); });
        if (c <= 1) all.push({ o: o, c: c, sp: kinds(o).speed || 0 });
        return;
      }
      for (var j = i; j < full.length; j++) go(j + 1, o.concat([full[j]]));
    })(0, []);
    var out = null;
    [[0, 1], [0, 2], [1, 1], [1, 2]].some(function (lv) {
      out = all.filter(function (s) { return s.c <= lv[0] && s.sp <= lv[1]; });
      var sh = share(full, out);
      return full.every(function (p) { return sh[p.id] > 0 && sh[p.id] <= 0.75; });
    });
    return SETS[key] = out;
  }
  /* 문제 하나를 고르게 뽑고, 그 문제가 든 조합 중 하나를 고를 때의 등장 비율 */
  function share(full, sets) {
    var sh = {}; full.forEach(function (p) { sh[p.id] = 0; });
    full.forEach(function (star) {
      var w = sets.filter(function (s) { return s.o.indexOf(star) >= 0; });
      w.forEach(function (s) { s.o.forEach(function (p) { sh[p.id] += 1 / w.length / full.length; }); });
    });
    return sh;
  }
  function pickSet(HB, ns, rule, seed, seen) {
    var r = HB.rng(seed), king = rule === RULE[5] && HB.KING, old = king && seen || {}, out = null;
    var full = [].concat.apply([], ns.map(function (n) { return HB.forLesson(n); })), k = Math.min(rule.q, full.length) - (king ? 1 : 0);
    if (!king) {
      var sets = unitSets(HB, full, k, rule.st), w = [];
      r.shuffle(full).some(function (star) { w = sets.filter(function (s) { return s.o.indexOf(star) >= 0; }); return w.length; });
      if (w.length) out = order(HB, r.shuffle(w)[0].o, null, r);
    } else {
      /* 대마왕: 마지막 문제와 묶음이 안 겹치는 문제 중에서, 레슨을 다 다르게. 안 본 문제 먼저 */
      var pool = full.filter(function (p) { return !clash(HB, p, [king.id]); }), fresh = pool.filter(function (p) { return !old[p.id]; });
      [fresh, pool].some(function (list) {
        for (var t = 0; t < 200 && !out; t++) {
          var o = [];
          r.shuffle(list).forEach(function (p) {
            if (o.length < k && !o.some(function (x) { return x.n === p.n; }) && typesOk(kinds(o.concat([p]), king), 1) && !clash(HB, p, o.map(function (x) { return x.id; }))) o.push(p);
          });
          if (o.length === k && o.filter(function (p) { return ST[p.type]; }).length >= rule.st) out = order(HB, o, king, r);
        }
        return out;
      });
    }
    if (!out) out = r.shuffle(full).slice(0, k);
    if (king) out.push(king);
    return out.map(function (p, j) { return HB.inst(p, (seed * 37 + j * 7919 + 29) >>> 0); });
  }
  /* 못 푼 문제를 어떻게 다시 낼지 (v70): 값을 바꿔 뒤에, 대마왕의 마지막 문제보다는 앞에. 속도전은 이번 판에 안 나온 다른 유형으로 */
  function requeue(HB, set, x, ns, seed, seen) {
    var p = HB.find(x.id), used = set.map(function (y) { return y.id; });
    if (x.type === "speed") {
      var c = HB.rng(seed).shuffle(unseen([].concat.apply([], ns.map(function (n) { return HB.forLesson(n); })), set[set.length - 1].king ? seen : null, set.length + 1, 0).filter(function (y) { return y.type !== "speed" && used.indexOf(y.id) < 0; }));
      var rest = used.filter(function (id) { return id !== x.id; }); p = c.filter(function (y) { return !clash(HB, y, rest); })[0] || c[0] || p;   /* 되도록 이번 판에 없던 명령 묶음으로 (v72) */
    }
    if (!p) return;
    var end = set.length - 1, last = !x.king && set[end].king ? end : set.length, cur = set.indexOf(x);
    /* 바로 옆(방금 푼 문제 포함)이 같은 유형이 아닌 자리로. 그런 자리가 없으면 유형이 다른 새 문제로 바꿈 (v74) */
    function near(i, ty) { return (set[i - 1].type === ty ? 1 : 0) + (set[i] && set[i].type === ty ? 1 : 0); }
    function spot(ty) { for (var i = last, a = last; i > cur; i--) if (near(i, ty) < near(a, ty)) a = i; return a; }
    var at = spot(p.type);
    if (near(at, p.type) && !x.king) {
      var left = set.slice(cur + 1), q = HB.rng(seed + 1).shuffle([].concat.apply([], ns.map(function (n) { return HB.forLesson(n); }))).filter(function (y) {
        return used.indexOf(y.id) < 0 && (y.type !== "speed" || set.filter(function (z) { return z.type === "speed"; }).length < 2) && !near(spot(y.type), y.type) && left.filter(function (z) { return z.type === y.type; }).length < 2 && !(set[end].king && clash(HB, y, [set[end].id]));
      });
      if (q.some(function (y) { return y.type !== "speed"; })) q = q.filter(function (y) { return y.type !== "speed"; });   /* 속도전은 다른 것이 없을 때만 */
      if (q.length) { p = q.filter(function (y) { return !(seen && seen[y.id]) && !clash(HB, y, left.map(function (z) { return z.id; })); })[0] || q[0]; at = spot(p.type); }
    }
    set.splice(at, 0, HB.inst(p, seed >>> 0));
  }
  /* 보스전 레슨: 대마왕은 모든 유닛, 나머지는 그 유닛 */
  function lessons(units, ui, has) {
    var ls = ui === units.length - 1 ? [].concat.apply([], units.map(function (u) { return u.ls; })) : units[ui].ls;
    return ls.filter(function (n) { return !has || has(n); });
  }
  var Boss = { FOE: FOE, EMO: EMO, SIL: SIL, voices: voices, say: say, ga: ga, UNIT: UNIT, RULE: RULE, star: star, of: of, won: won, unitOpen: unitOpen, state: state, pickSet: pickSet, requeue: requeue, lessons: lessons, road: road };
  if (typeof module !== "undefined" && module.exports) module.exports = Boss;
  else root.Boss = Boss;
})(this);
