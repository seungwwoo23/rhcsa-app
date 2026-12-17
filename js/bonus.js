/* 매일 학습 보너스 계산 (순수 함수, verify 로 단위 시험)
   - 연속일 보너스: 연속 3일마다 +10%, 최대 +50%
   - 연속 보호권: 7일 연속마다 1개, 최대 2개. 빠진 날마다 1개씩 자동 사용
   - 오늘 목표 상자: 하루 1번, XP 10~30 또는 하트 +1
   - 연속일 배지: 3, 7, 14, 30일
   - 완벽 보너스: 한 번도 안 틀리면 +10 XP
   날짜는 기기 로컬 자정 기준 "YYYY-MM-DD" 문자열 */
(function (root) {
  var MAX_FREEZE = 2, GOAL = 30, PERFECT = 10, BADGES = [3, 7, 14, 30];
  function streakPct(streak) { return Math.min(50, Math.floor((streak || 0) / 3) * 10); }
  function streakXp(base, streak) { return Math.round(base * streakPct(streak) / 100); }
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parse(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  /* 앱을 열 때: 빠진 날이 있으면 보호권으로 메우거나 연속을 끊음
     st = {streak, lastDay, freezes} → {streak, lastDay, freezes, used, broke} */
  function rollover(st, today) {
    var r = { streak: st.streak || 0, lastDay: st.lastDay || "", freezes: st.freezes || 0, used: 0, broke: false };
    if (!r.lastDay || r.streak <= 0) return r;
    var gap = daysBetween(r.lastDay, today) - 1;          // 빠진 날 수
    if (gap <= 0) return r;
    if (r.freezes >= gap) { r.freezes -= gap; r.used = gap; r.lastDay = addDays(today, -1); }
    else { r.broke = true; r.streak = 0; }
    return r;
  }
  /* 출석 (v19): today(서울 날짜)에 처음 문제를 제출할 때. 어제 했으면 +1, 아니면 1부터. 오늘 이미 했으면 그대로
     st = {streak, lastDay} → {streak, lastDay, changed} */
  function touch(st, today) {
    var last = st.lastDay || "", n = st.streak || 0;
    if (last === today) return { streak: n, lastDay: last, changed: false };
    return { streak: last && addDays(last, 1) === today ? n + 1 : 1, lastDay: today, changed: true };
  }
  /* 오늘 첫 학습으로 연속일이 늘었을 때: 7의 배수마다 보호권 +1 (최대 2) */
  function earnFreeze(streak, freezes) { return streak > 0 && streak % 7 === 0 ? Math.min(MAX_FREEZE, (freezes || 0) + 1) : (freezes || 0); }
  function badgeFor(streak, have) { return BADGES.indexOf(streak) >= 0 && !(have && have[streak]) ? streak : 0; }
  /* 상자: rnd 는 0~1 난수 함수. 하트가 가득이면 하트 대신 XP */
  function chest(rnd, heartsFull) {
    var r = rnd();
    if (r < 0.3 && !heartsFull) return { kind: "heart", n: 1 };
    return { kind: "xp", n: 10 + Math.floor(rnd() * 21) };
  }
  function chestReady(todayXp, chestDay, today) { return todayXp >= GOAL && chestDay !== today; }
  var Bonus = { GOAL: GOAL, PERFECT: PERFECT, BADGES: BADGES, MAX_FREEZE: MAX_FREEZE, streakPct: streakPct, streakXp: streakXp,
    ymd: ymd, addDays: addDays, touch: touch, daysBetween: daysBetween, rollover: rollover, earnFreeze: earnFreeze, badgeFor: badgeFor, chest: chest, chestReady: chestReady };
  root.Bonus = Bonus;
  if (typeof module !== "undefined" && module.exports) module.exports = Bonus;
})(typeof window !== "undefined" ? window : this);
