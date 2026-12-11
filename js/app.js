/* 셸 한 줄 — 화면과 진행 로직 */
(function () {
  "use strict";
  var KEY = "rhcsa-full-v1", MAXH = 5, REGEN = 10 * 60 * 1000, GOAL = 30;

  var LBY = {}, ORDER = [];
  LESSONS.forEach(function (l) { LBY[l.n] = l; });
  UNITS.forEach(function (u, ui) { u.ls.forEach(function (n) { ORDER.push(n); LBY[n].unit = ui; }); });

  /* ───── 저장 ───── */
  function fresh() {
    return { v: 1, xp: 0, hearts: MAXH, heartAt: Date.now(), streak: 0, lastDay: "", today: "", todayXp: 0,
      done: {}, unitDone: {}, miss: {}, set: { theme: "system", typing: false, unlockAll: false, sound: true } };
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
      if (d && d.v === 1) { var f = fresh(); for (var k in f) if (d[k] == null) d[k] = f[k]; for (var s in f.set) if (d.set[s] == null) d.set[s] = f.set[s]; S = d; }
    } catch (e) { S = fresh(); }
    regen();
    if (S.lastDay && S.lastDay !== day(0) && S.lastDay !== day(-1)) S.streak = 0;
    if (S.today !== day(0)) { S.today = day(0); S.todayXp = 0; }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function day(off) { var d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function regen() {
    if (S.hearts >= MAXH) { S.hearts = MAXH; return; }
    var n = Math.floor((Date.now() - S.heartAt) / REGEN);
    if (n > 0) { S.hearts = Math.min(MAXH, S.hearts + n); S.heartAt += n * REGEN; }
  }
  function loseHeart() { if (S.hearts >= MAXH) S.heartAt = Date.now(); S.hearts = Math.max(0, S.hearts - 1); save(); }
  function nextHeartMin() { return Math.max(1, Math.ceil((S.heartAt + REGEN - Date.now()) / 60000)); }
  function addXp(n) { if (S.today !== day(0)) { S.today = day(0); S.todayXp = 0; } S.xp += n; S.todayXp += n; }
  function touchStreak() {
    var t = day(0);
    if (S.lastDay === t) return false;
    S.streak = S.lastDay === day(-1) ? S.streak + 1 : 1;
    S.lastDay = t;
    return true;
  }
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
  function code(t) { return h("code", null, [t]); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function link(href, text) { return h("a", { class: "link", href: href, target: "_blank", rel: "noopener" }, [text]); }
  function notionUrl(n) { return NOTION_PAGE + "#" + LBY[n].block; }
  var toastT;
  function toast(msg) { var t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  function screen(cls) { closeModal(); app.textContent = ""; window.scrollTo(0, 0); var s = h("main", { class: "screen " + (cls || "") }); app.append(s); return s; }

  var modalEl = null, modalBack = null;
  function modal(title, body, actions) {
    closeModal();
    modalBack = document.activeElement;
    var head = h("div", { class: "row", style: "margin:0 0 6px" }, [h("h2", { text: title, style: "flex:1;margin:0" }), h("button", { class: "iconbtn", "aria-label": "닫기", text: "✕", onclick: closeModal })]);
    var box = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title }, [head].concat(body));
    var row = h("div", { class: "row" });
    actions.forEach(function (a) { row.append(h("button", { class: "btn " + (a.cls || "ghost"), text: a.text, onclick: function () { closeModal(); if (a.fn) a.fn(); } })); });
    box.append(row);
    modalEl = h("div", { class: "modal-bg", onclick: function (e) { if (e.target === modalEl) closeModal(); } }, [box]);
    document.body.append(modalEl);
    var f = row.querySelector("button"); if (f) f.focus();
  }
  function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; if (modalBack && document.contains(modalBack)) modalBack.focus(); } }

  function isUnlocked(n) {
    if (S.set.unlockAll) return true;
    var i = ORDER.indexOf(n);
    return i === 0 || !!S.done[ORDER[i - 1]];
  }
  function unitComplete(ui) { return UNITS[ui].ls.every(function (n) { return S.done[n]; }); }
  function currentLesson() { for (var i = 0; i < ORDER.length; i++) if (!S.done[ORDER[i]]) return ORDER[i]; return null; }

  /* ───── 상단 상태 ───── */
  function statsBar() {
    regen();
    var heartTxt = S.hearts >= MAXH ? "가득" : nextHeartMin() + "분 뒤 +1";
    return h("div", { class: "stats" }, [
      h("div", { class: "stat fire", title: "연속 학습일", "aria-label": "연속 학습 " + S.streak + "일" + (S.lastDay === day(0) ? ", 오늘 완료" : ", 오늘 아직") }, [h("b", { text: "🔥 " + S.streak }), h("small", { text: S.lastDay === day(0) ? "오늘 ✓" : "일" })]),
      h("div", { class: "stat xp", "aria-label": "경험치 " + S.xp + " XP" }, [h("b", { text: "⚡ " + S.xp }), h("small", { text: "XP" })]),
      h("div", { class: "stat heart", id: "heartStat", "aria-label": "하트 " + S.hearts + "개, " + heartTxt }, [h("b", { text: "♥ " + S.hearts }), h("small", { text: heartTxt })])
    ]);
  }
  function tabbar(cur) {
    var tabs = [["home", "🏠", "학습"], ["review", "🔁", "복습"], ["dict", "📖", "용어 사전"], ["settings", "⚙️", "설정"]];
    return h("div", { class: "tabbar" }, [h("nav", { "aria-label": "주 메뉴" }, tabs.map(function (t) {
      return h("button", { class: "tab", "aria-current": t[0] === cur ? "page" : null, onclick: function () { go(t[0]); } }, [h("span", { class: "ic", "aria-hidden": "true", text: t[1] }), t[2]]);
    }))]);
  }
  function go(name) { ({ home: home, review: reviewHome, dict: dictScreen, settings: settings })[name](); }

  /* ───── 홈: 학습 경로 ───── */
  var ZIG = [0, 44, 66, 44, 0, -44, -66, -44];
  function home() {
    var s = screen("tabbed");
    s.append(statsBar());
    var pct = Math.min(100, Math.round(S.todayXp / GOAL * 100));
    var pend = loadSess();
    var line = pend ? "풀던 레슨부터 이어서 해 볼까요?" : S.hearts <= 0 ? "복습을 끝내면 하트가 3개 차요!" : pct >= 100 ? "오늘 목표 달성! 멋져요" :
      ["오늘도 셸 한 줄!", "명령은 손이 기억해요.", "모르면 💡 힌트부터 눌러요.", "틀려도 괜찮아요, 다시 나와요."][new Date().getDate() % 4];
    s.append(h("div", { class: "greet" }, [Mascot.el(pend ? "idle" : S.hearts <= 0 ? "cheer" : pct >= 100 ? "happy" : "idle", 64),
      h("div", { class: "greet-r" }, [h("p", { class: "bubble", text: line }),
        h("div", { class: "goal" }, [
          h("div", { class: "row sub" }, [h("span", { text: "오늘 목표 " + Math.min(S.todayXp, GOAL) + " / " + GOAL + " XP" }), h("span", { style: "margin-left:auto", text: pct >= 100 ? "달성!" : "" })]),
          h("div", { class: "bar", role: "progressbar", "aria-label": "오늘 목표", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) }, [h("i", { style: "width:" + pct + "%" })])
        ])])]));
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
    s.append(h("h1", { text: "셸 한 줄 · RHCSA" }), h("p", { class: "sub", text: "노션 문제 1~20 · 레슨 " + doneCount + "/20 완료" }));
    var cur = currentLesson(), zi = 0, curEl = null;
    UNITS.forEach(function (u, ui) {
      s.append(h("div", { class: "unit u" + ui }, [h("b", { text: "유닛 " + (ui + 1) + " · " + u.t + (S.unitDone[ui] ? "  👑" : "") }), h("span", { text: u.d + " · 문제 " + u.ls.join(", ") })]));
      var p = h("div", { class: "path" });
      u.ls.forEach(function (n) {
        var l = LBY[n], st = S.done[n] ? "done" : isUnlocked(n) ? (n === cur ? "current" : "open") : "locked";
        var b = h("button", { class: "node " + st, style: "transform:translateX(" + ZIG[zi++ % ZIG.length] + "px)",
          "aria-label": "문제 " + n + " " + l.t + ", " + ({ done: "완료", current: "지금 할 레슨", open: "열림", locked: "잠김" })[st],
          onclick: function () { if (st === "locked") toast("앞 레슨을 끝내면 열려요"); else lessonIntro(n); } },
          [h("span", { class: "dot", "aria-hidden": "true", text: st === "locked" ? "🔒" : st === "done" ? "✓" : String(n) }), h("span", { class: "lab", text: "문제 " + n + "\n" + l.t })]);
        b.querySelector(".lab").style.whiteSpace = "pre-line";
        if (n === cur) curEl = b;
        p.append(b);
      });
      var ok = unitComplete(ui) || S.set.unlockAll;
      p.append(h("button", { class: "node review " + (S.unitDone[ui] ? "done" : ok ? "open" : "locked"), style: "transform:translateX(" + ZIG[zi++ % ZIG.length] + "px)",
        "aria-label": "유닛 " + (ui + 1) + " 복습 " + (ok ? "열림" : "잠김, 유닛의 레슨을 모두 끝내면 열려요"),
        onclick: function () { if (!ok) toast("이 유닛의 레슨을 모두 끝내면 열려요"); else unitIntro(ui); } },
        [h("span", { class: "dot", "aria-hidden": "true" }, [h("span", { text: ok ? "★" : "🔒" })]), h("span", { class: "lab", text: "유닛 복습" })]));
      s.append(p);
    });
    s.append(h("p", { class: "sub", style: "text-align:center;margin:20px 0", text: "레슨을 끝내면 다음 레슨이 열려요. 설정에서 모든 레슨을 열 수도 있어요." }));
    app.append(tabbar("home"));
    if (curEl && !pend) curEl.scrollIntoView({ block: "center" });
  }

  /* ───── 레슨 소개 ───── */
  function guideCard(l) {
    var c = h("div", { class: "card" }, [h("h3", { text: "답 순서 (노션 풀이 기준, 오타 정정)" })]);
    var ol = h("ol", { class: "steps" });
    l.s.forEach(function (it) { ol.append(h("li", null, [it.q, code(it.a), h("span", { class: "sub", text: it.tip })])); });
    c.append(ol);
    if (l.conf) c.append(h("p", { style: "margin-top:12px", text: "설정 파일에 적는 내용" }), h("pre", { class: "conf", text: l.conf }));
    return c;
  }
  function termsCard(terms, title) {
    var c = h("div", { class: "card" }, [h("h3", { text: title || "핵심 용어" })]);
    var d = h("div", { class: "terms" });
    terms.forEach(function (t) { d.append(h("div", { class: "term" }, [code(t[0]), h("span", { text: t[1] })])); });
    c.append(d);
    return c;
  }
  function lessonIntro(n) {
    var l = LBY[n], s = screen();
    var d = S.done[n];
    s.append(h("div", { class: "qtop" }, [h("button", { class: "iconbtn", "aria-label": "학습 경로로", onclick: home, text: "←" }), h("span", { class: "sub", text: "유닛 " + (l.unit + 1) + " · " + UNITS[l.unit].t })]));
    s.append(h("h1", { text: "문제 " + n + ". " + l.t }), h("p", { class: "sub", text: l.c + " · " + QZ.lessonCount(l, S.set.typing) + "문제" + (d ? " · 완료 " + d.count + "회, 최고 정확도 " + d.best + "%" : "") }));
    s.append(h("div", { class: "greet" }, [Mascot.el("idle", 72), h("p", { class: "bubble", text: d ? "다시 왔군요! 이번엔 더 빨리 풀어 봐요." : "같이 해 봐요! 막히면 💡 힌트를 눌러요." })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "먼저 알아 두기" }), h("p", { text: l.intro })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "시험 문제가 시키는 일" }), h("p", { text: l.cond })]));
    if (l.note) s.append(h("div", { class: "card warn" }, [h("h3", { text: "노션 풀이에서 고쳐 쓸 점" }), h("p", { text: l.note })]));
    s.append(termsCard(l.terms));
    var det = h("details", { class: "card" }, [h("summary", { text: "답 순서 미리 보기 (모르면 먼저 읽어도 돼요)" }), guideCard(l)]);
    s.append(det);
    s.append(link(notionUrl(n), "내 노션에서 문제 " + n + " 보기"), link(NOTION_GUIDE, "기본 버전 페이지 열기 (문제 " + n + " 찾기)"));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn primary", "data-primary": "1", text: d ? "다시 학습하기" : "레슨 시작", onclick: function () { startLesson(n); } })]));
    s.querySelector("h1").setAttribute("tabindex", "-1"); s.querySelector("h1").focus();
  }
  function unitIntro(ui) {
    var u = UNITS[ui], s = screen();
    s.append(h("div", { class: "qtop" }, [h("button", { class: "iconbtn", "aria-label": "학습 경로로", onclick: home, text: "←" })]));
    s.append(h("h1", { text: "유닛 " + (ui + 1) + " 복습 · " + u.t }), h("p", { class: "sub", text: "문제 " + u.ls.join(", ") + "의 명령을 섞어서 10문제" + (S.set.typing ? "" : " + 짝 맞추기") + ". 직접 입력이 많이 나와요. 하트를 써요." }));
    var terms = [];
    u.ls.forEach(function (n) { terms = terms.concat(LBY[n].terms); });
    s.append(termsCard(terms, "이 유닛의 용어"));
    s.append(h("div", { class: "qfoot" }, [h("button", { class: "btn primary", "data-primary": "1", text: "유닛 복습 시작", onclick: function () { startUnit(ui); } })]));
  }

  /* ───── 문제 묶음 만들기 ───── */
  function pickType(it, level, prev, mode) {
    var av = QZ.types(it);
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
    if (S.hearts <= 0) return heartsOut(true);
    var l = LBY[n], level = S.done[n] ? S.done[n].count : 0;
    var qs = itemQs(l.s, level, "lesson");
    var m = !S.set.typing && matchQ(l.terms);
    if (m) qs.splice(Math.ceil(qs.length / 2), 0, m);
    startSession({ mode: "lesson", n: n, qs: qs, hearts: true, title: "문제 " + n + " · " + l.t, intro: l.intro });
  }
  function startUnit(ui) {
    regen();
    if (S.hearts <= 0) return heartsOut(true);
    var items = [], terms = [];
    UNITS[ui].ls.forEach(function (n) { items = items.concat(LBY[n].s); terms = terms.concat(LBY[n].terms); });
    var qs = itemQs(shuffle(items).slice(0, 10), 1, "unit");
    var m = !S.set.typing && matchQ(terms);
    if (m) qs.splice(5, 0, m);
    startSession({ mode: "unit", unit: ui, qs: qs, hearts: true, title: "유닛 " + (ui + 1) + " 복습", intro: UNITS[ui].d });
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
  function startReview(kind) {
    var pool = reviewPool(), items, mode = kind === "challenge" ? "challenge" : "review";
    if (kind === "weak") { items = weakItems().slice(0, 8); if (!items.length) return toast("아직 틀린 문항이 없어요"); items = shuffle(items); }
    else items = shuffle(pool.items).slice(0, 8);
    var qs = itemQs(items, 1, mode);
    if (kind === "mix" && !S.set.typing) {
      var terms = []; pool.ls.forEach(function (n) { terms = terms.concat(LBY[n].terms); });
      var m = matchQ(terms); if (m) qs.splice(4, 0, m);
    }
    startSession({ mode: "review", kind: kind, qs: qs, hearts: false, title: ({ weak: "약점 복습", mix: "섞어 풀기", challenge: "직접 입력 도전" })[kind], intro: "" });
  }

  /* ───── 세션 진행 ───── */
  var sess = null;

  /* 진행 중 세션 저장: 노션 링크를 열거나 앱을 바꿔 페이지가 다시 열려도 이어서 풀기 (키를 따로 둬서 rhcsa-full-v1 과 섞이지 않음) */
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
      total: sess.total, solved: sess.solved, xp: sess.xp, wrong: sess.wrong, first: sess.first, hints: sess.hints, hintOk: sess.hintOk,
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
      return { cfg: c, queue: queue, total: d.total, solved: d.solved, xp: d.xp, wrong: d.wrong, first: d.first, hints: d.hints, hintOk: d.hintOk || 0, missed: missed, t0: d.t0 || Date.now() };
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
    sess = { cfg: cfg, queue: cfg.qs.slice(), total: cfg.qs.length, solved: 0, xp: 0, wrong: 0, first: 0, hints: 0, hintOk: 0, missed: [], t0: Date.now() };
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
    body.append(h("div", { class: "qlabel" }, [QZ.typeName(Q.type, Q.item), Q.retry ? h("span", { class: "badge", text: "다시 풀기" }) : null]));
    if (Q.kind === "item") {
      var it = Q.item, l = LBY[it.n];
      body.append(h("h1", { class: "prompt", id: "qprompt", tabindex: "-1", text: it.q }));
      body.append(h("p", { class: "src" }, ["문제 " + it.n + " · " + l.t + " · " + QZ.typeHelp(Q.type, it) + " · ", h("a", { href: notionUrl(it.n), target: "_blank", rel: "noopener", text: "노션 원문" })]));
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
    var it = q.item, a = QZ.toks(it);
    var tiles = shuffle(QZ.bank(it)).map(function (w) { return { w: w, used: false, gone: false }; });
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
      answer: function () { return placed.map(function (t) { return t.w; }).join(" "); },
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
        [h("span", { class: "k", "aria-hidden": "true", text: String(i + 1) }), h("span", { text: o.text })]);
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
    b.tokens.forEach(function (w, i) { if (i) sent.append(" "); sent.append(i === b.idx ? slotEl : w); });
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
    ["-", "/", ":", "=", ".", "*", "|", ">", "{}", "\\;", "%", "~"].forEach(function (k) {
      keys.append(h("button", { type: "button", "aria-label": k + " 넣기", text: k, onclick: function () {
        var st = inp.selectionStart == null ? inp.value.length : inp.selectionStart, en = inp.selectionEnd == null ? st : inp.selectionEnd;
        inp.value = inp.value.slice(0, st) + k + inp.value.slice(en); inp.focus(); inp.setSelectionRange(st + k.length, st + k.length); refreshCheck();
      } }));
    });
    area.append(inp, keys);
    return {
      ready: function () { return inp.value.trim().length > 0; }, answer: function () { return inp.value; },
      hint3: function () { var f = QZ.toks(q.item)[0]; if (!inp.value.trim()) { inp.value = f + " "; refreshCheck(); } return "첫 단어는 " + f + " 예요" + (QZ.toks(q.item).length > 1 ? ". 입력 칸에 넣어 두었어요." : "."); },
      lock: function () { inp.readOnly = true; }, focus: function () { return inp; }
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
  function termHits(it) {
    /* 용어의 조각(한글 설명 조각 제외)이 모두 정답 조각에 있으면 연결. 경로·설정 키는 부분 일치도 허용 */
    /* 붙여 쓴 옵션(-lh, -aG)과 tar 옵션 묶음(cvfj)은 글자마다 풀어서 찾음. 레슨 용어 먼저, 그다음 공통 명령 */
    var toks = it.a.split(" "), ex = toks.slice(), out = [], seen = {};
    toks.forEach(function (w, i) {
      if (/^-[A-Za-z]{2,}$/.test(w)) w.slice(1).split("").forEach(function (c) { ex.push("-" + c); });
      if (toks[0] === "tar" && i === 1 && /^-?[A-Za-z]+$/.test(w)) w.replace("-", "").split("").forEach(function (c) { ex.push(c); });
    });
    LBY[it.n].terms.concat(GLOSS).forEach(function (t) {
      if (seen[t[0]]) return;
      var parts = t[0].split(" ").filter(function (p) { return p && !/[가-힣]/.test(p); });
      var all = parts.length > 0 && parts.every(function (p) { return ex.indexOf(p) >= 0; });
      var sub = parts.length === 1 && /[\/=.:\[%]/.test(parts[0]) && parts[0].length > 2 && it.a.indexOf(parts[0]) >= 0;
      if (all || sub) { seen[t[0]] = 1; out.push(t); }
    });
    return out.slice(0, 6);
  }
  function useHint() {
    if (Q.done || Q.hints >= 4) return;
    Q.hints++;
    sess.hints++;
    Sfx.play("hint");
    var lv = Q.hints, box = h("div", { class: "hint" });
    if (Q.kind === "match") {
      if (lv === 1) box.append(h("b", { text: "힌트 1 · 개념" }), sess.cfg.intro || "왼쪽 조각이 하는 일을 떠올려 보세요. 짝을 모르면 아래 사전 버튼을 눌러 봐도 돼요.");
      else { box.append(h("b", { text: "힌트 " + lv + " · 짝 공개" }), Q.impl.autoPair()); }
    } else {
      var it = Q.item;
      if (lv === 1) box.append(h("b", { text: it.kind === "conf" ? "힌트 1 · 무엇을 왜 적나요?" : "힌트 1 · 어떤 명령을 왜 쓰나요?" }), it.w);
      else if (lv === 2) {
        box.append(h("b", { text: "힌트 2 · 옵션과 조각의 뜻" }));
        var hits = termHits(it), ul = h("ul");
        hits.forEach(function (t) { ul.append(h("li", null, [code(t[0]), " " + t[1]])); });
        if (hits.length) box.append(ul);
        box.append(h("p", { text: it.tip }));
      } else if (lv === 3) box.append(h("b", { text: "힌트 3 · 범위 좁히기" }), Q.impl.hint3());
      else {
        box.append(h("b", { text: "힌트 4 · 정답 구조 (조각 " + QZ.toks(it).length + "개, _ 는 글자 수)" }), h("p", null, [code(QZ.skeleton(it))]));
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
    }
    Q.done = true;
    feedback(ok, { ans: ans, why: why });
  }
  function giveUp() {
    if (Q.done) return;
    Q.done = true;
    feedback(false, { idk: true });
  }
  function feedback(ok, info) {
    var q = Q, it = q.item;
    if (q.impl.lock) q.impl.lock();
    var gain = 0;
    if (ok) {
      gain = q.retry ? Math.max(1, 5 - q.hints) : Math.max(2, 10 - 2 * q.hints);
      sess.xp += gain; sess.solved++; sess.hintOk += q.hints;
      if (!q.retry) sess.first++;
      if (it && S.miss[it.id]) S.miss[it.id] = Math.max(0, S.miss[it.id] - 1);
    } else {
      sess.wrong++;
      if (it) { S.miss[it.id] = (S.miss[it.id] || 0) + 1; if (sess.missed.indexOf(it) < 0) sess.missed.push(it); }
      if (sess.cfg.hearts && !info.idk) {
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
    if (!ok && !info.idk && sess.cfg.hearts) Sfx.play("heart", 0.24);
    if (q.kind === "match") {
      fb.append(h("div", { class: "ttl", text: ok ? "모두 맞혔어요! +" + gain + " XP" : info.idk ? "짝을 확인해 볼까요" : "짝을 " + q.mm + "번 잘못 골랐어요" }));
      var ul = h("ul"); q.pairs.forEach(function (p) { ul.append(h("li", null, [code(p[0]), " — " + p[1]])); });
      fb.append(h("h4", { text: "정리" }), ul);
      if (!ok) fb.append(h("p", { text: sess.cfg.hearts ? "하트 1개가 줄었어요. 끝에 짝 맞추기가 한 번 더 나와요." : "끝에 짝 맞추기가 한 번 더 나와요." }));
    } else {
      fb.append(h("div", { class: "ttl", text: ok ? "정답이에요! +" + gain + " XP" + (q.hints ? " (힌트 " + q.hints + "번 사용)" : "") : info.idk ? "정답을 확인해 볼까요" : "아쉬워요, 정답은" }));
      fb.append(h("div", { class: "ans", "aria-label": "정답" }, [it.a]));
      if (ok && RJ.norm(info.ans) !== RJ.norm(it.a)) fb.append(h("p", { text: "내 답도 같은 뜻이라 정답이에요. 위는 노션 풀이 표기예요." }));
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
        more.append(link(notionUrl(it.n), "내 노션에서 문제 " + it.n + " 보기"));
        more.append(h("details", null, [h("summary", { text: "문제 " + it.n + " 전체 답 순서 보기" }), guideCard(LBY[it.n])]));
        fb.append(more);
      }
    }
    var foot = q.ui.foot; foot.textContent = "";
    var next = h("button", { class: "btn primary", "data-primary": "1", id: "nextBtn", text: "계속", onclick: nextQ });
    foot.append(fb, next);
    next.focus();
  }
  function nextQ() {
    sess.queue.shift();
    if (sess.cfg.hearts && S.hearts <= 0) return heartsOut(false);
    showQ();
  }

  /* ───── 끝 화면 ───── */
  function finishSession() {
    var c = sess.cfg, acc = Math.round(sess.first / sess.total * 100), bonus = 0, msg = [];
    if (c.mode === "lesson") {
      bonus = 10 + (sess.wrong === 0 ? 5 : 0);
      var d = S.done[c.n] || { count: 0, best: 0 };
      var firstTime = !S.done[c.n];
      S.done[c.n] = { count: d.count + 1, best: Math.max(d.best, acc) };
      if (firstTime) { var i = ORDER.indexOf(c.n); if (ORDER[i + 1]) msg.push("문제 " + ORDER[i + 1] + " 레슨이 열렸어요."); }
    } else if (c.mode === "unit") {
      bonus = 15; S.unitDone[c.unit] = 1; msg.push("유닛 " + (c.unit + 1) + " 에 왕관 👑 이 생겼어요.");
    } else {
      if (S.hearts < MAXH) { var hb = S.hearts; S.hearts = QZ.heartsAfterReview(S.hearts, MAXH); msg.push("복습을 마쳐서 하트가 " + (S.hearts - hb) + "개 찼어요 (♥ " + S.hearts + "/" + MAXH + ")."); }
    }
    var total = sess.xp + bonus;
    addXp(total);
    Sfx.play("fanfare");
    var newDay = touchStreak();
    save();
    clearSess();
    var s = screen();
    s.append(h("div", { class: "done-hero" }, [Mascot.el("happy", 128, "hop"),
      h("h1", { tabindex: "-1", text: (c.mode === "lesson" ? "레슨 완료!" : c.mode === "unit" ? "유닛 복습 완료!" : "복습 완료!") }), h("p", { class: "sub", text: c.title })]));
    s.append(h("div", { class: "tiles3" }, [
      h("div", null, [h("b", { style: "color:var(--xp)", text: "+" + total }), h("span", { text: "XP" + (bonus ? " (보너스 " + bonus + ")" : "") })]),
      h("div", null, [h("b", { style: "color:var(--good)", text: acc + "%" }), h("span", { text: "한 번에 맞힘" })]),
      h("div", null, [h("b", { style: "color:var(--fire)", text: "🔥 " + S.streak }), h("span", { text: newDay ? "연속 학습일 +1" : "오늘 이미 학습" })])
    ]));
    var hn = QZ.hintNote(sess.hints, sess.hintOk); if (hn) msg.push(hn);
    msg.forEach(function (m) { s.append(h("p", { class: "card", text: m })); });
    if (sess.missed.length) {
      var ol = h("ol", { class: "steps" });
      sess.missed.forEach(function (it) { ol.append(h("li", null, [it.q, code(it.a)])); });
      s.append(h("div", { class: "card" }, [h("h3", { text: "틀린 문항 다시 보기" }), ol, h("p", { class: "sub", style: "margin-top:8px", text: "복습 탭의 '약점 복습'에서 다시 풀 수 있어요." })]));
    }
    var again = c.mode === "lesson" ? function () { startLesson(c.n); } : c.mode === "unit" ? function () { startUnit(c.unit); } : function () { startReview(c.kind); };
    s.append(h("div", { class: "qfoot" }, [h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "한 번 더", onclick: again })]),
      h("button", { class: "btn primary", "data-primary": "1", text: "계속", onclick: home })]));
    sess = null;
    s.querySelector("h1").focus();
  }
  function heartsOut(before) {
    sess = null;
    clearSess();
    var s = screen();
    s.append(h("div", { class: "done-hero" }, [Mascot.el("cheer", 112), h("h1", { tabindex: "-1", text: "하트를 모두 썼어요" }),
      h("p", { class: "sub", text: before ? "하트가 있어야 레슨을 시작할 수 있어요." : "이번 레슨은 여기서 멈춰요. 진행은 저장되지 않았어요." })]));
    s.append(h("div", { class: "card" }, [h("p", { text: "하트는 " + (REGEN / 60000) + "분마다 1개씩 다시 차요 (다음 하트까지 약 " + nextHeartMin() + "분)." }),
      h("p", { text: "복습을 하나 끝낼 때마다 하트가 3개씩 바로 차요 (최대 " + MAXH + "개). 복습은 하트를 쓰지 않아요." }),
      h("p", { text: "힌트는 하트를 깎지 않으니 모르는 문제는 힌트를 먼저 써 보세요." })]));
    s.append(h("div", { class: "qfoot" }, [h("div", { class: "row" }, [h("button", { class: "btn ghost", text: "홈으로", onclick: home })]),
      h("button", { class: "btn primary", "data-primary": "1", text: "복습하고 하트 3개 받기", onclick: function () { startReview("mix"); } })]));
    s.querySelector("h1").focus();
  }

  /* ───── 복습 탭 ───── */
  function reviewHome() {
    var s = screen("tabbed");
    s.append(statsBar(), h("h1", { text: "복습" }), h("p", { class: "sub", text: "복습은 하트를 쓰지 않고, 하나 끝낼 때마다 하트가 3개 차요 (최대 " + MAXH + "개)." }));
    var pool = reviewPool(), weak = weakItems();
    var opts = [
      ["weak", "약점 복습", "많이 틀린 문항 " + Math.min(8, weak.length) + "개" + (weak.length ? "" : " (아직 없음)")],
      ["mix", "섞어 풀기", (S.done[ORDER[0]] ? "완료한 레슨" : "열린 레슨") + " " + pool.ls.length + "개에서 8문제" + (S.set.typing ? "" : " + 짝 맞추기")],
      ["challenge", "직접 입력 도전", "8문제 모두 직접 입력"]
    ];
    opts.forEach(function (o) {
      s.append(h("button", { class: "card", style: "display:block;width:100%;text-align:left", onclick: function () { startReview(o[0]); } }, [h("h3", { text: o[1] }), h("span", { class: "sub", text: o[2] })]));
    });
    if (weak.length) {
      var ol = h("ol", { class: "steps" });
      weak.slice(0, 5).forEach(function (it) { ol.append(h("li", null, [it.q + " (틀린 횟수 " + S.miss[it.id] + ")", code(it.a)])); });
      s.append(h("div", { class: "card" }, [h("h3", { text: "자주 틀린 문항" }), ol]));
    }
    app.append(tabbar("review"));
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
  function settings() {
    var s = screen("tabbed");
    s.append(statsBar(), h("h1", { text: "설정" }));
    var seg = h("div", { class: "seg", role: "group", "aria-label": "화면 테마" });
    [["system", "기기 설정"], ["light", "라이트"], ["dark", "다크"]].forEach(function (t) {
      seg.append(h("button", { "aria-pressed": S.set.theme === t[0] ? "true" : "false", text: t[1], onclick: function () { S.set.theme = t[0]; save(); applyTheme(); settings(); } }));
    });
    s.append(h("div", { class: "card" }, [h("h3", { text: "화면 테마" }), seg]));
    function toggle(key, title, desc) {
      var id = "opt-" + key;
      var cb = h("input", { type: "checkbox", id: id, checked: S.set[key] ? true : null, onchange: function () { S.set[key] = cb.checked; save(); toast(title + (cb.checked ? " 켬" : " 끔")); if (key === "sound" && cb.checked) Sfx.play("ok"); } });
      return h("label", { class: "opt", for: id }, [h("span", { class: "t" }, [title, h("small", { text: desc })]), cb]);
    }
    s.append(h("div", { class: "card" }, [h("h3", { text: "학습" }),
      toggle("typing", "직접 입력 도전 모드", "모든 문제를 직접 입력으로 내요 (짝 맞추기 제외)"),
      toggle("unlockAll", "모든 레슨 열기", "순서와 상관없이 원하는 문제부터 공부해요")]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "소리" }),
      toggle("sound", "효과음", "조각·선택지 누를 때, 정답·오답, 힌트, 레슨 완료 소리")]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "내 기록" }),
      h("p", { text: "총 " + S.xp + " XP · 연속 " + S.streak + "일 · 완료 레슨 " + Object.keys(S.done).length + "/20 · 하트 " + S.hearts + "/" + MAXH }),
      h("button", { class: "btn danger", style: "margin-top:10px", text: "진행 초기화", onclick: function () {
        modal("진행을 모두 지울까요?", [h("p", { text: "XP, 연속 학습일, 하트, 완료한 레슨, 틀린 기록이 모두 지워져요. 되돌릴 수 없어요. (테마·효과음 설정은 남아요)" })],
          [{ text: "취소", cls: "ghost" }, { text: "모두 지우기", cls: "danger", fn: function () { var th = S.set.theme, snd = S.set.sound; S = fresh(); S.set.theme = th; S.set.sound = snd; save(); clearSess(); home(); toast("진행을 초기화했어요"); } }]);
      } })]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "원본 문제" }),
      h("p", { class: "sub", text: "문항은 노션 'RHCSA 문제 풀이' 1~20번을 RHEL 9 기준으로 정리했어요. 노션 풀이의 오타는 고쳐서 실었고, 각 레슨의 '노션 풀이에서 고쳐 쓸 점'에 적어 두었어요." }),
      link(NOTION_PAGE, "RHCSA 문제 풀이 (노션)"), link(NOTION_GUIDE, "기본 버전: 명령어와 순서 (노션)")]));
    s.append(h("div", { class: "card" }, [h("h3", { text: "키보드" }), h("p", { class: "sub", text: "Tab 으로 이동, Enter 로 누르기·확인·계속, 1~4 로 선택지 고르기, H 로 힌트, Esc 로 창 닫기." })]));
    app.append(tabbar("settings"));
  }

  /* ───── 키보드 ───── */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modalEl) { e.preventDefault(); closeModal(); return; }
    if (modalEl) return;
    var tg = e.target, tag = tg && tg.tagName;
    var typing = tag === "INPUT" || tag === "TEXTAREA";
    if (e.key === "Enter" && !typing && tag !== "BUTTON" && tag !== "A" && tag !== "SUMMARY") {
      var p = app.querySelector("[data-primary]:not(:disabled)");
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
  applyTheme();
  save();
  home();
})();
