/* 정답 판정 모듈: 브라우저(window.RJ)와 Node(require) 양쪽에서 씁니다.
   1) 공백 정규화 후 정답/alt 와 그대로 비교
   2) 명령(kind 'cmd')은 실제로 같은 뜻이 되는 표기를 하나의 '정규형'으로 바꿔 비교
      - 옵션 순서, 붙여 쓴 옵션(-ld = -l -d), 긴 옵션(--uid=2334 = -u 2334)
      - tar 옵션 묶음(cvfj, -cvjf), v(자세히) 생략, 목록 보기에서 압축 글자 생략
      - 따옴표('ng'), \; 표기, > 앞뒤 공백, 경로 끝 /, systemctl 의 .service
      - vim = vi, yum = dnf, ll = ls -l, nmcli 줄임말(con, c, s)
      - 문항에 opt 로 적은 '빼도 결과가 같은 옵션'(예: -y, -v) */
(function (root) {
  "use strict";

  function norm(s) { return String(s == null ? "" : s).trim().replace(/\s+/g, " "); }

  function set(str) { var o = {}; (str || "").split(" ").forEach(function (k) { if (k) o[k] = 1; }); return o; }

  var LV = { arg: set("-L -l -n"), flag: set("-r"), alias: { "--resizefs": "-r", "--size": "-L", "--extents": "-l" } };
  var SPEC = {
    useradd: { arg: set("-u -g -G -s -d -c -e -p -k"), flag: set("-m -M -r"), alias: { "--uid": "-u", "--gid": "-g", "--groups": "-G", "--shell": "-s", "--home-dir": "-d", "--create-home": "-m" } },
    usermod: { arg: set("-u -g -G -s -d -c"), flag: set("-a -m"), alias: { "--append": "-a", "--groups": "-G", "--shell": "-s", "--uid": "-u", "--gid": "-g" } },
    groupadd: { arg: set("-g"), flag: {}, alias: { "--gid": "-g" } },
    mkdir: { arg: set("-m"), flag: set("-p -v"), alias: { "--parents": "-p" } },
    chown: { arg: {}, flag: set("-R -v"), alias: {} },
    chgrp: { arg: {}, flag: set("-R -v"), alias: {} },
    chmod: { arg: {}, flag: set("-R -v"), alias: {} },
    ls: { arg: {}, flag: set("-l -d -a -Z -h -A -i -n"), alias: { "--directory": "-d", "--context": "-Z", "--all": "-a" } },
    crontab: { arg: set("-u"), flag: set("-e -l -r"), alias: {} },
    systemctl: { arg: {}, flag: set("--now"), alias: {} },
    dnf: { arg: {}, flag: set("-y -v"), alias: { "--assumeyes": "-y", "--verbose": "-v" } },
    wc: { arg: {}, flag: set("-l -w -c"), alias: { "--lines": "-l" } },
    semanage: { arg: set("-t -p -s -f"), flag: set("-a -m -d"), alias: { "--add": "-a", "--modify": "-m", "--type": "-t", "--proto": "-p" } },
    "firewall-cmd": { arg: {}, flag: set("--permanent --reload"), alias: {} },
    restorecon: { arg: {}, flag: set("-R -v -F"), alias: {} },
    lvextend: LV, lvresize: LV,
    vgcreate: { arg: set("-s"), flag: {}, alias: { "--physicalextentsize": "-s" } },
    lvcreate: { arg: set("-l -L -n"), flag: {}, alias: { "--name": "-n", "--size": "-L", "--extents": "-l" } },
    mount: { arg: set("-o -t"), flag: set("-a -v"), alias: { "--all": "-a", "--options": "-o" } },
    swapon: { arg: {}, flag: set("-a -v -s"), alias: { "--all": "-a", "--verbose": "-v", "--summary": "-s" } },
    podman: { arg: set("-t -f"), flag: {}, alias: { "--tag": "-t", "--file": "-f" } },
    visudo: { arg: set("-f"), flag: set("-c"), alias: { "--file": "-f", "--check": "-c" } },
    df: { arg: {}, flag: set("-h -T"), alias: { "--human-readable": "-h", "--print-type": "-T" } },
    free: { arg: {}, flag: set("-h -m"), alias: { "--human": "-h" } },
    su: { arg: {}, flag: set("-"), alias: { "-l": "-", "--login": "-" } },
    "mkfs.ext4": { arg: {}, flag: {}, alias: {} },
    "mkfs.vfat": { arg: {}, flag: {}, alias: {} }
  };
  var CMD_ALIAS = { vim: "vi", yum: "dnf", "mkfs.fat": "mkfs.vfat" };
  var NMCLI_OBJ = ["connection", "device", "general", "networking", "radio"];
  var NMCLI_VERB = ["show", "up", "down", "modify", "reload", "add", "delete", "edit"];

  function prefixOf(t, list) {
    if (!t) return t;
    var hit = list.filter(function (w) { return w.indexOf(t) === 0; });
    return hit.length >= 1 ? hit[0] : t; /* nmcli 는 앞 글자만 써도 첫 후보로 해석해요 (c = connection, d = device) */
  }

  /* 사용자가 입력한 명령을 토큰으로 */
  function cmdTokens(s) {
    s = norm(s).replace(/\s*\|\s*/g, " | ").replace(/\s*(<|>+)\s*/g, " $1 ");
    s = norm(s);
    if (!s) return [];
    var t = s.split(" ").map(function (w) {
      if (w === "';'" || w === "\";\"") return "\\;";
      var m = /^'([^']+)'$/.exec(w) || /^"([^"]+)"$/.exec(w);
      if (m) w = m[1];
      if (/^\/.+\/$/.test(w)) w = w.replace(/\/+$/, "");
      /* 주소만 있는 URL 끝의 / (http://localhost:82/ = http://localhost:82) */
      var u = /^(https?:\/\/[^\/]+|[A-Za-z0-9.-]+:\d+)\/+$/.exec(w);
      if (u) w = u[1];
      return w;
    });
    if (CMD_ALIAS[t[0]]) t[0] = CMD_ALIAS[t[0]];
    if (t[0] === "ll") t.splice(0, 1, "ls", "-l");
    if (t[0] === "mkfs" && t[1] === "-t" && t[2]) t.splice(0, 3, "mkfs." + (t[2] === "fat" ? "vfat" : t[2]));
    if (t[0] === "systemctl") t = t.map(function (w, i) { return i ? w.replace(/\.service$/, "") : w; });
    if (t[0] === "nmcli" && t.length > 1) {
      t[1] = prefixOf(t[1], NMCLI_OBJ);
      if (t.length > 2) t[2] = prefixOf(t[2], NMCLI_VERB);
    }
    /* /dev/mapper/vg-lv 는 /dev/vg/lv 와 같은 장치 */
    t = t.map(function (w) {
      var m = /^\/dev\/mapper\/([A-Za-z0-9_.]+)-([A-Za-z0-9_.]+)$/.exec(w);
      return m ? "/dev/" + m[1] + "/" + m[2] : w;
    });
    return t;
  }

  function tarCanon(t) {
    var letters = [], file = null, rest = [], i = 1, bad = false;
    if (t[1] && t[1].charAt(0) !== "-") {
      /* 옛 형식: tar cvfj 파일 경로... (f 가 다음 인자를 파일 이름으로 가져감) */
      letters = t[1].split("");
      i = 2;
      if (letters.indexOf("f") >= 0) file = t[i++];
    } else {
      while (i < t.length && t[i].charAt(0) === "-" && t[i].charAt(1) !== "-") {
        var cl = t[i].slice(1).split("");
        var fi = cl.indexOf("f");
        if (fi >= 0 && fi !== cl.length - 1) bad = true; /* -cvfj 는 'j' 라는 파일을 만듦 */
        letters = letters.concat(cl);
        i++;
        if (fi >= 0) file = t[i++];
      }
    }
    rest = t.slice(i);
    if (bad || file == null) return "#tar-bad#" + t.join(" ");
    var modes = letters.filter(function (c) { return "ctxru".indexOf(c) >= 0; });
    var comp = letters.filter(function (c) { return "jzJ".indexOf(c) >= 0; });
    var other = letters.filter(function (c) { return "ctxrujzJvf".indexOf(c) < 0; }).sort();
    if (modes.length !== 1 || comp.length > 1) return "#tar-bad#" + t.join(" ");
    var mode = modes[0], c = comp[0] || "";
    if ((mode === "t" || mode === "x") && c === "j") c = ""; /* 읽을 땐 압축 형식을 스스로 알아내요 */
    return ["tar", mode, c, other.join(""), file, rest.join(" ")].join("|");
  }

  function specCanon(t, spec, optional) {
    var pos = [], opts = [], i;
    for (i = 1; i < t.length; i++) {
      var w = t[i];
      if (/^--[^=]+=/.test(w)) {
        var k = w.slice(0, w.indexOf("=")), v = w.slice(w.indexOf("=") + 1);
        if (spec.alias[k] && spec.arg[spec.alias[k]]) { opts.push(spec.alias[k] + " " + v); continue; }
        opts.push(w); continue;
      }
      if (spec.alias[w]) w = spec.alias[w];
      if (w === "-" && spec.flag["-"]) { opts.push("-"); continue; }
      if (w.charAt(0) === "-" && w.length > 1) {
        if (spec.arg[w]) { opts.push(w + " " + (t[i + 1] == null ? "" : t[++i])); continue; }
        if (spec.flag[w] || w.charAt(1) === "-") { opts.push(w); continue; }
        /* 값을 붙여 쓴 짧은 옵션: -u2334 = -u 2334, -s8M = -s 8M (getopt 규칙) */
        if (w.length > 2 && spec.arg[w.slice(0, 2)]) { opts.push(w.slice(0, 2) + " " + w.slice(2)); continue; }
        if (w.length > 2) {
          var cs = w.slice(1).split(""), ok = true, out = [];
          cs.forEach(function (c, j) {
            var f = "-" + c;
            if (spec.flag[f]) out.push(f);
            else if (j === cs.length - 1 && spec.arg[f]) out.push(f + " " + (t[i + 1] == null ? "" : t[++i]));
            else ok = false;
          });
          if (ok) { opts = opts.concat(out); continue; }
        }
        opts.push(w); continue;
      }
      pos.push(w);
    }
    opts = opts.filter(function (o) { return !optional || optional.indexOf(o) < 0; });
    if (t[0] === "mount") opts = opts.map(function (o) { return /^-o /.test(o) ? "-o " + o.slice(3).split(",").sort().join(",") : o; });
    return t[0] + " " + pos.join(" ") + " ||" + opts.sort().join(";");
  }

  /* 설정 파일의 key=value 줄: .repo(INI)와 sudoers 의 ALL=(ALL) 은 = 앞뒤를 띄워도 같은 뜻 (v71). fstab 의 UUID= 처럼 칸 안에 든 = 는 그대로 */
  function eqTight(s, item) {
    s = norm(s);
    return /^(\w+|%?\S+ ALL)=/.test(norm(item.a)) && !/^(UUID|LABEL|PARTUUID)=/.test(norm(item.a)) ? s.replace(/\s*=\s*/, "=") : s;
  }
  function canon(s, item) {
    if (item && item.kind === "conf") { var n = eqTight(s, item); return item.ci ? n.toLowerCase() : n; } /* ci: 대소문자를 가리지 않는 설정(Apache 지시어) */
    var t = cmdTokens(s);
    if (!t.length) return "";
    if (t[0] === "tar") return tarCanon(t);
    var spec = SPEC[t[0]];
    if (spec && t.indexOf("|") < 0 && t.indexOf(">") < 0) return specCanon(t, spec, item && item.opt);
    return t.join(" ");
  }

  function judge(input, item) {
    var v = norm(input);
    if (!v) return false;
    var answers = [item.a].concat(item.alt || []);
    if (answers.some(function (a) { return norm(a) === v; })) return true;
    var c = canon(v, item);
    return answers.some(function (a) { return canon(a, item) === c; });
  }

  /* 오답 설명: 함정 조각 설명 + 빠진/남는 조각 */
  function explain(input, item) {
    var out = [];
    var mine = (item.kind === "conf" ? eqTight(input, item) : norm(input)).split(" ").filter(Boolean), ans = norm(item.a).split(" ");
    var seen = {};
    (item.t || []).forEach(function (tr) {
      if (mine.indexOf(tr[0]) >= 0 && ans.indexOf(tr[0]) < 0 && !seen[tr[0]]) { seen[tr[0]] = 1; out.push({ tok: tr[0], text: tr[2] }); }
    });
    var restA = ans.slice(), extra = [];
    mine.forEach(function (w) { var k = restA.indexOf(w); if (k >= 0) restA.splice(k, 1); else extra.push(w); });
    extra.forEach(function (w) {
      if (seen[w]) return;
      var same = restA.filter(function (a) { return a.toLowerCase() === w.toLowerCase(); })[0];
      if (same) out.push({ tok: w, text: "대소문자가 달라요. 리눅스는 " + w + " 와 " + same + " 를 다른 것으로 봐요." });
    });
    if (!out.length) {
      if (!extra.length && !restA.length && mine.length) out.push({ text: "조각은 모두 맞는데 순서가 달라요. 명령 → 옵션 → 값 → 대상 순서를 확인해 보세요." });
      else {
        if (restA.length) out.push({ text: "빠진 부분: " + restA.join("  ") });
        if (extra.length) out.push({ text: "필요 없는 부분: " + extra.join("  ") });
      }
    }
    return out;
  }

  var RJ = { norm: norm, canon: canon, judge: judge, explain: explain, cmdTokens: cmdTokens };
  if (typeof module !== "undefined" && module.exports) module.exports = RJ;
  else root.RJ = RJ;
})(this);
