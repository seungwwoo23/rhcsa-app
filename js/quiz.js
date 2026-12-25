/* 문항 하나로 여러 문제 유형을 만드는 모듈 (브라우저 window.QZ, Node require 둘 다) */
(function (root) {
  "use strict";
  function toks(item) { return item.a.split(" "); }
  function uniq(a) { var s = {}; return a.filter(function (x) { if (s[x]) return false; s[x] = 1; return true; }); }

  /* 조립형 조각 은행: 정답 조각 + 함정 조각(최대 4개, 정답 조각과 겹치지 않는 것) */
  function bank(item) {
    var a = toks(item);
    var traps = uniq(item.t.map(function (t) { return t[0]; })).filter(function (w) { return a.indexOf(w) < 0; });
    return a.concat(traps.slice(0, 4));
  }

  /* 객관식: 정답 + 함정을 끼운 오답(최대 3개) */
  function mcOptions(item) {
    var a = toks(item), seen = {}, out = [{ text: item.a, ok: true }];
    seen[item.a] = 1;
    item.t.forEach(function (t) {
      var b = a.slice();
      b[t[1]] = t[0];
      var s = b.join(" ");
      if (!seen[s] && out.length < 4) { seen[s] = 1; out.push({ text: s, ok: false, why: t[2], tok: t[0] }); }
    });
    return out;
  }

  /* 빈칸: 함정이 가장 많은 위치를 비우고, 그 자리의 정답 조각과 함정 조각을 선택지로 */
  function blank(item) {
    var a = toks(item);
    if (a.length < 2) return null;
    var cnt = {};
    item.t.forEach(function (t) { if (t[0] !== a[t[1]]) cnt[t[1]] = (cnt[t[1]] || 0) + 1; });
    var best = -1, bestN = 0;
    Object.keys(cnt).forEach(function (k) { if (cnt[k] > bestN) { bestN = cnt[k]; best = +k; } });
    if (best < 0) return null;
    var choices = [{ text: a[best], ok: true }], seen = {};
    seen[a[best]] = 1;
    item.t.forEach(function (t) { if (t[1] === best && !seen[t[0]]) { seen[t[0]] = 1; choices.push({ text: t[0], ok: false, why: t[2] }); } });
    return { idx: best, tokens: a, choices: choices.slice(0, 4) };
  }

  /* ── 낱말 카드 (v19) ──
     기본 레슨·최종 평가·오답/랜덤 복습에서 직접 입력은 짧은 답만 (TYPED_MAX). 그보다 긴 답은 낱말 카드 조립.
     직접 입력 도전(복습 탭)과 하드 모드는 그대로 손으로 침. */
  var TYPED_MAX = { toks: 2, chars: 12 };
  function shortAns(item) { var a = String(item.a); return a.split(" ").length <= TYPED_MAX.toks && a.length <= TYPED_MAX.chars; }
  /* 공백 없는 긴 조각을 의미 단위로: key= · 방식:// · 호스트 · /경로, 호스트:/경로 */
  function split(w) {
    if (w.length <= TYPED_MAX.chars) return [w];
    var out = [], m = w.match(/^(-{0,2}[A-Za-z_][\w.-]*=)(.+)$/);
    if (m) { out.push(m[1]); w = m[2]; }
    m = w.match(/^([a-z][a-z0-9+.-]*:\/\/)(.+)$/);
    if (m) {
      out.push(m[1]);
      var hp = m[2].match(/^([^\/]+)(\/.*)?$/);
      if (hp) { out.push(hp[1]); if (hp[2]) out.push(hp[2]); } else out.push(m[2]);
      return out;
    }
    m = w.match(/^([A-Za-z0-9.-]+\.[A-Za-z]+:)(\/.+)$/);
    if (m) { out.push(m[1], m[2]); return out; }
    out.push(w);
    return out;
  }
  /* 정답 카드: [{ w: 글자, sp: 뒤에 빈칸이 오는지 }] — 이어 붙이면 정답 */
  function pieces(item) {
    var out = [];
    toks(item).forEach(function (t, i, all) {
      var p = split(t);
      p.forEach(function (w, j) { out.push({ w: w, sp: j === p.length - 1 && i < all.length - 1 }); });
    });
    return out;
  }
  function joinCards(ws, ref) {
    ref = ref || [];
    return ws.map(function (w, i) { return w + (i === ws.length - 1 ? "" : (ref[i] && ref[i].w === w ? ref[i].sp : true) ? " " : ""); }).join("");
  }
  /* 헷갈리는 가짜 카드 바꾸기 표 (함정 문항에서 나온 가짜가 모자랄 때) */
  var SWAP = [[/^baseurl=$/, "mirrorlist="], [/^http:\/\/$/, "https://"], [/^https:\/\/$/, "http://"], [/BaseOS/, "AppStream"], [/AppStream/, "BaseOS"],
    [/^(.*)=$/, "$1:"], [/example\.com/, "example.org"], [/^\/(.*)$/, "$1"]];
  /* 카드 은행: 정답 카드 + 가짜 카드. 긴 답은 가짜 2~4개 (함정 → 바꾸기 표 → 같은 레슨 다른 답의 카드) */
  function cards(item, sibs) {
    var p = pieces(item), ws = p.map(function (x) { return x.w; });
    var fake = [];
    /* 정답 카드 두 개를 붙여 놓은 것 같은 가짜는 빼요 (너무 쉽게 티가 남) */
    function glued(w) { return w.length > TYPED_MAX.chars && ws.some(function (x) { return x.length >= 4 && w !== x && w.indexOf(x) >= 0; }); }
    function add(w) { if (w && ws.indexOf(w) < 0 && fake.indexOf(w) < 0 && fake.length < 4 && !glued(w)) fake.push(w); }
    item.t.forEach(function (t) { split(t[0]).forEach(add); });
    if (!shortAns(item)) ws.forEach(function (w) { SWAP.forEach(function (r) { if (fake.length < 4 && r[0].test(w)) add(w.replace(r[0], r[1])); }); });
    if (!shortAns(item) && fake.length < 2) (sibs || []).forEach(function (o) { if (o !== item) pieces(o).forEach(function (x) { if (fake.length < 2) add(x.w); }); });
    if (shortAns(item)) fake = fake.slice(0, 4);
    return { pieces: p, bank: ws.concat(fake), fake: fake };
  }

  function types(item) {
    var out = ["typed"];
    if (pieces(item).length >= 2) out.push("assemble");
    if (mcOptions(item).length >= 3) out.push("mc");
    if (blank(item)) out.push("blank");
    return out;
  }

  /* 정답 구조 힌트: 각 조각의 첫 글자와 길이 */
  /* 기본 모드 유형: 긴 답은 직접 입력 대신 낱말 카드 */
  function basicTypes(item) {
    var t = types(item);
    return shortAns(item) ? t : t.filter(function (x) { return x !== "typed"; });
  }
  /* 힌트 4: 첫 조각은 그대로, 나머지는 구조만. card 면 낱말 카드 단위 */
  function skel4(item, card) {
    var ws = card ? pieces(item).map(function (x) { return x.w; }) : toks(item);
    var sk = ws.map(function (w, i) { return i === 0 ? w : skelW(w); });
    return { n: ws.length, text: sk.join("  ") };
  }
  function skelW(w) {
    if (w.length <= 1) return w;
    if (/^-+[A-Za-z]$/.test(w)) return w.replace(/[A-Za-z]$/, "_");
    return w.charAt(0) + w.slice(1).replace(/[^\/=.:,%@\-]/g, "_");
  }
  function skeleton(item, card) {
    if (card !== undefined) return skel4(item, card);
    return toks(item).map(function (w) {
      if (w.length <= 1) return w;
      if (/^-+[A-Za-z]$/.test(w)) return w.replace(/[A-Za-z]$/, "_");
      return w.charAt(0) + w.slice(1).replace(/[^\/=.:,%@\-]/g, "_");
    }).join("  ");
  }

  /* 짝 맞추기 후보: 왼쪽·오른쪽이 겹치지 않게. 4쌍이 안 되면 짝 맞추기를 내지 않음 */
  function matchPool(terms) {
    var seen = {};
    return terms.filter(function (t) { if (seen[t[0]] || seen["m" + t[1]]) return false; seen[t[0]] = 1; seen["m" + t[1]] = 1; return true; });
  }
  function hasMatch(terms) { return matchPool(terms).length >= 4; }
  /* 레슨 실제 출제 수 (직접 입력 도전 설정이 켜지면 짝 맞추기가 빠짐) */
  function lessonCount(lesson, typing) { return lesson.s.length + (!typing && hasMatch(lesson.terms) ? 1 : 0); }

  /* 유형 이름과 안내: 설정 줄·키 입력(conf)은 '명령' 대신 '내용' */
  var TYPE_NAME = { assemble: "조각 맞추기", mc: "알맞은 명령 고르기", blank: "빈칸 채우기", typed: "직접 입력하기", match: "짝 맞추기" };
  var TYPE_HELP = { assemble: "조각을 눌러 순서대로 놓으세요", mc: "맞는 것을 고르세요", blank: "빈칸에 들어갈 조각을 고르세요", typed: "명령을 직접 입력하세요", match: "왼쪽과 오른쪽을 짝지으세요" };
  function isConf(item) { return !!item && item.kind === "conf"; }
  function typeName(type, item) { return isConf(item) && type === "mc" ? "알맞은 내용 고르기" : TYPE_NAME[type]; }
  function typeHelp(type, item) { return isConf(item) && type === "typed" ? "내용을 직접 입력하세요" : TYPE_HELP[type]; }
  function word(item) { return isConf(item) ? "내용" : "명령"; }

  /* 복습을 끝내면 하트 +3 (최대 max) */
  function heartsAfterReview(h, max) { return Math.min(max, h + 3); }

  /* 끝 화면 힌트 안내: 힌트를 쓰고 맞힌 문항이 있을 때만 XP 가 줄었다고 말함 */
  function hintNote(total, okHints) {
    if (!total) return "";
    if (okHints) return "힌트를 " + total + "번 썼어요. 힌트를 보고 맞힌 문항은 XP 가 조금 줄었어요. 힌트로는 하트가 줄지 않아요.";
    return "힌트를 " + total + "번 썼어요. 힌트로는 하트도 XP 도 줄지 않아요.";
  }

  /* ── 힌트 4단계 ──
     1단계: 개념 단서 (정답 조각 가림)  2단계: 첫 조각 앞 글자·글자 수 + 조각 뜻(가림)
     3단계: 함정 지우기 + 조각 뜻 구체적으로  4단계: 정답 구조. 문제 문장에 이미 나온 조각은 숨기지 않음 */
  function inQ(item, w) {
    var runs = item.q.match(/[A-Za-z0-9_.\/:=,%@+~*\[\]{}\\;<>|\-]+/g) || [];
    return runs.indexOf(w) >= 0 || (w.length >= 4 && item.q.indexOf(w) >= 0);
  }
  function secrets(item) {
    var out = [];
    [item.a].concat(item.alt || []).forEach(function (a) {
      a.split(/\s+/).forEach(function (w) {
        if (!w || inQ(item, w)) return;
        out.push(w);
        w.split(/[\/=,.:@%\[\]()]+/).forEach(function (p) { if (p.length >= 3 && p !== w && !inQ(item, p)) out.push(p); });
      });
    });
    return uniq(out);
  }
  function leaks(run, sec) {
    if (sec.indexOf(run) >= 0) return true;
    var core = run.replace(/^[-.,:;!?'"]+|[.,:;!?'")]+$/g, "");
    if (!core) return false;
    return sec.some(function (s) {
      if (core === s || run === s) return true;
      var a = core.replace(/^-+/, ""), b = s.replace(/^-+/, "");
      return a.length >= 3 && b.length >= 3 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0);
    });
  }
  function mask(text, item) {
    var sec = secrets(item);
    var t = String(text || "");
    return t.replace(/[A-Za-z0-9_.\/:=,%@+~*\[\]{}\\;<>|\-]+/g, function (run, at) {
      /* 기호만 있는 조각(-, .)은 앞뒤가 빈칸·괄호일 때만 가림 (문장 끝 마침표는 그대로) */
      if (!/[A-Za-z0-9]/.test(run) && !(/^$|[\s(]/.test(t.charAt(at - 1)) && /^$|[\s)]/.test(t.charAt(at + run.length)))) return run;
      return leaks(run, sec) ? "□□" : run;
    });
  }
  /* 조각 뜻 찾기: 용어(한글 제외 조각)가 모두 정답 조각에 있으면 연결. 경로·설정 키는 부분 일치도 허용.
     붙여 쓴 옵션(-lh)과 tar 옵션 묶음(cvfj)은 글자마다 풀어서 찾음 */
  function termHits(item, terms) {
    var tk = toks(item), ex = tk.slice(), out = [], seen = {};
    tk.forEach(function (w, i) {
      if (/^-[A-Za-z]{2,}$/.test(w)) w.slice(1).split("").forEach(function (c) { ex.push("-" + c); });
      if (tk[0] === "tar" && i === 1 && /^-?[A-Za-z]+$/.test(w)) w.replace("-", "").split("").forEach(function (c) { ex.push(c); });
    });
    terms.forEach(function (t) {
      if (seen[t[0]]) return;
      var parts = t[0].split(" ").filter(function (p) { return p && !/[가-힣]/.test(p); });
      var all = parts.length > 0 && parts.every(function (p) { return ex.indexOf(p) >= 0; });
      var sub = parts.length === 1 && /[\/=.:\[%]/.test(parts[0]) && parts[0].length > 2 && item.a.indexOf(parts[0]) >= 0;
      if (all || sub) { seen[t[0]] = 1; out.push(t); }
    });
    return out.slice(0, 6);
  }
  function hint1(item) {
    if (item.h1) return mask(item.h1, item);
    var t = mask(item.w, item);
    return (item.kind === "conf" ? "무엇을 적는지 떠올려 보세요. " : "어떤 도구가 이 일을 맡는지 떠올려 보세요. ") + t;
  }
  function peek(w) {
    var k = Math.min(w.length - 1, w.length >= 6 ? 2 : 1);
    return w.slice(0, Math.max(0, k)) + new Array(w.length - Math.max(0, k) + 1).join("_");
  }
  /* 2단계: { head: "ho________ (조각 3개)", means: ["…뜻(가림)"] } */
  function hint2(item, terms, card) {
    var tk = card ? pieces(item).map(function (x) { return x.w; }) : toks(item), first = tk[0];
    var head = (inQ(item, first) ? first : peek(first)) + "  (첫 조각, 전체 조각 " + tk.length + "개)";
    var means = termHits(item, terms).map(function (t) { return mask(t[1], item); })
      .filter(function (m) { return (m.match(/□□/g) || []).length <= 1 && (m.match(/[가-힣]/g) || []).length >= 4; });
    return { head: head, means: uniq(means).slice(0, 4) };
  }
  /* ── 직접 입력 힌트 2·3 (v19) ──
     힌트 2: 첫 글자 1개만, 나머지 글자는 _ (빈칸은 그대로 두어 조각 수만 보임)
     힌트 3: 조각마다 앞 2글자. 조각 = 빈칸으로 나눈 단어(빈칸이 없으면 줄 전체), 그 안에서 = / : . , @ 로 나눈 마디.
             첫 마디는 앞에 붙은 구분자·- 까지 세고, 그 뒤 글자가 2개 이하인 마디는 1글자만 보임 (한 글자짜리 조각은 숨김) */
  var SEP = /[=\/:.,@]/;
  function firstChar(item) {
    var a = String(item.a);
    return a.replace(/\S/g, function (c, i) { return i === 0 ? c : "_"; });
  }
  function chunk2(item) {
    return String(item.a).split(" ").map(function (w) {
      var out = "", i = 0, first = true;
      while (i < w.length) {
        var j = i;
        if (first) while (j < w.length && SEP.test(w[j])) j++;
        else while (j < w.length && SEP.test(w[j])) { out += w[j]; j++; i = j; }
        while (j < w.length && !SEP.test(w[j])) j++;
        var ch = w.slice(i, j), lead = (ch.match(/^[=\/:.,@-]*/) || [""])[0].length;
        var show = ch.length - lead <= 2 ? lead + 1 : 2;
        if (ch.length === 1) show = 0;
        if (!ch) break;
        out += ch.slice(0, show) + ch.slice(show).replace(/./g, "_");
        i = j; first = false;
      }
      return out;
    }).join(" ");
  }
  /* 직접 입력 문제 XP: 힌트 3까지 쓰면 최대 3, 힌트 4(따라 쓰기)면 1 */
  /* 문제당 XP (v19 최종): 기본 레슨·최종 평가 10, 직접 입력 도전 6, 오답·랜덤 복습 4.
     직접 입력 문항은 힌트 3이면 최대 3, 힌트 4(따라 쓰기)면 1. 어떤 경우도 기준 XP 를 넘지 않음 */
  function qXp(base, hints, retry, typed) {
    base = base || 10;
    var x = retry ? Math.max(1, Math.round(base / 2) - hints) : Math.max(Math.min(2, base), base - 2 * hints);
    if (typed && hints >= 4) x = 1;
    else if (typed && hints >= 3) x = Math.min(3, x);
    return Math.min(base, x);
  }
  function typedXp(hints, retry, base) { return qXp(base || 10, hints, retry, true); }
  /* 복습 탭 하루 XP 상한: 이미 받은 used 에서 want 만큼 더 받을 때 실제로 주는 양 */
  function capXp(used, want, cap) { return Math.max(0, Math.min(want, (cap || 100) - (used || 0))); }
  /* 최종 평가: 레슨별 문항 묶음에서 n 문제. 레슨 순서와 문항을 섞고 레슨마다 돌아가며 1개씩 → 한 레슨에 몰리지 않고 중복 없음 */
  function examPick(groups, n, rnd) {
    rnd = rnd || Math.random;
    function sh(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    var gs = sh(groups.map(sh)), out = [], k = 0, seen = {};
    while (out.length < n && gs.some(function (g) { return g.length; })) {
      var g = gs[k++ % gs.length];
      if (!g.length) continue;
      var it = g.shift();
      if (!seen[it.id]) { seen[it.id] = 1; out.push(it); }
    }
    return out;
  }
  /* 최종 평가 유형 고르기: 그 문항에서 되는 유형 중 지금까지 덜 나온 것 */
  function spreadType(avail, used, rnd) {
    rnd = rnd || Math.random;
    var min = Infinity, c = [];
    avail.forEach(function (t) { var u = used[t] || 0; if (u < min) { min = u; c = [t]; } else if (u === min) c.push(t); });
    var t = c[Math.floor(rnd() * c.length)];
    used[t] = (used[t] || 0) + 1;
    return t;
  }
  /* 최종 평가 한 판 (v74): 한 유형은 많아야 두 번, 같은 유형은 연달아 안 나옴. 유형은 네 가지라 8문제면 꼭 두 번씩
     (직접 입력이 되는 문항이 없는 유닛 3·4는 세 가지뿐이라 세 번까지).
     typesOf(문항) = 그 문항에서 되는 유형. 안 되면 문항을 다시 뽑음 */
  function examPlan(groups, n, typesOf, rnd) {
    rnd = rnd || Math.random;
    function sh(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function assign(items, cap) {
      var its = items.map(function (it) { return { it: it, ts: typesOf(it) }; }).sort(function (a, b) { return a.ts.length - b.ts.length; }), used = {}, out = [], steps = 0;
      function go(i) {
        if (i === its.length) return true;
        if (steps++ > 3000) return false;
        var ts = sh(its[i].ts).sort(function (a, b) { return (used[a] || 0) - (used[b] || 0); });
        for (var k = 0; k < ts.length; k++) if ((used[ts[k]] || 0) < cap) { used[ts[k]] = (used[ts[k]] || 0) + 1; out[i] = { item: its[i].it, type: ts[k] }; if (go(i + 1)) return true; used[ts[k]]--; }
        return false;
      }
      return go(0) ? out : null;
    }
    function apart(a) { for (var t = 0; t < 400; t++) { var q = sh(a); if (q.every(function (x, i) { return !i || q[i - 1].type !== x.type; })) return q; } return null; }
    for (var cap = 2; cap <= n; cap++) for (var t = 0; t < 80; t++) {
      var a = assign(examPick(groups, n, rnd), cap), q = a && apart(a); if (q) return q;
    }
    return examPick(groups, n, rnd).map(function (it) { return { item: it, type: typesOf(it)[0] }; });
  }
  /* 오답 복습: 틀린 문항 최대 n개. 지금 유닛(first)에서 틀린 것 먼저, 나머지는 많이 틀린 순 */
  function wrongItems(all, miss, first, n) {
    var fs = {}; (first || []).forEach(function (it) { fs[it.id] = 1; });
    var w = all.filter(function (it) { return miss[it.id] > 0; });
    w.sort(function (a, b) { return (fs[b.id] || 0) - (fs[a.id] || 0) || miss[b.id] - miss[a.id]; });
    return w.slice(0, n || 8);
  }
  function stageItems(items, miss, n) {
    var wrong = items.filter(function (it) { return miss[it.id] > 0; });
    return { wrong: wrong.length > 0, items: (wrong.length ? wrong : items).slice(0, n || 6) };
  }

  /* 레슨 잠금 (v19): 앞 레슨을 끝내야 열림. 유닛의 첫 레슨은 이전 유닛 최종 평가를 통과해야 열림.
     예전 저장에서 그 유닛 레슨을 하나라도 끝냈으면 잠그지 않음. 설정의 '모든 레슨 열기'는 그대로 다 열림.
     반환: { open, gate: 먼저 통과할 유닛 번호(0부터) 또는 -1 } */
  function lessonGate(n, order, units, done, unitDone, all) {
    if (all) return { open: true, gate: -1 };
    var i = order.indexOf(n);
    if (i < 0) return { open: false, gate: -1 };
    if (i > 0 && !done[order[i - 1]]) return { open: false, gate: -1 };
    for (var u = 1; u < units.length; u++) {
      if (units[u].ls[0] !== n) continue;
      if (unitDone[u - 1] || units[u].ls.some(function (m) { return done[m]; })) break;
      return { open: false, gate: u - 1 };
    }
    return { open: true, gate: -1 };
  }

  var QZ = { lessonGate: lessonGate, TYPED_MAX: TYPED_MAX, shortAns: shortAns, split: split, pieces: pieces, joinCards: joinCards, cards: cards, basicTypes: basicTypes, toks: toks, bank: bank, mcOptions: mcOptions, blank: blank, types: types, skeleton: skeleton,
    matchPool: matchPool, hasMatch: hasMatch, lessonCount: lessonCount, typeName: typeName, typeHelp: typeHelp, word: word,
    heartsAfterReview: heartsAfterReview, hintNote: hintNote,
    secrets: secrets, mask: mask, termHits: termHits, hint1: hint1, hint2: hint2, peek: peek, stageItems: stageItems, firstChar: firstChar, chunk2: chunk2, typedXp: typedXp,
    qXp: qXp, capXp: capXp, examPick: examPick, examPlan: examPlan, spreadType: spreadType, wrongItems: wrongItems };
  if (typeof module !== "undefined" && module.exports) module.exports = QZ;
  else root.QZ = QZ;
})(this);
