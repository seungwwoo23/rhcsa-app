/* 아바타 (v19, 통그림 교체 방식): 몸 위에 아이템을 겹치지 않고, 상황에 맞는 전신 그림 한 장을 보여 줌.
   - 클리어 장비: 얻은 장비 개수 n 과 정확히 같은 그림 hero.gear<n>. 없으면 n 보다 작은 개수 중 가장 가까운 그림 (큰 개수 그림은 절대 안 씀). 엔딩 뒤엔 <캐릭터>.king (v50: 팽순·꽥꽥도. 그 그림이 없으면 장비 모습).
   - 특별 아바타 (v23): 한 벌짜리 옷. 한 번에 하나만 입고, 입으면 그 옷의 전신 그림 hero.cos.<id> 한 장. 벗으면 장비 모습.
   - 상자: 여는 순간 뽑음. 일반·황금은 등급 확률대로 모든 옷 중에서, 히든·선물은 늘 아직 없는 옷. 중복 → 조각 (모두 모은 뒤엔 하드 XP). */
(function (root) {
  "use strict";

  /* ───── 장비 그림 (v19): 갖고 있지 않은 장비는 절대 입혀져 보이면 안 됨 ─────
     장비는 유닛 1~8 최종 평가 순서(장갑 → 갑옷 → 회중시계 → 고글 → 망토 → 견장 → 장화 → 검)로만 얻으므로 개수 n 이면 앞의 n 개를 가진 것.
     hero.gear<n> = 그 n 개를 누적해서 입은 그림. 그림이 아직 없으면 hero.gear<n-1>, <n-2> … gear0 순서로 대신하고,
     그것도 없으면 장비 없는 기본 팽수(hero.avatar.base, hero.stage1). 새 그림은 assets/raw/hero.gear<n>.png 를 넣고 tools/cutout.py 만 돌리면 바로 쓰임 */
  var HERO_GEAR_MAX = 8, HERO_GEAR_BARE = ["hero.avatar.base", "hero.stage1"];
  var KING = "hero.king";
  /* 캐릭터 (v45): 하드 모드를 켠 동안 팽순·꽥꽥으로 바꿀 수 있음. 그림 이름은 <pre>.gear<n>, <pre>.cos.<옷 id>.
     팽순·꽥꽥은 그 캐릭터 그림만 씀 (팽수 그림이 섞이면 안 됨). 아직 안 그린 장비 단계는 그 캐릭터의 더 낮은 단계, 안 그린 옷은 '준비 중'으로 잠금.
     엔딩 뒤 왕 모습 (v50): 팽수 금왕관 hero.king, 팽순 여왕 왕관 crush.king, 꽥꽥 깃털 투구 friend.king */
  var CHARS = [{ id: "hero", name: "팽수" }, { id: "crush", name: "팽순" }, { id: "friend", name: "꽥꽥" }];
  /* 캐릭터마다 입는 옷 (v45): 꽥꽥 = FRIEND_ONLY + 공용, 팽순 = CRUSH_ONLY + 공용, 팽수는 전부. 둘 다에 없는 옷이 공용.
     화면의 옷 이름에는 이 구분을 쓰지 않음 */
  var FRIEND_ONLY = ["overalls", "army", "suit", "school", "rider", "emperor-coat", "pirate", "santa-suit", "seol-dorong", "aurora-knight", "joseon-general"];
  var CRUSH_ONLY = ["flower-dress", "check-skirt", "denim-dress", "tweed-set", "ballet-dress", "tennis", "witch-dress", "party-dress", "mermaid", "santa-dress", "skating-dress", "air-frill", "seol-gaksi", "galaxy-queen", "cherry-fairy"];
  function wears(it, ch) { ch = chOf(ch); var id = it && it.id; return !!id && (ch === "hero" || (ch === "friend" ? CRUSH_ONLY : FRIEND_ONLY).indexOf(id) < 0); }
  function kingOf(ch) { return chOf(ch) + ".king"; }
  function chOf(ch) { return ch === "crush" || ch === "friend" ? ch : "hero"; }

  /* ───── 등급 · 상자 ───── */
  var TIERS = [
    { id: "common", name: "일반", color: "#8a94a3", dup: 5 },
    { id: "adv", name: "고급", color: "#2f9e44", dup: 10 },
    { id: "rare", name: "희귀", color: "#1f6feb", dup: 20 },
    { id: "hero", name: "영웅", color: "#8b3fd9", dup: 30 },
    { id: "legend", name: "전설", color: "#e8890c", dup: 50 }
  ];
  var TI = {}; TIERS.forEach(function (t, i) { TI[t.id] = i; });
  /* newOnly = 없는 옷이 있으면 늘 새 옷 (v34). 아니면 가진 옷도 나옴.
     w = 등급 확률 (천분율, 일반/고급/희귀/영웅/전설, 합 1000). 바꾸려면 여기만. 확률 보기 창도 이 값을 그대로 보여 줌 */
  var BOXES = {
    normal: { name: "일반 상자", emoji: "🎁", color: "#3d8bfd", w: [550, 280, 120, 40, 10] },
    gold: { name: "황금 상자", emoji: "💛", color: "#e0a100", w: [0, 470, 330, 160, 40] },
    hidden: { name: "히든 상자", emoji: "🌟", newOnly: true, color: "#7b3fe4", least: 2, w: [0, 0, 550, 320, 130] }   /* 희귀 이상만 (v74). 희귀 이상을 다 모았으면 남은 옷 */,
    gift: { name: "크리스마스 선물", emoji: "🎄", newOnly: true, color: "#c92a2a" },
    bok: { name: "새해 복주머니", emoji: "🧧", newOnly: true, color: "#d6336c" }
  };
  BOXES.gift.w = BOXES.normal.w; BOXES.bok.w = BOXES.normal.w;   /* 포장만 크리스마스, 등급은 일반 상자와 같음 */

  /* ───── 이벤트 (날짜는 여기 한 곳) ───── */
  /* gift: 그 날 들어오면 주는 상자. join: 이 기간에 닉네임을 등록하면 입학 선물이 이 상자이고 items 중 하나가 고르게 나옴 (기간 밖은 일반 상자).
     news: 공지 창 (기기마다 해마다 1번, 설정 → 공지에서 다시 보기). joinLine 은 입학 선물을 아직 안 받은 사람에게만. 설날은 off 를 빼고 gift·join·news 를 채우면 됨 */
  var EVENTS = [
    { id: "xmas", from: "12-01", to: "12-25", banner: "🎄 12월 25일에 오면 선물 상자를 받아요", today: "🎁 오늘 크리스마스 선물을 받으세요!", done: "🎄 메리 크리스마스!",
      gift: { md: "12-25", box: "gift" }, join: { box: "gift", items: ["santa-suit", "santa-dress"] },
      news: { title: "🎄 크리스마스 특별 이벤트", pic: "gift", text: "12월 25일 크리스마스에 들어오면 선물 상자를 하나 드려요!", joinLine: "지금 닉네임을 등록하면 입학 선물도 받아요." } },
    /* 새해 (12-26 ~ 01-01, 해를 넘김): 1월 1일에 들어오면 새해 복주머니. 안에서 새해 한복 두 벌 중 없는 것이 나옴 (items) */
    { id: "newyear", from: "12-26", to: "01-01", banner: "🧧 1월 1일에 오면 새해 복주머니를 받아요", today: "🧧 오늘 새해 복주머니를 받으세요!", done: "🧧 새해 복 많이 받으세요!",
      gift: { md: "01-01", box: "bok", items: ["seol-dorong", "seol-gaksi"], msg: "새해 복 많이 받으세요! 복주머니예요" },
      news: { title: "🧧 새해 특별 이벤트", pic: "bok", text: "1월 1일 새해 첫날에 들어오면 새해 복주머니를 드려요! 복주머니를 열면 새해 한복이 나와요. 1월 2일부터는 상자에서도 새해 한복이 나와요 (영웅 등급, 다른 영웅 옷보다 2배 잘 나와요)." } },
    /* 설날: 해마다 날짜가 달라서 연도별 설 당일 ± days 일. 지금은 설날 아이템이 없어서 쉼 (off) */
    { id: "seol", off: true, lunar: { 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23" }, days: 3, banner: "🧧 설날 이벤트" }
  ];

  /* ───── 특별 아바타 (v25): 한 벌 옷, 등급 낮은 것부터 (옷장도 이 순서) ─────
     새 옷을 넣으려면 여기 한 줄 + 그림 한 장(assets/raw/hero.cos.<id>.png → tools/cutout.py). 옷장·룰렛도 그 그림을 작게 씀.
     개수·확률·문구는 이 목록을 따라 바뀜. 모두 일 년 내내. id 는 아래 GONE 에 없는 새 이름으로 */
  /* w: 같은 등급 안에서 뽑힐 비율 (없으면 1, 2면 두 배). open: 이 날(서울)부터 상자·룰렛에서 나옴 (그 전엔 이벤트 선물로만) */
  function I(id, name, tier, emoji, w, open) { var o = { id: id, name: name, tier: tier, emoji: emoji }; if (w) o.w = w; if (open) o.open = open; return o; }
  var ITEMS = [
    I("hoodie", "후드티와 청바지", "common", "👕"),
    I("tracksuit", "노란 트레이닝복", "common", "🏃"),
    I("pajama", "아기 잠옷", "common", "🌙"),
    I("overalls", "멜빵바지", "common", "👖"),
    I("flower-dress", "꽃무늬 원피스", "common", "👗"),
    I("check-skirt", "가디건과 체크치마", "common", "🧶"),
    I("bunny-pajama", "토끼 잠옷", "common", "🐰"),
    I("denim-dress", "멜빵치마", "common", "🎀"),
    I("army", "군복", "adv", "🎖️"),
    I("suit", "정장", "adv", "🤵"),
    I("tweed-set", "트위드 세트", "adv", "🧥"),
    I("ballet-dress", "발레복", "adv", "🩰"),
    I("school", "학교 교복", "adv", "🎒"),
    I("tennis", "테니스룩", "adv", "🎾"),
    I("rider", "가죽 재킷", "rare", "🏍️"),
    I("emperor-coat", "황제펭귄 신사", "rare", "🐧"),
    I("witch-dress", "꼬마 마녀", "rare", "🧙"),
    I("party-dress", "파티 드레스", "rare", "💃"),
    I("pirate", "해적 선장", "rare", "🏴‍☠️"),
    I("mermaid", "인어 공주", "rare", "🧜"),
    I("snowboard", "스노우보드 세트", "hero", "🏂"),
    I("santa-suit", "산타 복장", "hero", "🎅"),
    I("santa-dress", "산타 원피스", "hero", "🤶"),
    I("skating-dress", "피겨스케이팅", "hero", "⛸️"),
    I("air-frill", "에어프릴셋트", "hero", "👒"),
    I("seol-dorong", "새해 한복 도령", "hero", "🧧", 2, "2027-01-02"),
    I("seol-gaksi", "새해 한복 각시", "hero", "🧧", 2, "2027-01-02"),
    I("aurora-knight", "오로라 용기사", "legend", "🐉"),
    I("joseon-general", "조선 대장군", "legend", "⚔️"),
    I("galaxy-queen", "은하수 여왕", "legend", "🌌"),
    I("cherry-fairy", "벚꽃 선녀", "legend", "🌸")
  ];
  /* 없앤 예전 아이템 id (v24). 저장을 불러올 때 소유·새것 표시에서 지움. 모르는 id 를 다 지우지 않는 까닭:
     새 옷을 얻은 뒤 예전 버전 화면이 열려도 그 옷이 안 지워지게. 여기 있는 id 는 다시 쓰면 안 됨 (얻어도 지워짐) */
  var GONE = ("pot-hat sock-mitts bag-cape fishbone box-crown xmas-scarf earmuffs snow-scarf party-hat cherry-pin ribbon " +
    "pearl holly-pin sunglasses heart-glasses bokjumeoni straw-hat pumpkin flower-crown heart-bag tree-headband " +
    "jobawi xmas-cape ice-wings wizard-hat neon-visor tutu frill-apron hanbok aurora-cape star-tiara dragon-helm " +
    "pink-hanbok princess-dress rudolph santa-hat winter-outfit").split(" ");
  var BY = {}; ITEMS.forEach(function (it) { BY[it.id] = it; });

  /* ───── 날짜 ───── */
  /* 날짜는 한국 시간(서울) 기준 (js/kday.js). 받은 Date 를 서울 날짜로 바꿔서 씀 (이미 바꾼 건 그대로) */
  var KD = root.KDay || (typeof require !== "undefined" ? require("./kday.js") : null);
  function sd(d) { return KD ? KD.wall(d || new Date()) : d || new Date(); }
  function md(d) { d = sd(d); return ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function eventOn(d) {
    d = sd(d);
    var m = md(d);
    for (var i = 0; i < EVENTS.length; i++) {
      var e = EVENTS[i];
      if (e.off) continue;
      if (e.from && (e.from <= e.to ? m >= e.from && m <= e.to : m >= e.from || m <= e.to)) return e;
      if (e.lunar && e.lunar[d.getFullYear()]) {
        var p = e.lunar[d.getFullYear()].split("-"), c = new Date(d.getFullYear(), +p[0] - 1, +p[1]), t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        if (Math.abs((t - c) / 86400000) <= e.days) return e;
      }
    }
    return null;
  }
  /* ───── 저장 상태 ───── */
  function fresh() { return { own: {}, cur: "", boxes: [], lessonBox: {}, examBox: {}, day: "", dayN: 0, dayLs: [], dayBox: "", dayFirst: "", dayRev: "", giftYear: 0, gotGift: {}, seenNew: {}, dupShards: 0, ch: "hero" }; }
  function norm(a) {
    var f = fresh();
    if (!a || typeof a !== "object") return f;
    for (var k in f) if (a[k] === undefined || typeof a[k] !== typeof f[k] || Array.isArray(a[k]) !== Array.isArray(f[k])) a[k] = f[k];
    GONE.forEach(function (id) { delete a.own[id]; delete a.seenNew[id]; });
    for (var e in a.examBox) if (!/^[gh][0-7]$/.test(e) || a.examBox[e] !== 1) delete a.examBox[e];
    /* 더 예전 저장의 wear {부위: id} → 한 벌(cur). 없앤 아이템이거나 안 가진 것이면 벗음 */
    if (a.wear && typeof a.wear === "object" && !a.cur) for (var s in a.wear) if (BY[a.wear[s]] && a.own[a.wear[s]]) { a.cur = a.wear[s]; break; }
    delete a.wear; delete a.gearOff;
    if (a.cur && (!BY[a.cur] || !a.own[a.cur])) a.cur = "";
    /* 예전 상자 이름 → 3단계 (출석·레슨 → 일반, 하드 → 황금, 퍼펙트 → 히든) */
    var OLDK = { attend: "normal", lesson: "normal", hard: "gold", perfect: "hidden" };
    a.boxes.forEach(function (b) { if (b && OLDK[b.k]) b.k = OLDK[b.k]; });
    /* 예전 상자에는 미리 뽑은 결과(id, t)가 들어 있음 → 결과만 지우고 상자는 그대로. 열 때 새 규칙으로 뽑음 */
    a.boxes = a.boxes.filter(function (b) { return b && BOXES[b.k]; }).map(function (b) {
      var r = { k: b.k, at: b.at || 0 }, set = Array.isArray(b.set) ? b.set.filter(function (id) { return BY[id]; }) : [];
      if (set.length) r.set = set;   /* 기간 입학 선물: 받을 때 정한 옷 목록 */
      return r;
    });
    return a;
  }

  function ymd(d) { d = sd(d); return d.getFullYear() + "-" + md(d); }
  var NOW = null;   /* 검사용: 오늘 날짜를 고정 (setNow) */
  function isOpen(it, d) { return !it.open || ymd(d || NOW) >= it.open; }
  function pool(d) { return ITEMS.filter(function (it) { return isOpen(it, d); }); }
  function missing(av) { return pool().filter(function (it) { return !av.own[it.id]; }); }
  function any(list, rnd) { return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]; }
  /* 옷 고르기: 비율(w)만큼 잘 나옴 */
  function anyW(list, rnd) { var t = 0, i; for (i = 0; i < list.length; i++) t += list[i].w || 1; var r = rnd() * t; for (i = 0; i < list.length; i++) { r -= list[i].w || 1; if (r < 0) return list[i]; } return list[list.length - 1]; }
  function pickTier(w, rnd) { var r = rnd() * 1000, a = 0; for (var i = 0; i < w.length; i++) { a += w[i]; if (r < a) return i; } return 0; }
  function tierOrder(ti) { var o = [ti]; for (var k = ti - 1; k >= 0; k--) o.push(k); for (k = ti + 1; k < TIERS.length; k++) o.push(k); return o; }
  /* 아직 없는 아이템 하나 (상자·룰렛 같이 씀): 등급을 먼저 정하고 그 안에서 고르게.
     그 등급을 다 모았으면 한 단계씩 낮은 등급, 그래도 없으면 높은 등급 순서 */
  function pickNew(av, w, rnd, least) {
    var miss = missing(av), rolled = pickTier(w, rnd), order = tierOrder(rolled), c = [];
    if (least) order = order.filter(function (t) { return t >= least; }).concat(order.filter(function (t) { return t < least; }));   /* 히든: 희귀 이상이 하나라도 남았으면 그중에서 */
    for (var i = 0; i < order.length && !c.length; i++) c = miss.filter(function (it) { return TI[it.tier] === order[i]; });
    return { item: anyW(c, rnd), rolled: rolled };
  }
  /* 뽑기 (v34): 등급을 확률 w 로 정하고 그 등급의 모든 옷 중 고르게 (가진 옷도 나옴). newOnly 상자는 없는 옷이 있으면 그중에서만 */
  function draw(av, box, rnd) {
    rnd = rnd || Math.random;
    var w = BOXES[box].w;
    if (BOXES[box].newOnly && missing(av).length) return pickNew(av, w, rnd, BOXES[box].least).item;
    var t = pickTier(w, rnd); return anyW(pool().filter(function (it) { return TI[it.tier] === t; }), rnd);
  }
  /* 상자를 받음. 결과는 열 때 정함 (미리 정하면 여러 상자에 같은 '새 아이템'이 겹쳐 들어감) */
  function give(av, box, d) { var b = { k: box, at: +(d || 0) }; av.boxes.push(b); return b; }
  function joinSet(d) { var e = eventOn(d); return e && e.join || null; }
  /* 홈 띠 글: 선물 날 전에는 D-n, 당일은 받기 전/뒤 */
  function bannerText(av, e, d) {
    d = sd(d); if (!e.gift) return e.banner;
    var p = e.gift.md.split("-"), y = d.getFullYear(), n = Math.round((Date.UTC(y, +p[0] - 1, +p[1]) - Date.UTC(y, d.getMonth(), d.getDate())) / 86400000);
    if (n < -180) n = Math.round((Date.UTC(y + 1, +p[0] - 1, +p[1]) - Date.UTC(y, d.getMonth(), d.getDate())) / 86400000);   /* 해를 넘기는 선물 (12월에 1월 1일) */
    return n > 0 ? e.banner + " D-" + n : n === 0 && !gotGift(av, e, y) ? e.today : e.done;
  }
  function setLeft(av, b) { return (b.set || []).filter(function (id) { return BY[id] && !av.own[id]; }); }
  /* 입학 선물 상자. 무엇이 나올지(목록)는 받을 때 상자에 적어 둠 → 기간이 지나 열어도 그대로. g 를 주면 그 선물로 (관리자 보기) */
  function joinGive(av, d, g) {
    g = g || joinSet(d); var b = give(av, g ? g.box : "normal", d);
    if (g) b.set = g.items.slice();
    return b;
  }
  function gain(av, it) { av.own[it.id] = 1; av.seenNew[it.id] = 1; }
  /* 상자 열기: 여는 순간 뽑아서 av 에 반영 (app.js 가 화면에 보여 주기 전에 바로 저장 → 새로고침으로 다시 뽑을 수 없음).
     새 아이템이면 옷장에, 이미 있으면 중복 조각 1개 (점수 없음). 모두 모은 뒤엔 조각 없이 하드 점수만 */
  function open(av, i, rnd) {
    var b = av.boxes.splice(i, 1)[0];
    if (!b) return null;
    var left = setLeft(av, b), it = left.length ? BY[any(left, rnd || Math.random)] : draw(av, b.k, rnd), dup = !!av.own[it.id], allDone = dup && !missing(av).length, t = TIERS[TI[it.tier]];
    if (!dup) gain(av, it);
    else if (!allDone) av.dupShards = (av.dupShards || 0) + 1;
    return { box: b, item: it, tier: t, dup: dup, xp: dup && allDone ? t.dup : 0, shard: dup && !allDone ? 1 : 0, allDone: allDone };
  }
  /* ───── 행운 룰렛 (v19): 중복 조각 ROULETTE_COST 개 → 아직 없는 아이템 하나 ─────
     등급은 ROULETTE_W (합 1000), 나머지는 상자와 같은 규칙 (pickNew).
     결과는 부르는 순간 정해져 av 에 들어감 */
  var ROULETTE_COST = 5, ROULETTE_W = [550, 280, 130, 35, 5];
  function rouletteReady(av) { return (av.dupShards || 0) >= ROULETTE_COST && missing(av).length > 0; }
  function roulette(av, rnd) {
    rnd = rnd || Math.random;
    if (!rouletteReady(av)) return null;
    var p = pickNew(av, ROULETTE_W, rnd), it = p.item;
    av.dupShards -= ROULETTE_COST; gain(av, it);
    return { item: it, tier: TIERS[TI[it.tier]], rolled: p.rolled, dup: false, xp: 0, roulette: true };
  }
  function count(av) { return ITEMS.filter(function (it) { return av.own[it.id]; }).length; }
  /* 모두 모은 뒤 상자 하나의 점수: "30", 등급이 여러 가지면 "5~30" */
  function dupRange(w) { var x = ITEMS.filter(function (it) { return !w || w[TI[it.tier]]; }).map(function (it) { return TIERS[TI[it.tier]].dup; }), lo = Math.min.apply(null, x), hi = Math.max.apply(null, x); return lo === hi ? String(hi) : lo + "~" + hi; }
  /* 입기: 한 번에 한 벌. 입은 것을 다시 누르면 벗음. 입었으면 true */
  function wear(av, id) {
    if (!BY[id] || !av.own[id]) return false;
    av.cur = av.cur === id ? "" : id; return !!av.cur;
  }
  function picOf(it, ch) { return chOf(ch) + ".cos." + it.id; }

  /* 상자 받는 조건 (app.js 가 부름).
     레슨: 레슨 하나당 일반 상자 평생 1번 (최대 LESSON_BOX_MAX = 20). 첫 시도가 아니어도, 다시 하기든 몇 번째든
     그 레슨을 1개 이하로 틀리고 처음 끝낸 순간 "first".
     매일 (하루 1번씩, v34): 첫 레슨·최종 평가 "day1", 서로 다른 레슨·최종 평가 3개 "day" (v57), 복습 한 번 "rev"(reviewCheck) → 일반 상자 */
  var LESSON_BOX_MAX = 20;
  function gotLessonBox(av, n) { var lb = av.lessonBox[n]; return lb === 1 || !!(lb && typeof lb === "object" && lb.c > 0); }
  function lessonBoxCount(av) { return Object.keys(av.lessonBox).filter(function (k) { return k.charAt(0) !== "u" && gotLessonBox(av, k); }).length; }
  function lessonCheck(av, n, wrong, today) {
    var got = [];
    if (typeof n === "number" && wrong <= 1 && !gotLessonBox(av, n) && lessonBoxCount(av) < LESSON_BOX_MAX) { av.lessonBox[n] = 1; got.push("first"); }
    if (av.day !== today) { av.day = today; av.dayN = 0; av.dayLs = []; }
    /* v57: "레슨 3개" 는 오늘 끝낸 서로 다른 레슨·평가만 (같은 레슨을 다시 끝내도 1개로 봄) */
    if (av.dayLs.indexOf(String(n)) < 0) { av.dayLs.push(String(n)); av.dayN++; }
    if (av.dayFirst !== today) { av.dayFirst = today; got.push("day1"); }
    if (av.dayN >= 3 && av.dayBox !== today) { av.dayBox = today; got.push("day"); }
    return got;
  }
  function reviewCheck(av, today) { if (av.dayRev === today) return []; av.dayRev = today; return ["rev"]; }
  /* 최종 평가 상자 (v34): 통과 → 황금, 힌트 없이 처음부터 다 맞히면 → 히든. 유닛마다 평생 1번씩 (examBox: g0~g7, h0~h7) */
  var EXAM_BOX_MAX = 8;
  function examClean(r) { return r.total > 0 && r.first === r.total && !r.wrong && !r.hints; }
  function gotExamBox(av, kind, ui) { return av.examBox[kind.charAt(0) + ui] === 1; }
  function examBoxCount(av, kind) { var n = 0; for (var i = 0; i < EXAM_BOX_MAX; i++) if (gotExamBox(av, kind, i)) n++; return n; }
  function examCheck(av, ui, clean) {
    return ["gold", "hidden"].filter(function (k) {
      if (k === "hidden" && !clean || gotExamBox(av, k, ui)) return false;
      av.examBox[k.charAt(0) + ui] = 1; return true;
    });
  }
  function hardBox(okNoHint, total, clean) { return clean ? "hidden" : total && okNoHint / total >= 0.5 ? "gold" : null; }
  /* 이벤트 선물을 그 해에 받았는지 (이벤트마다 따로. 크리스마스는 예전 저장 giftYear 도 봄) */
  function gotGift(av, e, y) { return (av.gotGift || {})[e.id] === y || e.id === "xmas" && av.giftYear === y; }
  function giftCheck(av, d) {
    d = sd(d);
    for (var i = 0; i < EVENTS.length; i++) {
      var e = EVENTS[i], g = e.gift;
      if (g && !e.off && md(d) === g.md && !gotGift(av, e, d.getFullYear())) { av.gotGift[e.id] = d.getFullYear(); if (e.id === "xmas") av.giftYear = d.getFullYear(); return g.box; }
    }
    return null;
  }

  /* ───── 그리기 ─────
     opt: { A: Assets.A, n: 얻은 장비 수, king: 엔딩 뒤, cur: 입은 특별 아바타 id, size: px } */
  function srcOf(A, key) { var a = A && A[key]; return a && a.src ? a.src : null; }
  /* 단계식 입기/벗기 (v19): show = 입은 장비 수(0~가진 수). 입지 않은 i번째(1부터) 를 누르면 show=i (1~i 입음),
     입은 i번째를 누르면 show=i-1 (그 장비와 뒤 장비를 벗음). 반환 { show, off: 함께 벗은 뒤 장비 번호들 } */
  function gearClamp(show, have) { return show == null ? have : Math.max(0, Math.min(have, show | 0)); }
  function gearTap(show, have, i) {
    show = gearClamp(show, have);
    if (i < 1 || i > have) return { show: show, off: [] };
    if (i > show) return { show: i, off: [] };
    var off = []; for (var k = i + 1; k <= show; k++) off.push(k);
    return { show: i - 1, off: off };
  }
  function stageOf(n, ch) {
    n = Math.max(0, Math.min(HERO_GEAR_MAX, n | 0)); ch = chOf(ch);
    var fb = []; for (var k = n - 1; k >= 0; k--) fb.push(ch + ".gear" + k);
    return { n: n, img: ch + ".gear" + n, fb: ch === "hero" ? fb.concat(HERO_GEAR_BARE) : fb };
  }
  /* 고를 수 있는 캐릭터: 기본 그림(gear0)이 있어야 함. 옷은 그 캐릭터 그림이 있어야 입힘 */
  function charReady(A, ch) { ch = chOf(ch); return ch === "hero" || !!srcOf(A, ch + ".gear0"); }
  function cosReady(A, it, ch) { return chOf(ch) === "hero" || wears(it, ch) && !!srcOf(A, picOf(it, ch)); }
  /* 그린 장비 단계 수 (0~8), 그린 옷 수 */
  function charArt(A, ch) {
    var g = 0; for (var k = 0; k <= HERO_GEAR_MAX; k++) if (srcOf(A, chOf(ch) + ".gear" + k)) g = k;
    var mine = ITEMS.filter(function (it) { return wears(it, ch); });
    return { gear: g, cos: mine.filter(function (it) { return srcOf(A, picOf(it, ch)); }).length, of: mine.length };
  }
  /* 지금 보여 줄 그림: { src, key }. 특별 아바타를 입었으면 그 전신 그림 한 장, 그 그림이 없으면 장비 모습 (verify 가 빠진 그림을 막음) */
  function look(A, opt) {
    var ch = chOf(opt.ch), st = stageOf(opt.n || 0, ch), keys = (opt.king ? [kingOf(ch)] : []).concat([st.img], st.fb), base = null, key = null;
    for (var i = 0; i < keys.length && !base; i++) if (srcOf(A, keys[i])) { base = srcOf(A, keys[i]); key = keys[i]; }
    var it = opt.cur && BY[opt.cur], pk = it && picOf(it, ch);
    if (pk && wears(it, ch) && srcOf(A, pk)) return { src: srcOf(A, pk), key: pk };
    return { src: base, key: key };
  }
  function el(opt) {
    var doc = typeof document !== "undefined" ? document : root.document, A = opt.A || {}, L = look(A, opt);
    var box = doc.createElement("div");
    box.className = "avatar" + (opt.cls ? " " + opt.cls : "");
    box.style.setProperty("--av", (opt.size || 200) + "px");
    box.setAttribute("role", "img");
    var im = doc.createElement("img"); im.className = "av-base"; im.alt = ""; if (/^(hero|crush|friend)\.cos\./.test(L.key || "")) im.className += " av-fit"; if (L.src) im.src = L.src;
    box.appendChild(im);
    return box;
  }

  var AV = { CHARS: CHARS, wears: wears, FRIEND_ONLY: FRIEND_ONLY, CRUSH_ONLY: CRUSH_ONLY, chOf: chOf, kingOf: kingOf, charReady: charReady, cosReady: cosReady, charArt: charArt, HERO_GEAR_MAX: HERO_GEAR_MAX, gearClamp: gearClamp, gearTap: gearTap, KING: KING, TIERS: TIERS, TI: TI, BOXES: BOXES, EVENTS: EVENTS, bannerText: bannerText, joinSet: joinSet, joinGive: joinGive,
    ITEMS: ITEMS, GONE: GONE, BY: BY, isOpen: isOpen, setNow: function (d) { NOW = d; },
    md: md, eventOn: eventOn, fresh: fresh, norm: norm, draw: draw, give: give, open: open, count: count, wear: wear, picOf: picOf, dupRange: dupRange,
    lessonCheck: lessonCheck, reviewCheck: reviewCheck, ROULETTE_COST: ROULETTE_COST, missing: missing, rouletteReady: rouletteReady, ROULETTE_W: ROULETTE_W, tierOrder: tierOrder, pickTier: pickTier, roulette: roulette, gotLessonBox: gotLessonBox, lessonBoxCount: lessonBoxCount, LESSON_BOX_MAX: LESSON_BOX_MAX, examClean: examClean, gotExamBox: gotExamBox, examBoxCount: examBoxCount, examCheck: examCheck, EXAM_BOX_MAX: EXAM_BOX_MAX, hardBox: hardBox, giftCheck: giftCheck, stageOf: stageOf, look: look, el: el };
  if (typeof module !== "undefined" && module.exports) module.exports = AV;
  else root.AV = AV;
})(this);
