/* 하루 경계 (v19): 한국 시간(Asia/Seoul) 자정 00:00 고정. 기기 시간대와 상관없음.
   - ymd(now, off): 서울 날짜 "YYYY-MM-DD" (off 일만큼 앞뒤로)
   - wall(now): 서울 날짜를 그대로 담은 Date (그 날 정오, 기기 시간). getMonth()/getDate() 가 서울 날짜를 돌려줌.
     이미 wall 인 Date 를 다시 넣으면 그대로 돌려줌 (kst 표시).
   Intl 이 없으면 UTC+9 로 계산 (한국은 서머타임이 없어 늘 +9). */
(function (root) {
  "use strict";
  var FMT = null;
  try { FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }); } catch (e) { FMT = null; }
  function p2(n) { return ("0" + n).slice(-2); }
  function byUtc9(t) { var d = new Date(t + 9 * 3600000); return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()); }
  function byIntl(t) {
    var s = FMT.format(new Date(t));
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var y = "", m = "", d = "";
    if (FMT.formatToParts) FMT.formatToParts(new Date(t)).forEach(function (x) { if (x.type === "year") y = x.value; else if (x.type === "month") m = x.value; else if (x.type === "day") d = x.value; });
    return y && m && d ? y + "-" + p2(m) + "-" + p2(d) : byUtc9(t);
  }
  function now0(now) { return now == null ? Date.now() : typeof now === "number" ? now : now.getTime(); }
  function shift(s, off) {
    if (!off) return s;
    var p = s.split("-"), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + off));
    return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
  }
  function ymd(now, off) {
    if (now && now.kst) return shift(now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate()), off || 0);
    var t = now0(now), s = FMT ? byIntl(t) : byUtc9(t);
    return shift(s, off || 0);
  }
  function wall(now) {
    if (now && now.kst) return now;
    var p = ymd(now).split("-"), d = new Date(+p[0], +p[1] - 1, +p[2], 12);
    d.kst = true; return d;
  }
  var KDay = { ymd: ymd, wall: wall, byUtc9: byUtc9 };
  root.KDay = KDay;
  if (typeof module !== "undefined" && module.exports) module.exports = KDay;
})(typeof window !== "undefined" ? window : this);
