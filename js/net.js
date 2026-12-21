/* 서버(랭킹·초대·문제 캡처). fetch 만 사용, 실패해도 앱은 그대로 동작.
   계정: localStorage rhcsa-acct-v1 = {id, token, nickname, invited, gift: 입학 선물을 받았으면 1 (진행 초기화에도 남음)}
   초대 코드: 주소의 ?invite= 또는 ?초대= → rhcsa-invite-v1 에 보관 후 주소에서 지움 */
(function (root) {
  var URL = "https://rlkgfhoakbkddtqxvxue.supabase.co", KEY = "sb_publishable_aCMO2vmXiLqQ7v3kxn-kXg_BfDmqLH8";
  var AK = "rhcsa-acct-v1", IK = "rhcsa-invite-v1", NICK_RE = /^[가-힣A-Za-z0-9_]{2,12}$/;
  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function getJ(k) { try { return JSON.parse(ls().getItem(k)); } catch (e) { return null; } }
  function setJ(k, v) { try { if (v == null) ls().removeItem(k); else ls().setItem(k, JSON.stringify(v)); } catch (e) {} }
  function acct() { var a = getJ(AK); return a && a.id && a.token ? a : null; }
  function setAcct(a) { setJ(AK, a ? { id: a.id, token: a.token, nickname: a.nickname, invited: !!a.invited, gift: a.gift ? 1 : undefined } : null); }
  function invite() { var c = getJ(IK); return typeof c === "string" && c ? c : null; }
  function setInvite(c) { setJ(IK, c || null); }
  /* 주소의 검색 문자열에서 초대 코드와, 코드를 뺀 나머지 검색 문자열 */
  function parseInvite(search) {
    var q = String(search || "").replace(/^\?/, ""), code = null, rest = [];
    if (q) q.split("&").forEach(function (kv) {
      var i = kv.indexOf("="), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? "" : kv.slice(i + 1);
      try { k = decodeURIComponent(k); v = decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) {}
      if ((k === "invite" || k === "초대") && v.trim()) code = v.trim().slice(0, 64); else if (kv) rest.push(kv);
    });
    return { code: code, search: rest.length ? "?" + rest.join("&") : "" };
  }
  function errKo(e) {
    var m = String(e && e.message || e || "");
    if (/NICK_TAKEN/.test(m)) return "이미 있는 닉네임이에요. 다른 이름을 골라 주세요.";
    if (/NICK_LEN/.test(m)) return "닉네임은 2~12자로 정해 주세요.";
    if (/NICK_CHARS/.test(m)) return "닉네임에는 한글, 영문, 숫자, _ 만 쓸 수 있어요.";
    if (/AUTH|TOKEN|token/.test(m)) return "계정 정보가 맞지 않아요. 계정 코드를 다시 확인해 주세요.";
    if (/OFFLINE|Failed to fetch|NetworkError|abort|timeout|Load failed/i.test(m)) return "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.";
    return "서버 오류가 났어요. 잠시 뒤 다시 해 주세요.";
  }
  function checkNick(n) { n = String(n || "").trim(); if (n.length < 2 || n.length > 12) return "NICK_LEN"; if (!NICK_RE.test(n)) return "NICK_CHARS"; return ""; }
  function rpc(fn, args) {
    if (typeof fetch !== "function" || (root.navigator && root.navigator.onLine === false)) return Promise.reject(new Error("OFFLINE"));
    var ctl = typeof AbortController === "function" ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 10000);
    return fetch(URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(args || {}), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.text().then(function (tx) {
        var d = null; try { d = tx ? JSON.parse(tx) : null; } catch (e) {}
        if (!r.ok) throw new Error((d && (d.message || d.hint)) || ("HTTP " + r.status));
        return d;
      }); })
      .finally(function () { if (t) clearTimeout(t); });
  }
  function one(d) { return Array.isArray(d) ? d[0] : d; }
  function register(nick, code) {
    return rpc("register", { p_nick: String(nick).trim(), p_code: code || null }).then(function (d) {
      d = one(d); if (!d || !d.id) throw new Error("BAD_RESPONSE");
      setAcct(d); if (code && d.invited) setInvite(null); return acct();
    });
  }
  function redeem(code) {
    var a = acct(); if (!a) return Promise.resolve(false);
    return rpc("redeem", { p_id: a.id, p_token: a.token, p_code: code }).then(function (ok) {
      if (ok === true) { a = acct() || a; a.invited = true; setAcct(a); setInvite(null); } return ok === true;
    });
  }
  function me(a) {
    a = a || acct(); if (!a) return Promise.resolve(null);
    return rpc("me", { p_id: a.id, p_token: a.token }).then(function (d) { return one(d) || null; });
  }
  /* leaderboard2 는 입은 옷(look)까지 줌. 서버에 아직 없으면 예전 것으로 */
  function leaderboard(n) {
    function arr(d) { return Array.isArray(d) ? d : []; }
    return rpc("leaderboard2", { p_limit: n || 50 }).then(arr, function () { return rpc("leaderboard", { p_limit: n || 50 }).then(arr); });
  }
  /* 점수 보내기: 최소 20초 간격으로 묶고, 실패는 조용히 넘김 */
  var lastSent = 0, timer = null, pending = null, GAP = 20000;
  function submit(stats, now) {
    var a = acct(); if (!a) return;
    pending = stats; now = now || Date.now();
    if (timer) return;
    var wait = Math.max(0, lastSent + GAP - now);
    timer = setTimeout(function () {
      timer = null; lastSent = Date.now(); var s = pending; pending = null;
      rpc("submit_score", { p_id: a.id, p_token: a.token, p_xp: s.xp | 0, p_lessons: s.lessons | 0, p_streak: s.streak | 0, p_best: s.best | 0, p_hard: s.hard | 0 }).catch(function () {});
      if (s.look) rpc("submit_look", { p_id: a.id, p_token: a.token, p_look: String(s.look).slice(0, 48) }).catch(function () {});
    }, wait);
  }
  /* 문제 캡처: 초대된 사용자만 서버에서 받아 세션 동안 메모리 캐시 */
  var pcache = {};
  function problem(pn) {
    var a = acct();
    if (!a || !a.invited) return Promise.reject(new Error("NOT_INVITED"));
    if (pcache[pn]) return Promise.resolve(pcache[pn]);
    return rpc("get_problem", { p_id: a.id, p_token: a.token, p_n: pn }).then(function (d) {
      d = one(d); if (!d || !d.data) throw new Error("NOT_INVITED");
      return (pcache[pn] = "data:" + (d.mime || "image/png") + ";base64," + d.data);
    });
  }
  /* 다른 기기로 옮기는 계정 코드: id(하이픈 뺀 uuid) + "." + token */
  function code(a) { a = a || acct(); return a ? String(a.id).replace(/-/g, "") + "." + a.token : ""; }
  function uncode(s) {
    s = String(s || "").replace(/\s+/g, ""); var i = s.indexOf(".");
    if (i < 8 || i === s.length - 1) return null;
    var id = s.slice(0, i), tk = s.slice(i + 1);
    if (/^[0-9a-f]{32}$/i.test(id)) id = id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    return { id: id.toLowerCase(), token: tk };
  }
  var Net = { acct: acct, setAcct: setAcct, invite: invite, setInvite: setInvite, parseInvite: parseInvite, errKo: errKo, checkNick: checkNick,
    rpc: rpc, register: register, redeem: redeem, me: me, leaderboard: leaderboard, submit: submit, problem: problem, code: code, uncode: uncode };
  root.Net = Net;
  if (typeof module !== "undefined" && module.exports) module.exports = Net;
})(typeof window !== "undefined" ? window : this);
