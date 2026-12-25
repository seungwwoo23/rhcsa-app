/* 에셋 매니페스트: id → { svg: "<g>…</g>" (120×120 좌표) 또는 src: "assets/…png" }
   같은 id 에 src 를 넣으면 그 이미지(투명 배경, 정사각, 같은 구도)가 대신 쓰임. 모든 그림은 이 앱의 독자 디자인.
   layer: back(몸 뒤) · body(몸) · front(몸 앞). box: 아이콘으로 보일 때 잘라 볼 영역 */
(function (root) {
  "use strict";
  var INK = "#1f2430", EYE = "#151821";

  /* 공용 그라디언트 (id 는 mascot.js 가 그림마다 고유하게 바꿔 줌). c: 로브 [기본, 어두움, 밝음] */
  function defs(k, c) {
    return '<defs>' +
      '<radialGradient id="g' + k + 'Robe" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="' + c[2] + '"/><stop offset=".55" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></radialGradient>' +
      '<radialGradient id="g' + k + 'Ink" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#4a5266"/><stop offset=".6" stop-color="#232837"/><stop offset="1" stop-color="#11141c"/></radialGradient>' +
      '<radialGradient id="g' + k + 'Face" cx=".42" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f6f1e6"/><stop offset="1" stop-color="#dcd3c2"/></radialGradient>' +
      '<linearGradient id="g' + k + 'Beak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd45e"/><stop offset=".6" stop-color="#f5a623"/><stop offset="1" stop-color="#d77d12"/></linearGradient>' +
      '<radialGradient id="g' + k + 'Foot" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#ffcf5a"/><stop offset="1" stop-color="#e08a16"/></radialGradient>' +
      '<radialGradient id="g' + k + 'Shadow"><stop offset="0" stop-color="#000" stop-opacity=".32"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
      '</defs>';
  }
  function u(k, n) { return 'url(#g' + k + n + ')'; }

  /* 눈: 크고 흰 눈, 검은 동공과 반사광. 기본은 한쪽 눈썹을 치켜든 장난스럽고 뾰로통한 얼굴 */
  function eyeBall(cx, cy, rx, ry, px, py) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" stroke="#0e1118" stroke-width="1.2"/>' +
      '<circle cx="' + (cx + px) + '" cy="' + (cy + py) + '" r="' + (rx * .58) + '" fill="' + EYE + '"/>' +
      '<circle cx="' + (cx + px - 1.6) + '" cy="' + (cy + py - 2) + '" r="' + (rx * .22) + '" fill="#fff"/>' +
      '<circle cx="' + (cx + px + 1.4) + '" cy="' + (cy + py + 1.6) + '" r="' + (rx * .1) + '" fill="#fff"/>';
  }
  function brow(d, w) { return '<path d="' + d + '" stroke="' + EYE + '" stroke-width="' + (w || 2.8) + '" fill="none" stroke-linecap="round"/>'; }
  function blush(o) { return '<ellipse cx="39" cy="55" rx="5" ry="3" fill="#ff7f9a" opacity="' + o + '"/><ellipse cx="73" cy="55" rx="5" ry="3" fill="#ff7f9a" opacity="' + o + '"/>'; }
  function face(m, k, shy) {
    if (m === "happy") return '<path d="M41.5 48 Q47.5 39.5 53.5 48 M58.5 48 Q64.5 39.5 70.5 48" stroke="' + EYE + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>' +
      brow("M42 37 Q47 34 52 36", 2.4) + brow("M60 36 Q65 34 70 37", 2.4) + blush(.75) +
      '<path d="M48.5 54 Q56 50.5 63.5 54 Q56 66 48.5 54z" fill="' + u(k, "Beak") + '"/><path d="M51.5 57.5 Q56 62.5 60.5 57.5 Q56 59 51.5 57.5z" fill="#c4452f"/>';
    if (m === "sad") return eyeBall(47.5, 47, 7.2, 8.2, -.6, 2.4) + eyeBall(64.5, 47, 7.6, 8.6, .4, 2.6) +
      brow("M40.5 40.5 Q46 39.5 52 35.5", 2.6) + brow("M60 35.5 Q66 39.5 71.5 40.5", 2.6) +
      '<path d="M50.5 57 Q56 53.5 61.5 57 Q56 59.5 50.5 57z" fill="' + u(k, "Beak") + '"/>' +
      '<path d="M72 54 q-3.6 5.4 0 7.6 q3.6 -2.2 0 -7.6z" fill="#8fd3ff" stroke="#4aa6dd" stroke-width=".8"/><circle cx="71.2" cy="58.6" r="1" fill="#fff"/>';
    if (m === "cheer") return '<path d="M41.5 47 Q47.5 50.5 53.5 45.5" stroke="' + EYE + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>' + brow("M41 39.5 Q47 38 53 40", 2.4) +
      eyeBall(64.5, 45.5, 8.4, 9.4, .8, -.4) + brow("M58.5 33.5 Q65 28.5 72 32.5") + blush(.55) +
      '<path d="M48 54 Q56 50 64 54 Q57 66 48 54z" fill="' + u(k, "Beak") + '"/><path d="M51 57.6 Q56 63 61 57.6 Q56 59.2 51 57.6z" fill="#c4452f"/>' +
      '<path d="M78 26 l1.8 4 l4 1.8 l-4 1.8 l-1.8 4 l-1.8 -4 l-4 -1.8 l4 -1.8z" fill="#ffd34d"/>';
    if (shy) return eyeBall(47.5, 47, 7.4, 8.2, 2.2, 2) + eyeBall(64, 47, 7.6, 8.4, 2.4, 2.2) +
      brow("M41.5 39 Q47 36.5 52 38.5", 2.2) + brow("M59.5 38.5 Q65 36.5 70.5 39", 2.2) + blush(.85) +
      '<path d="M51.5 55 Q56 52.5 60.5 55 Q56 59 51.5 55z" fill="' + u(k, "Beak") + '"/><path d="M53 60.5 q3 1.6 6 0" stroke="#7a3b2a" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    /* idle: 왼눈 작게·가늘게 + 낮은 눈썹, 오른눈 크게 + 치켜든 눈썹, 삐죽 내민 부리 */
    return eyeBall(47.5, 47.5, 6.8, 7.4, 1.2, .6) + '<path d="M40.6 44.6 Q47.5 40.8 54.4 44.6" fill="#232837"/>' + eyeBall(64.5, 45.5, 8.4, 9.4, -1, .4) +
      brow("M40.5 40.5 Q47 39 53.5 41.5") + brow("M58 33.5 Q65 28 72.5 32.5") +
      '<path d="M49.5 54.5 Q56.5 50.5 63.5 54 Q60 59.5 53 58.2 Q50.5 57.4 49.5 54.5z" fill="' + u(k, "Beak") + '"/><path d="M52.5 56.4 Q56.5 57.6 61 55.6" stroke="#b56a12" stroke-width="1" fill="none"/>';
  }
  /* 후드 로브 펭귄: 머리와 몸이 이어진 통통한 물방울 체형, 짧은 날개, 큰 발 (지팡이 없음) */
  function body(m, c, k, shy) {
    var flipL = m === "cheer"
      ? '<g transform="rotate(-18 20 62)"><ellipse cx="20" cy="64" rx="8" ry="7.5" fill="' + u(k, "Ink") + '"/><rect x="16.6" y="47" width="6.8" height="15" rx="3.4" fill="' + u(k, "Ink") + '"/>' +
        '<path d="M18.4 50 v8" stroke="#6b7590" stroke-width="1.6" stroke-linecap="round"/><path d="M14 63 h11 M14 67 h11" stroke="#0b0d13" stroke-width="1" opacity=".6"/></g>' +
        '<path d="M8 50 l2 -4 M6 56 l-4 -1 M10 44 l-1 -4" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>'
      : '<ellipse cx="25" cy="82" rx="6" ry="11" transform="rotate(20 25 82)" fill="' + u(k, "Ink") + '"/>';
    return defs(k, c) +
      '<ellipse cx="57" cy="111" rx="34" ry="6" fill="' + u(k, "Shadow") + '"/>' +
      /* 몸(로브) 물방울 */
      '<path d="M56 13 C80 13 93 38 93 66 C93 94 85 109 56 109 C27 109 19 94 19 66 C19 38 32 13 56 13z" fill="' + u(k, "Robe") + '"/>' +
      /* 로브 주름·그늘 */
      '<path d="M24 74 Q22 98 31 107 Q28 92 33 76z M88 74 Q90 98 81 107 Q84 92 79 76z" fill="' + c[1] + '" opacity=".75"/>' +
      '<path d="M37 92 Q35 101 38 107 M75 92 Q77 101 74 107" stroke="' + c[1] + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>' +
      /* 배 (로브 앞트임) */
      '<ellipse cx="56" cy="84" rx="23" ry="24" fill="' + u(k, "Ink") + '"/><ellipse cx="56" cy="88" rx="17" ry="19.5" fill="' + u(k, "Face") + '"/>' +
      '<ellipse cx="50" cy="81" rx="5" ry="7" fill="#fff" opacity=".55"/>' +
      '<path d="M39 72 Q56 79 73 72" stroke="#c99a46" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="63" cy="75.6" r="2.2" fill="#e0b35c"/>' +
      flipL +
      '<ellipse cx="89" cy="71" rx="6.2" ry="10" transform="rotate(-26 89 71)" fill="' + u(k, "Ink") + '"/>' +
      /* 머리 */
      '<ellipse cx="56" cy="46" rx="25" ry="23.5" fill="' + u(k, "Ink") + '"/>' +
      '<ellipse cx="48" cy="48" rx="11.5" ry="12.5" fill="' + u(k, "Face") + '"/><ellipse cx="64" cy="48" rx="11.5" ry="12.5" fill="' + u(k, "Face") + '"/><ellipse cx="56" cy="55" rx="14" ry="9" fill="' + u(k, "Face") + '"/>' +
      /* 후드 테두리와 하이라이트 */
      '<path d="M28 56 Q26 16 56 16 Q86 16 84 56 Q82 24 56 23 Q30 24 28 56z" fill="' + u(k, "Robe") + '"/>' +
      '<path d="M30.5 50 Q31 24 56 22.5 Q81 24 81.5 50" stroke="' + c[2] + '" stroke-width="2" fill="none" opacity=".9"/>' +
      '<path d="M34 30 Q42 19 56 17.5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".45"/>' +
      face(m, k, shy) +
      /* 큰 발 */
      '<path d="M33 110 Q33 103 44 103 Q55 103 55 110 Q49 113 44 111 Q39 113 33 110z" fill="' + u(k, "Foot") + '"/>' +
      '<path d="M57 110 Q57 103 68 103 Q79 103 79 110 Q73 113 68 111 Q63 113 57 110z" fill="' + u(k, "Foot") + '"/>';
  }
  function staff(head, glow, txt, wood) {
    return '<rect x="93" y="33" width="4.5" height="79" rx="2.2" fill="' + wood + '"/><rect x="92" y="60" width="6.5" height="5" rx="2" fill="#6e5234"/>' +
      '<circle cx="95.2" cy="25.5" r="16" fill="' + glow + '" opacity=".15"/><circle cx="95.2" cy="25.5" r="11" fill="' + glow + '" opacity=".25"/>' +
      '<rect x="83.5" y="16.5" width="23.5" height="18" rx="4" fill="#0f1a14" stroke="' + head + '" stroke-width="1.6"/>' +
      '<text x="95.2" y="29.6" text-anchor="middle" font-family="ui-monospace,Consolas,Menlo,monospace" font-size="10.5" font-weight="700" fill="' + glow + '">' + txt + '</text>';
  }

  var HERO = ["#33568a", "#274571", "#4470ad"], FRIEND = ["#3f7d4e", "#2f6340", "#55a066"], CRUSH = ["#c2577f", "#a04368", "#dc7aa0"];
  var A = {};
  ["idle", "happy", "sad", "cheer"].forEach(function (m) {
    A["hero." + m] = { layer: "body", svg: body(m, HERO, "H") };
    A["friend." + m] = { layer: "body", svg: body(m, FRIEND, "F") };
    A["crush." + m] = { layer: "body", svg: body(m, CRUSH, "C", m === "idle") };
  });
  A["staff.basic"] = { layer: "back", svg: staff("#3be37f", "#7dffb0", "$_", "#8b6a45") };
  A["crush.bow"] = { layer: "front", svg: '<path d="M60 20 l-12 -8 v16z M60 20 l12 -8 v16z" fill="#ff6fa1"/><circle cx="60" cy="20" r="4" fill="#ff9cc0"/>' };

  /* 알파 펭귄: 헤드셋을 낀 뒤 커진 황제펭귄 (독자 디자인: 주황 목털, 형광 링 헤드셋, 반쯤 감긴 거만한 눈, 비웃는 부리) */
  function alpha(m) {
    var lose = m === "lose", k = lose ? "L" : "A", ring = lose ? "#7a7f8c" : "#ff3fd0";
    var d = defs(k, ["#2a2f40", "#10131b", "#4a5268"]) +
      '<defs><radialGradient id="g' + k + 'Glow"><stop offset="0" stop-color="' + ring + '" stop-opacity=".75"/><stop offset="1" stop-color="' + ring + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="g' + k + 'Neck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="1" stop-color="#f08a1c"/></linearGradient></defs>';
    var eyes = lose
      ? '<path d="M41 42 l9 7 M50 42 l-9 7 M62 42 l9 7 M71 42 l-9 7" stroke="' + EYE + '" stroke-width="3" stroke-linecap="round"/>'
      : eyeBall(46, 45, 7.6, 7.6, 1.6, 1.8) + '<path d="M37.8 44.4 Q46 35.4 54.2 44.4 L54.2 41 Q46 33 37.8 41z" fill="#232837"/><path d="M37.8 44.4 Q46 41.6 54.2 44.4" stroke="' + EYE + '" stroke-width="2.4" fill="none"/>' +
        eyeBall(66, 45, 7.6, 7.6, 1.6, 1.8) + '<path d="M57.8 44.4 Q66 35.4 74.2 44.4 L74.2 41 Q66 33 57.8 41z" fill="#232837"/><path d="M57.8 44.4 Q66 41.6 74.2 44.4" stroke="' + EYE + '" stroke-width="2.4" fill="none"/>' +
        brow("M38 35 Q46 33.5 54 36.5", 3) + brow("M58 34 Q66 29 74 32", 3);
    var beakS = lose ? '<path d="M49 56 Q56 52.5 63 56 Q56 58 49 56z" fill="' + u(k, "Beak") + '"/><path d="M50 60 q3 -2 6 0 q3 2 6 0" stroke="' + EYE + '" stroke-width="1.6" fill="none"/>'
      : '<path d="M47 54.5 Q56 50 66 53 Q62 59.5 52 58.5 Q48.5 57.5 47 54.5z" fill="' + u(k, "Beak") + '"/><path d="M58 58.6 q5 .6 8.4 -2.4" stroke="' + EYE + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
    return d +
      '<ellipse cx="57" cy="113" rx="38" ry="6" fill="' + u(k, "Shadow") + '"/>' +
      '<path d="M56 10 C84 10 95 38 95 68 C95 98 86 112 56 112 C26 112 17 98 17 68 C17 38 28 10 56 10z" fill="' + u(k, "Robe") + '"/>' +
      '<ellipse cx="56" cy="84" rx="25" ry="27" fill="' + u(k, "Face") + '"/><ellipse cx="49" cy="76" rx="6" ry="9" fill="#fff" opacity=".55"/>' +
      '<path d="M31 50 Q26 66 38 74 Q36 60 43 53z M81 50 Q86 66 74 74 Q76 60 69 53z" fill="url(#g' + k + 'Neck)"/>' +
      /* 팔짱 */
      '<ellipse cx="46" cy="88" rx="22" ry="7" transform="rotate(14 46 88)" fill="' + u(k, "Ink") + '"/>' +
      '<ellipse cx="66" cy="88" rx="22" ry="7" transform="rotate(-14 66 88)" fill="' + u(k, "Ink") + '"/>' +
      '<path d="M48 84.5 Q56 82 64 84.5" stroke="#5a6378" stroke-width="1.2" fill="none" opacity=".7"/>' +
      '<ellipse cx="56" cy="47" rx="17" ry="13" fill="' + u(k, "Face") + '"/>' + eyes + beakS +
      '<path d="M34 26 Q44 14 58 13" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".35"/>' +
      /* 헤드셋 */
      (lose ? "" : '<circle cx="29" cy="40" r="14" fill="url(#g' + k + 'Glow)"/><circle cx="83" cy="40" r="14" fill="url(#g' + k + 'Glow)"/>') +
      '<path d="M30 36 Q30 11 56 11 Q82 11 82 36" stroke="#2b2f3a" stroke-width="5" fill="none"/>' +
      '<rect x="22" y="30" width="14" height="20" rx="6" fill="#2b2f3a"/><rect x="76" y="30" width="14" height="20" rx="6" fill="#2b2f3a"/>' +
      '<circle cx="29" cy="40" r="5" fill="none" stroke="' + ring + '" stroke-width="2.6"/><circle cx="83" cy="40" r="5" fill="none" stroke="' + ring + '" stroke-width="2.6"/>' +
      '<path d="M83 50 Q80 60 70 60" stroke="#2b2f3a" stroke-width="2.4" fill="none"/><circle cx="69" cy="60" r="2.6" fill="' + (lose ? "#2b2f3a" : ring) + '"/>' +
      (lose ? '<path d="M86 22 l4 -6 l1 5 l5 -4" stroke="#ffd34d" stroke-width="2" fill="none"/><path d="M24 24 q-4 -4 -2 -8 M30 22 q-2 -6 2 -9" stroke="#9aa0ad" stroke-width="2" fill="none"/>' + '<path d="M75 52 q-3 5 0 7 q3 -2 0 -7z" fill="#8fd3ff"/>'
        : '<path d="M12 24 l2 4 l4 1 l-4 1 l-2 4 l-2 -4 l-4 -1 l4 -1z" fill="#ff3fd0"/><path d="M98 18 l1.6 3.2 l3.2 1.6 l-3.2 1.6 l-1.6 3.2 l-1.6 -3.2 l-3.2 -1.6 l3.2 -1.6z" fill="#ff8fe6"/>') +
      '<path d="M31 113 Q31 105 43 105 Q55 105 55 113 Q49 115 43 114 Q37 115 31 113z" fill="' + u(k, "Foot") + '"/><path d="M57 113 Q57 105 69 105 Q81 105 81 113 Q75 115 69 114 Q63 115 57 113z" fill="' + u(k, "Foot") + '"/>';
  }
  A["alpha.idle"] = { layer: "body", svg: alpha("idle") };
  A["alpha.lose"] = { layer: "body", svg: alpha("lose") };
  A["prop.headset"] = { layer: "front", box: "10 10 100 60", svg: '<path d="M30 46 Q30 18 60 18 Q90 18 90 46" stroke="#2b2f3a" stroke-width="6" fill="none"/><rect x="20" y="38" width="16" height="22" rx="7" fill="#2b2f3a"/><rect x="84" y="38" width="16" height="22" rx="7" fill="#2b2f3a"/><circle cx="28" cy="49" r="5" fill="none" stroke="#ff3fd0" stroke-width="2.4"/><circle cx="92" cy="49" r="5" fill="none" stroke="#ff3fd0" stroke-width="2.4"/>' };

  /* 장비 아이템 (유닛마다 하나). slot 이 같은 것은 함께 못 씀 */
  A["item.cape"] = { layer: "back", box: "6 48 108 68", svg: '<path d="M12 62 Q6 104 16 113 L100 113 Q110 104 104 62 Q58 42 12 62z" fill="#8e2f3a"/><path d="M20 76 q8 6 0 12 q-8 6 0 12 M96 76 q-8 6 0 12 q8 6 0 12" stroke="#f2b233" stroke-width="2.2" fill="none"/>' };
  A["item.shield"] = { layer: "front", box: "4 62 40 38", svg: '<g transform="rotate(-12 22 82)"><rect x="8" y="68" width="30" height="26" rx="4" fill="#5b6475" stroke="#2b303b" stroke-width="2"/>' +
    '<g fill="#d9dee8"><rect x="12" y="72" width="5" height="5" rx="1"/><rect x="19" y="72" width="5" height="5" rx="1"/><rect x="26" y="72" width="5" height="5" rx="1"/><rect x="12" y="79" width="5" height="5" rx="1"/><rect x="19" y="79" width="5" height="5" rx="1"/><rect x="26" y="79" width="5" height="5" rx="1"/><rect x="14" y="86" width="18" height="4" rx="1"/></g></g>' };
  A["item.pot"] = { layer: "front", box: "24 0 64 34", svg: '<path d="M32 26 Q32 8 56 8 Q80 8 80 26z" fill="#a9b1bd"/><rect x="28" y="24" width="56" height="6" rx="3" fill="#7d8695"/><rect x="22" y="22" width="8" height="4" rx="2" fill="#5d6573"/><rect x="82" y="22" width="8" height="4" rx="2" fill="#5d6573"/><path d="M56 8 V0" stroke="#5d6573" stroke-width="2"/><circle cx="56" cy="0" r="2.6" fill="#ff5d5d"/>' };
  A["item.fan"] = { layer: "front", box: "40 60 32 32", svg: '<circle cx="56" cy="76" r="11" fill="#2f3440" stroke="#9aa4b5" stroke-width="2"/><g fill="#7fd3ff"><path d="M56 76 q-2 -8 4 -9 q2 5 -4 9z"/><path d="M56 76 q8 -2 9 4 q-5 2 -9 -4z"/><path d="M56 76 q2 8 -4 9 q-2 -5 4 -9z"/><path d="M56 76 q-8 2 -9 -4 q5 -2 9 4z"/></g><circle cx="56" cy="76" r="2" fill="#d9dee8"/>' };
  A["item.scarf"] = { layer: "front", box: "26 54 60 40", svg: '<path d="M32 62 Q56 72 80 62 L80 68 Q56 78 32 68z" fill="#2d8fd5"/><path d="M70 68 L74 86" stroke="#2d8fd5" stroke-width="6" stroke-linecap="round"/><rect x="70" y="84" width="9" height="8" rx="1.5" fill="#cfe3f3" stroke="#2d8fd5" stroke-width="1.5"/><path d="M72 88 h5" stroke="#d4a72c" stroke-width="1.4"/>' };
  A["item.glasses"] = { layer: "front", box: "34 34 44 24", svg: '<g opacity=".92"><rect x="38" y="39" width="17" height="15" rx="2" fill="#2a2f3c"/><rect x="57" y="38" width="18" height="16" rx="2" fill="#2a2f3c"/><rect x="41" y="39" width="10" height="4.5" fill="#9aa4b5"/><rect x="60" y="38" width="11" height="4.5" fill="#9aa4b5"/><path d="M55 45 h2 M38 44 l-5 -2 M75 44 l5 -2" stroke="#2a2f3c" stroke-width="2"/></g>' };
  A["item.boots"] = { layer: "front", box: "30 98 52 20", svg: '<rect x="36" y="103" width="20" height="10" rx="4" fill="#e3e7ee" stroke="#8a93a3" stroke-width="1.5"/><rect x="58" y="103" width="20" height="10" rx="4" fill="#e3e7ee" stroke="#8a93a3" stroke-width="1.5"/><rect x="31" y="105" width="6" height="5" fill="#8a93a3"/><rect x="77" y="105" width="6" height="5" fill="#8a93a3"/>' };
  A["item.staff"] = { layer: "back", box: "76 4 40 112", svg: staff("#ffd34d", "#ffe680", "#_", "#c9a238") };

  /* 아이템 목록: 유닛 순서대로 하나씩. 대사는 짧은 코믹 컷 */
  var ITEMS = [
    { id: "gloves", name: "수련생 장갑", emoji: "🧤", line: "첫 명령을 친 손.", say: "이제 명령어가 조금씩 익숙해지고 있어!" },
    { id: "armor", name: "은빛 갑옷", emoji: "🛡️", line: "권한으로 서버를 지키는 갑옷.", say: "이제 웬만한 문제에도 당황하지 않아!" },
    { id: "watch", name: "시간의 회중시계", emoji: "⏱️", line: "정해진 시간에 딱 맞춰 움직인다.", say: "cron도 at도 이제 시간 맞춰 척척!" },
    { id: "goggles", name: "탐색의 고글", emoji: "🥽", line: "숨은 파일도 한눈에 찾는다.", say: "find로 못 찾을 파일은 없어!" },
    { id: "cape", name: "바람의 망토", emoji: "🧣", line: "바람을 가르는 파란 망토.", say: "서버가 멈춰도 직접 해결할 수 있어!" },
    { id: "epaulet", name: "황금 견장", emoji: "🎖️", line: "관리자의 증표.", say: "관리자 권한의 무게, 이제 감당할 수 있어." },
    { id: "boots", name: "강철 장화", emoji: "🥾", line: "단단한 저장소처럼 흔들리지 않는다.", say: "볼륨이 늘어나도 내 발걸음은 그대로야!" },
    { id: "sword", name: "무지개 키보드 검", emoji: "⚔️", line: "모든 명령을 막힘없이 치는 검.", say: "이제 꽥꽥이에게 내 실력을 보여 줄 때야!" }
  ];
  /* 엔딩 4컷에서 8개 장비가 하나로 빛나며 생기는 금왕관 (엔딩을 보면 장비 탭에 칸이 열림) */
  var CROWN = { id: "crown", name: "금왕관", emoji: "👑", line: "여덟 장비가 하나로 빛나 생긴 왕관.", say: "킹카 팽수 탄생! 이제 하드 모드다." };
  /* 예전 장비 id (v17까지). 저장 데이터의 equip 을 같은 순서의 새 장비로 옮길 때 씀 */
  var OLD_ITEMS = ["cape", "shield", "pot", "fan", "scarf", "glasses", "boots", "staff"];

  /* 시험 문제 캡처: 문제 번호 → 그림 목록. 파일을 바꾸려면 같은 경로에 덮어쓰거나 src 를 고쳐요.
     목록이 비어 있으면 앱은 레슨의 cond(문제 요약) 글로 대신 보여 줘요. */
  var PROBLEMS = {};
  for (var pn = 1; pn <= 20; pn++) {
    var id = "p" + (pn < 10 ? "0" : "") + pn;
    PROBLEMS[pn] = [{ id: "problem." + id, src: "assets/problems/" + id + ".png" }];
  }
  PROBLEMS[15].push({ id: "problem.p15b", src: "assets/problems/p15b.png" });
  for (var k in PROBLEMS) PROBLEMS[k].forEach(function (p) { A[p.id] = { src: p.src }; });

  /* 고글: 이마에 올려 쓴 금 간 고글 (성장 2·3단계 대체 그림용) */
  A["item.goggles"] = { layer: "front", box: "28 10 56 28", svg: '<path d="M29 31 Q56 19 83 31" stroke="#7a5532" stroke-width="3.4" fill="none"/>' +
    '<rect x="38" y="18" width="16" height="12" rx="5" fill="#bfe6f5" stroke="#5d6573" stroke-width="2.2"/><rect x="58" y="18" width="16" height="12" rx="5" fill="#bfe6f5" stroke="#5d6573" stroke-width="2.2"/>' +
    '<path d="M54 23 h4" stroke="#5d6573" stroke-width="2.4"/><path d="M41 21 l4 3 l-1 3 M45 24 l4 -2" stroke="#4a5266" stroke-width="1" fill="none"/>' +
    '<path d="M61 20.5 q3 -1.5 5 0" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>' };

  /* 성장 단계: 유닛 복습 0~2개 → 1단계(맨몸+나무 막대), 3~5 → 2단계(고글+망토), 6 이상 → 3단계(풀장비).
     그림 id 는 hero.stage<n> (기본), hero.stage<n>.happy|sad|cheer. PNG 가 없으면 gear 층을 입힌 SVG 로 대신 그림 */
  var STAGES = [
    { n: 1, min: 0, name: "견습 펭귄", gear: [] },
    { n: 2, min: 3, name: "고글 펭귄", gear: ["cape", "goggles"] },
    { n: 3, min: 6, name: "풀장비 펭귄", gear: ["cape", "staff", "shield", "fan", "scarf", "goggles", "boots"] }
  ];

  /* 그림 파일: tools/cutout.py 가 만든 js/art-list.js 에 적힌 것만 src 로 등록 (없는 파일을 부르지 않게) */
  var LIST = root.ART_LIST || (typeof require === "function" ? (function () { try { return require("./art-list.js"); } catch (e) { return null; } })() : null) || {};
  A["art.hero-scene"] = { layer: "art", src: "assets/art/hero-scene.webp" };
  A["art.ending-reunion"] = { layer: "art", src: "assets/art/ending-reunion.webp" };
  (LIST.opening || []).forEach(function (n) { A["art.opening-" + n] = { layer: "art", src: "assets/art/opening-" + n + ".webp" }; });
  (LIST.art || []).forEach(function (n) { A["art." + n] = { layer: "art", src: "assets/art/" + n + ".webp" }; });   /* v53: art.castle (대마왕 성) */
  A["art.beach"] = { layer: "art", src: "assets/art/beach.webp" };
  A["art.server-room"] = { layer: "art", src: "assets/art/server-room.webp" };
  /* 그림을 같은 이름으로 새로 그리면 (예: hero.king, v21) 캐시된 옛 그림이 보이지 않게 index.html 과 같은 ?v= 를 붙임 */
  var ART_V = "76";
  (LIST.chars || []).forEach(function (id) { A[id] = A[id] || { layer: "body" }; A[id].src = "assets/chars/" + id + ".webp?v=" + ART_V; });
  /* 장비 그림: gear.<id>.webp 가 있으면 아이콘으로, 없으면(boots·crown 은 아직 그림 없음) 이모지를 크게 */
  ITEMS.concat([CROWN]).forEach(function (it) { var g = A["gear." + it.id]; A["item." + it.id + ".icon"] = g && g.src ? { src: g.src } : { emoji: it.emoji }; });
  /* 엔딩 노드 그림: node.ending 이 없으면 이글루 + 팽순을 겹쳐 대신 */
  if (!A["node.ending"]) A["node.ending"] = { layer: "body" };

  var Assets = { V: ART_V, A: A, ITEMS: ITEMS, CROWN: CROWN, OLD_ITEMS: OLD_ITEMS, STAGES: STAGES, LIST: LIST, PROBLEMS: PROBLEMS, problem: function (n) { return PROBLEMS[n] || []; }, colors: { hero: HERO, friend: FRIEND, crush: CRUSH } };
  if (typeof module !== "undefined" && module.exports) module.exports = Assets;
  else root.Assets = Assets;
})(this);
