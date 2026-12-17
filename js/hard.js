/* 하드 모드: 문제 하나 = 명령 세트 하나. 가짜 터미널에서 한 줄씩 직접 입력하고 줄마다 바로 채점.
   판정은 RJ(judge.js)의 정규화·동의어 규칙을 그대로 써요. data.js, judge.js, quiz.js 다음에 불러와야 해요. */
(function (root) {
  "use strict";
  var RJ = root.RJ || (typeof require !== "undefined" ? require("./judge.js") : null);
  var QZ = root.QZ || (typeof require !== "undefined" ? require("./quiz.js") : null);

  /* 터미널에 칠 줄이 아닌 문항(fdisk 안의 키 입력, 부팅 메뉴 값, 계산 답)은 세트에서 빼요 */
  var CONCEPT = { "15-1": 1, "16-3": 1, "16-4": 1, "18-4": 1, "19-2": 1 };
  /* 순서가 상관없는 줄: 같은 글자끼리, 연속한 줄이어야 해요 */
  var GROUPS = { "2-3": "a", "2-4": "a", "2-5": "a", "4-2": "a", "4-3": "a", "11-5": "a", "11-6": "a", "11-11": "b", "11-12": "b" };
  var MAX = 10;

  /* 확인용 명령: 따로 입력하면 가짜 출력만 보여 주고 채점하지 않아요 */
  function isCheck(cmd) {
    var t = String(cmd || "").trim().replace(/^sudo\s+/, "").split(/\s+/), a = t[0], b = t[1] || "";
    if (/^(lsblk|df|cat|ls|ll|id|getent|blkid|lvs|vgs|pvs|free|getenforce|head|tail|wc|hostname|pwd|whoami|findmnt|curl|ip)$/.test(a)) return true;
    if (a === "grep") return !/>/.test(cmd);
    if (a === "swapon") return /^(--show|-s|--summary)$/.test(b);
    if (a === "chronyc") return /^(sources|tracking)$/.test(b);
    if (a === "crontab") return /\s-l\b/.test(cmd);
    if (a === "dnf" || a === "yum") return b === "repolist" || b === "list";
    if (a === "podman") return b === "images" || b === "ps";
    if (a === "tuned-adm") return b === "active" || b === "recommend" || b === "list";
    if (a === "nmcli") return /^c(o(n(n(e(c(t(i(on?)?)?)?)?)?)?)?)?$/.test(b) && (!t[2] || /^s/.test(t[2]));
    if (a === "systemctl") return b === "status" || b === "is-active" || b === "is-enabled";
    if (a === "tar") return /^-?[a-z]*t/.test(b);
    if (a === "mount") return t.length === 1;
    if (a === "visudo") return b === "-c";
    if (a === "hostnamectl") return t.length === 1 || b === "status";
    return false;
  }

  /* 레슨 → 세트(줄 목록). 10줄이 넘으면 확인용 줄부터 빼요 */
  function lines(lesson) {
    var ls = lesson.s.filter(function (it) { return !CONCEPT[it.id]; });
    var i = ls.length - 1;
    while (ls.length > MAX && i >= 0) { if (ls[i].kind === "cmd" && isCheck(ls[i].a)) ls.splice(i, 1); i--; }
    return ls.slice(0, MAX).map(function (it) { return { item: it, g: GROUPS[it.id] || "" }; });
  }

  /* 지금 받을 수 있는 줄: cur 줄, 그리고 cur 와 같은 그룹의 아직 안 한 줄 */
  function candidates(L, done, cur) {
    var out = [], g = L[cur] && L[cur].g;
    for (var i = cur; i < L.length; i++) {
      if (done[i]) continue;
      if (i === cur || (g && L[i].g === g)) out.push(i); else if (i > cur) break;
    }
    return out;
  }
  function match(input, L, done, cur) {
    var c = candidates(L, done, cur);
    for (var k = 0; k < c.length; k++) if (RJ.judge(input, L[c[k]].item)) return c[k];
    return -1;
  }
  /* 다음 cur: 안 한 줄 중 가장 앞 */
  function nextCur(L, done) { for (var i = 0; i < L.length; i++) if (!done[i]) return i; return L.length; }

  /* 틀린 짧은 이유 */
  function reason(input, it) {
    var mine = RJ.norm(input).split(" "), ans = RJ.norm(it.a).split(" ");
    if (it.kind === "cmd" && mine[0] && ans[0] && mine[0] !== ans[0] && RJ.canon(mine[0], it).split(" ")[0] !== RJ.canon(ans[0], it).split(" ")[0])
      return "명령 이름이 달라요. 이 단계에 맞는 도구를 떠올려 보세요.";
    var w = RJ.explain(input, it)[0];
    if (!w) return "조금 달라요. 다시 입력해 보세요.";
    var t = w.text;
    var m = /^빠진 부분: (.+)$/.exec(t);
    if (m) { var p = m[1].split(/\s+/)[0]; return (/^-/.test(p) ? "옵션 " + p + " 이(가) 빠졌어요." : "빠진 값이 있어요 (" + p.replace(/./g, function (c, i) { return i ? "_" : c; }) + ")."); }
    m = /^필요 없는 부분: (.+)$/.exec(t);
    if (m) return "필요 없는 부분이 있어요: " + m[1];
    return t;
  }

  /* 💡3 유령 글자: 입력한 만큼은 진하게(틀린 글자는 빨강), 남은 정답은 회색 */
  function ghost(typed, ans) {
    var out = [], n = Math.max(typed.length, 0);
    for (var i = 0; i < n; i++) out.push({ c: typed[i], k: typed[i] === ans[i] ? "ok" : "bad" });
    if (typed.length < ans.length) out.push({ c: ans.slice(typed.length), k: "rest" });
    return out;
  }

  /* XP: 쉬운 모드의 2배. 한 번에 맞히면 20, 힌트 단계마다 -4 (최소 4), 틀린 뒤 맞히면 절반 */
  function lineXp(hint, missed) { var x = Math.max(4, 20 - 4 * hint); return missed ? Math.max(2, x >> 1) : x; }
  var PERFECT = 20;

  /* 오답 노트: 세트 단위. 틀렸거나 💡3 을 쓰면 남기고, 실수 없이 2번 연속 통과하면 빠져요 */
  function noteAfter(note, n, run) {
    note = note || {};
    var cur = note[n], bad = run.wrong > 0 || run.ghost;
    if (bad) {
      cur = cur || { miss: 0, lines: {}, clean: 0 };
      cur.miss += run.wrong + (run.ghost ? 1 : 0); cur.clean = 0; cur.at = run.at || 0;
      Object.keys(run.lines || {}).forEach(function (id) { cur.lines[id] = (cur.lines[id] || 0) + run.lines[id]; });
      note[n] = cur;
    } else if (cur) {
      cur.clean = (cur.clean || 0) + 1;
      if (cur.clean >= 2) delete note[n];
    }
    return note;
  }
  function noteList(note) {
    return Object.keys(note || {}).map(function (n) { return { n: +n, e: note[n] }; }).sort(function (a, b) { return b.e.miss - a.e.miss || a.n - b.n; });
  }

  /* 가짜 출력 (그럴듯한 예시) */
  var OUT = {
    lsblk: "NAME          MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda             8:0    0   20G  0 disk\n├─sda1          8:1    0    1G  0 part /boot\n└─sda2          8:2    0   19G  0 part\n  ├─rhel-root 253:0    0   17G  0 lvm  /\n  └─rhel-swap 253:1    0    2G  0 lvm  [SWAP]\nsdb             8:16   0    1G  0 disk\nsdc             8:32   0    1G  0 disk\nsdd             8:48   0    2G  0 disk\nsde             8:64   0    1G  0 disk\nsr0            11:0    1  8.9G  0 rom",
    df: "Filesystem             Size  Used Avail Use% Mounted on\n/dev/mapper/rhel-root   17G  4.1G   13G  25% /\n/dev/sda1             1014M  293M  722M  29% /boot\ntmpfs                  371M     0  371M   0% /run/user/0",
    free: "               total        used        free      shared  buff/cache   available\nMem:           1.8Gi       812Mi       402Mi        12Mi       798Mi       1.0Gi\nSwap:          2.5Gi          0B       2.5Gi",
    ip: "1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536\n    inet 127.0.0.1/8 scope host lo\n2: ens160: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    inet 192.168.0.110/24 brd 192.168.0.255 scope global noprefixroute ens160",
    getenforce: "Enforcing",
    pwd: "/root", whoami: "root", hostname: "node1.domain7.example.com",
    lvs: "  LV     VG     Attr       LSize   \n  root   rhel   -wi-ao----  17.00g\n  swap   rhel   -wi-ao----   2.00g\n  wshare1 wgroup1 -wi-ao---- 200.00m",
    vgs: "  VG     #PV #LV #SN Attr   VSize   VFree\n  rhel     1   2   0 wz--n- <19.00g    0",
    pvs: "  PV         VG   Fmt  Attr PSize   PFree\n  /dev/sda2  rhel lvm2 a--  <19.00g    0",
    blkid: "/dev/sde1: UUID=\"38b0c111-9288-44b7-8fbb-d7b7bff5f34b\" TYPE=\"swap\" PARTUUID=\"6f1c2d0a-01\"",
    swapon: "NAME      TYPE      SIZE USED PRIO\n/dev/dm-1 partition   2G   0B   -2\n/dev/sde1 partition 512M   0B   -3",
    chronyc: "MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n^* ntp.example.com               2   6   377    34   +112us[ +201us] +/-   18ms",
    tuned: "virtual-guest",
    nmcli: "NAME    UUID                                  TYPE      DEVICE\nens160  4f2b7c1e-6a0d-4a51-9a3e-2d7c11b0e8a1  ethernet  ens160\nlo      a1b2c3d4-0000-4000-8000-0000000000aa  loopback  lo",
    podman: "REPOSITORY      TAG     IMAGE ID      CREATED        SIZE\nlocalhost/pdf   latest  8d2f0c3b9e11  5 seconds ago  412 MB",
    repolist: "repo id                     repo name\nBaseOS                      BaseOS\nAppStream                   AppStream",
    curl: "Hello from port 82",
    findmnt: "TARGET      SOURCE                FSTYPE OPTIONS\n/           /dev/mapper/rhel-root xfs    rw,relatime",
    status: "● 서비스.service\n     Loaded: loaded (enabled)\n     Active: active (running)"
  };
  var CAT = {
    "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\nnatasha:x:1001:1001::/home/natasha:/bin/bash\nharry:x:1002:1002::/home/harry:/bin/bash\nsarah:x:1003:1003::/home/sarah:/sbin/nologin\nmanalo:x:2334:2334::/home/manalo:/bin/bash",
    "/etc/fstab": "/dev/mapper/rhel-root   /       xfs     defaults        0 0\nUUID=5c1e...  /boot   xfs     defaults        0 0\n/dev/mapper/rhel-swap   none    swap    defaults        0 0",
    "/etc/hostname": "node1.domain7.example.com",
    "/etc/group": "wheel:x:10:\nsysmgrs:x:1004:natasha,harry\nsysadms:x:1005:"
  };
  function fake(cmd, lesson) {
    var s = RJ.norm(cmd).replace(/^sudo /, ""), t = s.split(" "), a = t[0], arg = t[t.length - 1];
    if (a === "cat" || a === "head" || a === "tail") return CAT[arg] || "# " + arg + " (연습 터미널이라 예시 내용이에요)\n...";
    if (a === "grep") { var f = CAT[arg], w = t[1]; if (f && w) return f.split("\n").filter(function (x) { return x.indexOf(w) >= 0; }).join("\n") || ""; return w + " 가 든 줄 (예시)"; }
    if (a === "wc") return "124 " + arg;
    if (a === "id") return "uid=1001(" + (arg !== "id" ? arg : "root") + ") gid=1001(" + (arg !== "id" ? arg : "root") + ") groups=1001(" + (arg !== "id" ? arg : "root") + ")";
    if (a === "getent") return arg + ":x:1005:";
    if (a === "ls" || a === "ll") return /-[a-zA-Z]*l/.test(s) ? "drwxrws---. 2 root sysadms 6 Dec 15 10:00 " + (arg.indexOf("/") === 0 ? arg : ".") : (arg !== "ls" ? arg : "anaconda-ks.cfg");
    if (a === "tar") return "usr/local/\nusr/local/bin/\nusr/local/etc/\n...";
    if (a === "crontab") return "23 14 * * * /usr/bin/echo hello";
    if (a === "dnf" || a === "yum") return OUT.repolist;
    if (a === "tuned-adm") return t[1] === "active" ? "Current active profile: virtual-guest" : "virtual-guest";
    if (a === "systemctl") return OUT.status.replace("서비스", arg);
    if (a === "visudo") return "/etc/sudoers: parsed OK\n/etc/sudoers.d/sysmgrs: parsed OK";
    if (a === "hostnamectl") return " Static hostname: node1.domain7.example.com";
    if (a === "mount") return OUT.findmnt;
    return OUT[a] || "";
  }

  /* 편집기 줄(conf) 앞에 보일 파일 이름 */
  function editFile(L, i) {
    for (var k = i - 1; k >= 0; k--) {
      var it = L[k].item;
      if (it.kind !== "cmd") continue;
      var t = it.a.split(" ");
      if (/^(vi|vim|nano)$/.test(t[0])) return t[t.length - 1];
      if (t[0] === "visudo") return t[t.length - 1];
      if (t[0] === "crontab") return "crontab";
      break;
    }
    return /defaults 0 0$/.test(L[i].item.a) ? "/etc/fstab" : "파일";
  }

  /* 💡2 명령 뼈대: 명령 이름과 옵션은 보이고, 값은 밑줄 (예: vgcreate -s __ ______ /___/____) */
  function skeleton(it) {
    var mask = function (w) { return w.replace(/[^\/=.:,@{}\\;|>]/g, "_"); };
    if (it.kind === "conf") return it.a.split(" ").map(function (w, i) { var k = w.indexOf("="); return k > 0 ? w.slice(0, k + 1) + mask(w.slice(k + 1)) : i === 0 && /^[A-Za-z%\[]/.test(w) && it.a.indexOf("=") < 0 && /^[A-Z]/.test(w) ? w : mask(w); }).join(" ");
    return it.a.split(" ").map(function (w, i) { return i === 0 || /^-/.test(w) || /^[|>]$/.test(w) ? w : mask(w); }).join(" ");
  }


  var HD = { CONCEPT: CONCEPT, GROUPS: GROUPS, MAX: MAX, PERFECT: PERFECT, isCheck: isCheck, lines: lines, candidates: candidates, match: match, nextCur: nextCur,
    reason: reason, ghost: ghost, lineXp: lineXp, noteAfter: noteAfter, noteList: noteList, fake: fake, editFile: editFile, skeleton: skeleton };
  if (typeof module !== "undefined" && module.exports) module.exports = HD;
  else root.HD = HD;
})(this);
