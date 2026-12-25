/* 마스코트 그리기: 에셋 매니페스트(js/assets.js)의 층을 겹쳐서 그림. 착용 장비가 모든 화면에 반영됨.
   층마다 svg 문자열 또는 src 이미지. 이미지로 바꿔도 이 파일은 그대로 */
(function (root) {
  "use strict";
  var AS = root.Assets || (typeof require === "function" ? require("./assets.js") : null);
  var A = AS.A;
  var FRONT_ORDER = ["scarf", "fan", "boots", "shield", "glasses", "goggles", "pot"];
  var Mascot = { moods: ["idle", "happy", "sad", "cheer"], getStage: function () { return 1; },
    /* 지금 팽수 모습의 그림 id. app.js 가 장비 화면과 같은 계산(lookNow)을 꽂아 줌. null 이면 성장 단계 그림 */
    getLook: function () { return null; } };
  /* 작은 동그라미(64px 이하)에 얼굴이 가운데 오게: [얼굴 가운데 x, y, 확대] (그림 한 변 = 1).
     옷 그림은 모두 같은 몸·같은 자리라 하나면 되고, 키가 큰 황제펭귄 신사, 머리 장식이 있는 옷(귀·모자·리본·왕관. 지팡이와 부채도 들어오게), 장비 그림·킹카만 따로. 화면에서 얼굴 크기는 모두 비슷 */
  var FACE = { "hero.cos.": [0.525, 0.315, 2.1], "hero.cos.emperor-coat": [0.525, 0.26, 2.2], "friend.cos.emperor-coat": [0.525, 0.26, 2.2], "hero.cos.bunny-pajama": [0.505, 0.3, 1.72],
    "hero.cos.check-skirt": [0.505, 0.3, 2], "hero.cos.flower-dress": [0.51, 0.305, 2], "hero.cos.denim-dress": [0.51, 0.305, 2], "hero.cos.ballet-dress": [0.51, 0.305, 2], "hero.cos.pajama": [0.478, 0.312, 1.75], "hero.cos.witch-dress": [0.505, 0.302, 1.67], "hero.cos.santa-dress": [0.5, 0.31, 1.8],
    "hero.cos.party-dress": [0.515, 0.3, 1.95], "hero.cos.skating-dress": [0.51, 0.305, 2], "hero.cos.galaxy-queen": [0.455, 0.356, 1.62], "hero.cos.cherry-fairy": [0.443, 0.365, 1.5], "hero.cos.school": [0.52, 0.3, 1.95], "hero.cos.pirate": [0.5, 0.29, 1.75], "hero.cos.mermaid": [0.51, 0.3, 1.8], "hero.gear": [0.57, 0.23, 1.85], "crush.gear": [0.5, 0.25, 2.1], "friend.gear": [0.5, 0.25, 2.1], "hero.king": [0.575, 0.27, 2], "crush.king": [0.545, 0.225, 1.75], "friend.king": [0.515, 0.215, 1.7] };   /* v50: 팽순 왕관·리본, 꽥꽥 투구 깃털까지 보이게 */
  /* 팽순 옷 (v49): 같은 옷의 팽수 값에서 조금 위로·작게 (머리 위 리본까지 보이게) */
  function crushFace(f) { return [f[0], +(f[1] - 0.025).toFixed(3), +(f[2] * 0.9).toFixed(3)]; }
  function faceOf(id) {
    var g = /^(hero|crush|friend)\.gear\d$/.exec(id), c = /^crush\.cos\.(.+)$/.exec(id);
    if (FACE[id]) return FACE[id];
    if (c) return crushFace(FACE["hero.cos." + c[1]] || FACE["hero.cos."]);
    return /^(hero|crush|friend)\.cos\./.test(id) ? FACE["hero.cos."] : g ? FACE[g[1] + ".gear"] : null;
  }

  /* 유닛 복습 완료 수 → 성장 단계 1~3 */
  function stageOf(n) { var s = 1; AS.STAGES.forEach(function (st) { if (n >= st.min) s = st.n; }); return s; }
  function hasSrc(id) { return !!(A[id] && A[id].src); }
  function pick(ids) { for (var i = 0; i < ids.length; i++) if (hasSrc(ids[i])) return ids[i]; return null; }

  /* 누가, 어떤 표정, 몇 단계 → 층 id 목록 (아래에서 위로). 그림 파일(PNG)이 있으면 그 한 장, 없으면 SVG 층 */
  function layers(who, m, stage) {
    who = who || "hero"; m = m || "idle";
    if (who === "alpha") return [m === "lose" ? "alpha.lose" : "alpha.idle"];
    if (who === "friend") return [pick(["friend." + m, "friend.idle"]) || "friend." + m];
    if (who === "crush") { var c = pick(["crush." + m, "crush.idle"]); return c ? [c] : ["crush." + m, "crush.bow"]; }
    if (who === "king") return ["hero.king"];
    if (/^(crush|friend)\.king$/.test(who)) return [hasSrc(who) ? who : who.split(".")[0] + ".idle"];   /* v53: 하드 이야기에서 앞장선 팽순·꽥꽥 */
    if (/^(crush|friend)\.full$/.test(who)) { var g8 = who.split(".")[0] + ".gear8"; return [hasSrc(g8) ? g8 : who.split(".")[0] + ".idle"]; }   /* v67: 투구·왕관을 빼앗긴 동안 */
    if (/^(crush\.(crown|base)|friend\.(helm|base))$/.test(who)) { var c0 = who.split(".")[0], one = pick([who, c0 + ".gear0", c0 + ".idle"]); return one ? [one] : layers(c0, m); }   /* v68: 하드 이야기의 동료 (갑옷 없이) */
    if (who === "full") return ["hero.gear8"];   /* 장비 8개를 다 갖춘 팽수 (엔딩 1~3컷). 표정 그림은 없고 움직임(fx-*)으로 */
    if (who === "bare" && hasSrc("hero.gear0")) return ["hero.gear0"];   /* 오프닝: 다시 봐도 늘 아무것도 안 입은 팽수 */
    if (who === "bare") return layers("hero", m, 1);
    /* 주인공: 단계를 따로 지정하지 않으면(새 모습 연출만 지정) 장비 화면과 똑같은 모습 */
    var look = stage ? null : Mascot.getLook();
    if (look && hasSrc(look)) return [look];
    stage = Math.max(1, Math.min(3, stage || Mascot.getStage() || 1));
    var base = "hero.stage" + stage, art = pick([m === "idle" ? base : base + "." + m, base]);
    if (art) return [art];
    var gear = AS.STAGES[stage - 1].gear, on = function (k) { return gear.indexOf(k) >= 0; };
    var out = [];
    if (on("cape")) out.push("item.cape");
    out.push(on("staff") ? "item.staff" : "staff.basic");
    out.push("hero." + m);
    FRONT_ORDER.forEach(function (k) { if (on(k)) out.push("item." + k); });
    return out;
  }
  /* 그라디언트 id 는 그림마다 고유하게 (같은 화면에 여러 마리가 있어도 섞이지 않게) */
  var uid = 0;
  function svgOf(ids, box) {
    var n = ++uid;
    return ('<svg viewBox="' + (box || "0 0 120 120") + '" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">' +
      ids.map(function (id) { return A[id] ? A[id].svg : ""; }).join("") + "</svg>").replace(/(id="|url\(#)(g[A-Za-z]+)/g, "$1$2_" + n);
  }
  /* 한 장짜리 SVG 문자열 (이미지 교체 없이 그림만 필요할 때, 검사용) */
  function svg(m, who, stage) { return svgOf(layers(who, m, stage)); }

  /* 화면 요소. src 가 있는 층은 <img>, 연속된 svg 층은 한 <svg> 로 묶어서 겹침 */
  function el(m, size, cls, opt) {
    opt = opt || {};
    var who = opt.who || "hero";
    var s = document.createElement("span");
    s.className = "mascot m-" + (m || "idle") + " w-" + who + (cls ? " " + cls : "");
    s.style.width = s.style.height = size + "px";
    s.setAttribute("aria-hidden", "true");
    var html = "", run = [], ls = opt.look && hasSrc(opt.look) ? [opt.look] : layers(who, m, opt.stage);   /* opt.look: 다른 사람 모습 (랭킹) */
    /* 그림 한 장(PNG/WebP)일 때: 표정 그림이 없으면 CSS 모션(fx-happy·sad·cheer), 작으면(≤64px) 상반신 위주로 */
    if (ls.length === 1 && A[ls[0]] && A[ls[0]].src) {
      s.classList.add("art");
      if (m && m !== "idle" && !new RegExp("\\." + m + "$").test(ls[0])) s.classList.add("fx-" + m);
      if (size <= 64 && !opt.full) {
        s.classList.add("bust");
        var fc = faceOf(ls[0]);
        if (fc) { s.style.setProperty("--bx", fc[0]); s.style.setProperty("--by", fc[1]); s.style.setProperty("--bs", fc[2]); }
      }
    }
    function flush() { if (run.length) { html += svgOf(run); run = []; } }
    ls.forEach(function (id) {
      var e = A[id];
      if (e && e.src) { flush(); html += '<img' + (/^(hero|crush|friend)\.cos\./.test(id) ? ' class="av-fit"' : "") + ' src="' + e.src + '" alt="" draggable="false">'; }
      else run.push(id);
    });
    flush();
    s.innerHTML = html;
    return s;
  }
  /* 아이템 아이콘 (장비 화면, 획득 연출) */
  function icon(itemId, size) {
    var id = "item." + itemId, e = A[id] || {}, ic = A[id + ".icon"];
    var s = document.createElement("span");
    s.className = "item-ic";
    s.style.width = s.style.height = size + "px";
    s.setAttribute("aria-hidden", "true");
    if (ic && ic.src) s.innerHTML = '<img src="' + ic.src + '" alt="">';
    else if (ic && ic.emoji) { s.className += " emo"; s.style.fontSize = Math.round(size * 0.72) + "px"; s.textContent = ic.emoji; }
    else if (e.src) s.innerHTML = '<img src="' + e.src + '" alt="">';
    else s.innerHTML = svgOf([id], e.box);
    return s;
  }
  Mascot.faceOf = faceOf; Mascot.svgOf = svgOf; Mascot.layers = layers; Mascot.stageOf = stageOf; Mascot.stages = AS.STAGES; Mascot.svg = svg; Mascot.el = el; Mascot.icon = icon; Mascot.items = AS.ITEMS; Mascot.crown = AS.CROWN;
  if (typeof module !== "undefined" && module.exports) module.exports = Mascot;
  else root.Mascot = Mascot;
})(this);
