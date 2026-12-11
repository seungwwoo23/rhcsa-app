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

  function types(item) {
    var out = ["typed"];
    if (toks(item).length >= 2) out.push("assemble");
    if (mcOptions(item).length >= 3) out.push("mc");
    if (blank(item)) out.push("blank");
    return out;
  }

  /* 정답 구조 힌트: 각 조각의 첫 글자와 길이 */
  function skeleton(item) {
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

  var QZ = { toks: toks, bank: bank, mcOptions: mcOptions, blank: blank, types: types, skeleton: skeleton,
    matchPool: matchPool, hasMatch: hasMatch, lessonCount: lessonCount, typeName: typeName, typeHelp: typeHelp, word: word,
    heartsAfterReview: heartsAfterReview, hintNote: hintNote };
  if (typeof module !== "undefined" && module.exports) module.exports = QZ;
  else root.QZ = QZ;
})(this);
