/* 마스코트 "셸 수련생 펭귄": 후드 로브를 입고 터미널 지팡이($_)를 든 독자 캐릭터. 이미지 파일 없이 인라인 SVG.
   표정: idle(기본) · happy(정답) · sad(오답) · cheer(응원). id 를 쓰지 않아서 한 화면에 여러 개 있어도 안전함 */
(function (root) {
  "use strict";
  var INK = "#1f2430", FACE = "#f6f2e9", BEAK = "#f2b233", ROBE = "#33568a", ROBE_D = "#274571", ROBE_L = "#4470ad", EYE = "#171a22";

  function eyes(m) {
    if (m === "happy") return '<path d="M44 47 Q49 40 54 47 M58 47 Q63 40 68 47" stroke="' + EYE + '" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    var dy = m === "sad" ? 2.5 : 0, r = m === "cheer" ? 5 : 4.6;
    var s = '<circle cx="49" cy="' + (46 + dy) + '" r="' + r + '" fill="' + EYE + '"/><circle cx="63" cy="' + (46 + dy) + '" r="' + r + '" fill="' + EYE + '"/>' +
      '<circle cx="50.6" cy="' + (44.2 + dy) + '" r="1.6" fill="#fff"/><circle cx="64.6" cy="' + (44.2 + dy) + '" r="1.6" fill="#fff"/>';
    if (m === "sad") s += '<path d="M42 41 L53 37 M70 41 L59 37" stroke="' + EYE + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M43 54 q-2.4 3.6 0 5 q2.4 -1.4 0 -5z" fill="#7cc7f0"/>';
    if (m === "cheer") s += '<path d="M43 37 Q48 35 53 37.5 M69 37 Q64 35 59 37.5" fill="none" stroke="' + EYE + '" stroke-width="2.2" stroke-linecap="round"/>';
    return s;
  }
  function beak(m) {
    if (m === "happy" || m === "cheer")
      return '<path d="M49.5 52.5 Q56 49 62.5 52.5 L56 55.5z" fill="' + BEAK + '"/><path d="M51 54.5 Q56 62 61 54.5 L56 56z" fill="#d98a1f"/>';
    if (m === "sad") return '<path d="M51 54.5 Q56 52.5 61 54.5 Q56 58.5 51 54.5z" fill="' + BEAK + '"/>';
    return '<path d="M50 53 Q56 50 62 53 Q56 59.5 50 53z" fill="' + BEAK + '"/>';
  }
  function svg(m) {
    m = m || "idle";
    var glow = m === "happy" ? [19, 0.22, 13, 0.32] : m === "sad" ? [12, 0.08, 9, 0.12] : [16, 0.15, 11, 0.25];
    var left = m === "cheer"
      ? '<ellipse cx="23" cy="56" rx="5.5" ry="11" transform="rotate(-35 23 56)" fill="' + INK + '"/>'
      : '<ellipse cx="27" cy="80" rx="5" ry="11" transform="rotate(18 27 80)" fill="' + INK + '"/>';
    var extra = m === "happy" ? '<path d="M20 30 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z M106 52 l1.4 3.4 l3.4 1.4 l-3.4 1.4 l-1.4 3.4 l-1.4 -3.4 l-3.4 -1.4 l3.4 -1.4z" fill="#ffd34d"/>' +
      '<ellipse cx="42" cy="54" rx="3.4" ry="2.2" fill="#ff8fa3" opacity=".6"/><ellipse cx="70" cy="54" rx="3.4" ry="2.2" fill="#ff8fa3" opacity=".6"/>' : "";
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">' +
      '<ellipse cx="58" cy="113" rx="32" ry="4.5" fill="#000" opacity=".16"/>' +
      /* 지팡이: 나무 막대 + 작은 터미널 화면 ($_) */
      '<rect x="93" y="33" width="4.5" height="79" rx="2.2" fill="#8b6a45"/><rect x="92" y="60" width="6.5" height="5" rx="2" fill="#6e5234"/>' +
      '<circle cx="95.2" cy="25.5" r="' + glow[0] + '" fill="#39f08a" opacity="' + glow[1] + '"/><circle cx="95.2" cy="25.5" r="' + glow[2] + '" fill="#39f08a" opacity="' + glow[3] + '"/>' +
      '<rect x="83.5" y="16.5" width="23.5" height="18" rx="4" fill="#0f1a14" stroke="#3be37f" stroke-width="1.6"/>' +
      '<text x="95.2" y="29.6" text-anchor="middle" font-family="ui-monospace,Consolas,Menlo,monospace" font-size="10.5" font-weight="700" fill="#7dffb0">$_</text>' +
      /* 후드와 로브 */
      '<circle cx="56" cy="44" r="31" fill="' + ROBE + '"/>' +
      '<path d="M23 63 Q18 100 25 109 L87 109 Q94 100 89 63 Q56 47 23 63z" fill="' + ROBE + '"/>' +
      /* 몸 */
      '<ellipse cx="56" cy="81" rx="27" ry="29" fill="' + INK + '"/><ellipse cx="56" cy="87" rx="18" ry="21" fill="' + FACE + '"/>' +
      '<path d="M25 64 Q21 99 29 109 L44 109 Q36 89 40 66z M87 64 Q91 99 83 109 L68 109 Q76 89 72 66z" fill="' + ROBE_D + '"/>' +
      '<path d="M40 70 Q56 76 72 70" stroke="#c9a25a" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
      left +
      '<ellipse cx="89" cy="70" rx="6" ry="9.5" transform="rotate(-28 89 70)" fill="' + INK + '"/>' +
      /* 머리 */
      '<circle cx="56" cy="44" r="23" fill="' + INK + '"/>' +
      '<ellipse cx="48.5" cy="46" rx="10" ry="11" fill="' + FACE + '"/><ellipse cx="63.5" cy="46" rx="10" ry="11" fill="' + FACE + '"/><ellipse cx="56" cy="52.5" rx="13" ry="8.5" fill="' + FACE + '"/>' +
      '<path d="M29 52 Q28 15 56 15 Q84 15 83 52 Q81 25 56 23 Q31 25 29 52z" fill="' + ROBE_L + '"/>' +
      eyes(m) + beak(m) + extra +
      '<ellipse cx="46" cy="110" rx="8.5" ry="3.6" fill="' + BEAK + '"/><ellipse cx="66" cy="110" rx="8.5" ry="3.6" fill="' + BEAK + '"/>' +
      '</svg>';
  }
  /* 화면 요소: <span class="mascot m-기분"> */
  function el(m, size, cls) {
    var s = document.createElement("span");
    s.className = "mascot m-" + (m || "idle") + (cls ? " " + cls : "");
    s.style.width = s.style.height = size + "px";
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = svg(m);
    return s;
  }
  var Mascot = { svg: svg, el: el, moods: ["idle", "happy", "sad", "cheer"] };
  if (typeof module !== "undefined" && module.exports) module.exports = Mascot;
  else root.Mascot = Mascot;
})(this);
