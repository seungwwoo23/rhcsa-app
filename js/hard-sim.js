/* 하드 모드 가짜 시스템 (RHEL 9 흉내). 명령을 실행할 때마다 상태를 바꾸고, 채점은 이 상태로 해요.
   진짜 셸이 아니라 RHCSA 에 나오는 명령만 알아들어요. 옵션 순서가 달라도, 같은 결과를 내는 다른 명령도 같은 상태가 돼요.
   상태: 디스크·파티션, PV/VG/LV, 파일 시스템, 마운트, fstab, 스왑, 사용자·그룹, 파일·폴더 권한·ACL, 서비스, 방화벽, SELinux, cron, 네트워크, 패키지 */
(function (root) {
  "use strict";

  /* ───── 작은 도구 ───── */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function mib(s) {   /* "2G" "2GiB" "512M" "500MB" → MiB */
    var m = /^\+?(\d+(?:\.\d+)?)\s*([kKmMgGtT]?)(i?[bB])?$/.exec(String(s || "").trim());
    if (!m) return NaN;
    var n = +m[1], u = m[2].toUpperCase();
    return Math.round(u === "K" ? n / 1024 : u === "G" ? n * 1024 : u === "T" ? n * 1048576 : n);
  }
  function fmt(m) { return m >= 1024 ? (m % 1024 ? (m / 1024).toFixed(1) : m / 1024) + "G" : m + "M"; }
  function hex(seed, n) { var s = "", x = seed >>> 0; for (var i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; s += "0123456789abcdef"[(x >>> 16) & 15]; } return s; }
  function uuidOf(k) { var h = 0; for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0; return hex(h, 8) + "-" + hex(h + 1, 4) + "-" + hex(h + 2, 4) + "-" + hex(h + 3, 4) + "-" + hex(h + 4, 12); }
  function dirOf(p) { var i = p.lastIndexOf("/"); return i <= 0 ? "/" : p.slice(0, i); }
  /* 지금 폴더 (v74): cd 로 바뀌고, 사용자가 바뀌면 그 사용자의 홈 */
  function homeOf(st) { return (st.users[st.who] || {}).home || "/root"; }
  function cwdOf(st) { return st.cwd || homeOf(st); }
  function absPath(st, p) {
    p = String(p || ""); if (p[0] !== "/") p = cwdOf(st) + "/" + p;
    var o = []; p.split("/").forEach(function (x) { if (x === "..") o.pop(); else if (x && x !== ".") o.push(x); });
    return "/" + o.join("/");
  }
  /* 파일을 다루는 명령에서 앞의 몇 개가 파일이 아닌지, 값이 딸린 옵션 */
  var FARG = { mkdir: 0, rmdir: 0, mv: 0, cp: 0, ls: 0, ll: 0, cat: 0, rm: 0, touch: 0, head: 0, tail: 0, less: 0, more: 0, wc: 0, tee: 0, vi: 0, vim: 0, nano: 0, visudo: 0, getfacl: 0, setfacl: 0, restorecon: 0, chcon: 0, crontab: 0, chmod: 1, chown: 1, chgrp: 1, grep: 1, sed: 1 };
  var FVAL = { mkdir: ["-m"], head: ["-n", "-c"], tail: ["-n", "-c"], setfacl: ["-m", "-x", "--modify", "--remove"], grep: ["-e", "-A", "-B", "-C", "-m"], sed: ["-e", "-f"], chcon: ["-t"], crontab: ["-u"] };
  function relArgs(st, c, a, map) {
    if (!(c in FARG)) return a;
    var skip = FARG[c], val = FVAL[c] || [];
    if ((c === "grep" || c === "sed") && a.indexOf("-e") >= 0) skip = 0;
    return a.map(function (x, i) {
      if (i && val.indexOf(a[i - 1]) >= 0) return x;
      if (x[0] === "-" && !(c === "chmod" && /^-[rwxXst]+$/.test(x) && x !== "-R")) return x;
      if (skip > 0) { skip--; return x; }
      if (x[0] === "/" ? !/\/\.\.?(\/|$)/.test(x) : /[*?]/.test(x)) return x;
      var y = absPath(st, x); map.push([y, x]); return y;
    });
  }
  function cmdRun(st, argv, stdin) {
    var map = [], c = argv[0], res = cmd0(st, [c].concat(relArgs(st, c, argv.slice(1), map)), stdin);
    if (map.length && res.out && (res.err || c === "ls")) { res = Object.assign({}, res); map.sort(function (a, b) { return b[0].length - a[0].length; }).forEach(function (m) { res.out = res.out.split(m[0]).join(m[1]); }); }   /* 메시지에는 친 그대로 */
    return res;
  }
  var DIRS = /^\/(bin|boot|dev|etc|home|lib|lib64|media|mnt|opt|proc|root|run|sbin|srv|sys|tmp|usr|var)?$|^\/etc\/(httpd(\/conf(\.d)?)?|yum\.repos\.d|systemd(\/(system|user))?|sudoers\.d|auto\.master\.d|ssh|sysconfig|cron\.d|cron\.daily|selinux|containers|security|skel|NetworkManager(\/system-connections)?|tuned|firewalld|pam\.d|dnf)$|^\/usr\/(bin|sbin|lib|lib64|local(\/(bin|sbin|etc|lib))?|share(\/doc)?|lib\/systemd(\/system)?)$|^\/var\/(log|lib|tmp|www(\/html)?|spool(\/cron)?|cache|log\/(httpd|chrony|audit)|lib\/chrony)$/;
  function cd(st, a) {
    var x = a.filter(function (y) { return !/^-[LP]$|^--$/.test(y); });
    if (x.length > 1) return E("bash: cd: too many arguments");
    var to = !x.length ? homeOf(st) : x[0] === "-" ? st.cwdOld || cwdOf(st) : absPath(st, x[0]);
    if (!isDir(st, to) && !DIRS.test(to) && !Object.keys(st.files).concat(Object.keys(st.paths)).some(function (f) { return f !== to && under(f, to); })) return E("bash: cd: " + x[0] + ": " + (exists(st, to) ? "Not a directory" : "No such file or directory"));
    if (st.who !== "root" && under(to, "/root")) return E("bash: cd: " + x[0] + ": Permission denied");
    st.cwdOld = cwdOf(st); st.cwd = to; return O(x[0] === "-" ? to : "");
  }
  function normPath(p) { p = String(p || ""); if (p.length > 1) p = p.replace(/\/+$/, ""); return p.replace(/\/+/g, "/"); }

  /* 셸 낱말 나누기: 따옴표, | > >> ; && */
  function lex(line) {
    var out = [], cur = "", q = null, has = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === q) q = null; else if (q === '"' && c === "\\" && /["\\$`]/.test(line[i + 1] || "")) { cur += line[i + 1]; i++; } else cur += c; continue; }
      if (c === "'" || c === '"') { q = c; has = true; continue; }
      if (c === "\\" && line[i + 1] === ";") { cur += ";"; has = true; i++; continue; }
      if (c === "\\" && i + 1 < line.length) { cur += line[i + 1]; has = true; i++; continue; }   /* 따옴표 밖의 \x 는 x (v70) */
      if (/\s/.test(c)) { if (cur || has) out.push(cur); cur = ""; has = false; continue; }
      if (c === "|" && line[i + 1] === "|") { if (cur || has) out.push(cur); out.push("||"); cur = ""; has = false; i++; continue; }
      if (c === "|" || c === ";") { if (cur || has) out.push(cur); out.push(c === ";" ? ";;" : "|"); cur = ""; has = false; continue; }
      if (c === "&" && line[i + 1] === "&") { if (cur || has) out.push(cur); out.push("&&"); cur = ""; has = false; i++; continue; }
      if (c === ">") { if (cur || has) out.push(cur); if (line[i + 1] === ">") { out.push(">>"); i++; } else out.push(">"); cur = ""; has = false; continue; }
      cur += c; has = true;
    }
    if (q) return null;
    if (cur || has) out.push(cur);
    return out;
  }
  /* 옵션 읽기: spec = { "-L": 1 (값 받음), "-r": 0 } , 긴 옵션 --a=b 도 */
  function opts(args, spec) {
    var o = {}, rest = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (/^--[\w-]+=/.test(a)) { var k = a.slice(0, a.indexOf("=")); o[k] = a.slice(a.indexOf("=") + 1); continue; }
      if (spec[a] != null) { if (spec[a]) { o[a] = args[++i]; if (o[a] == null) o.__bad = a; } else o[a] = true; continue; }
      if (/^-[A-Za-z]{2,}$/.test(a) && a.slice(1).split("").every(function (c) { return spec["-" + c] != null; })) {   /* -rv 같은 묶음 */
        var cs = a.slice(1).split("");
        for (var j = 0; j < cs.length; j++) { var f = "-" + cs[j]; if (spec[f]) { o[f] = j === cs.length - 1 ? args[++i] : cs.slice(j + 1).join(""); break; } o[f] = true; }
        continue;
      }
      if (/^-[A-Za-z]\S+$/.test(a) && spec[a.slice(0, 2)] === 1) { o[a.slice(0, 2)] = a.slice(2); continue; }   /* -s16M */
      rest.push(a);
    }
    return { o: o, rest: rest };
  }

  /* ───── 처음 상태 ───── */
  var SVC_PKG = { httpd: "httpd", autofs: "autofs", chronyd: "chrony", crond: "cronie", tuned: "tuned", firewalld: "firewalld", sshd: "openssh-server", nfs: "nfs-utils", nginx: "nginx", vsftpd: "vsftpd", mariadb: "mariadb-server", smb: "samba", atd: "at" };
  function fresh() {
    return {
      host: "server.lab.example.com", who: "root", rescue: 0, chroot: false, sysrootRw: false,
      disks: { vda: { size: 20480, parts: [{ n: 1, size: 1024 }, { n: 2, size: 19455 }] } },
      pend: {}, pv: { "/dev/vda2": "rhel" }, vg: { rhel: { pe: 4, pvs: ["/dev/vda2"] } },
      lv: { "/dev/rhel/root": { size: 17408 }, "/dev/rhel/swap": { size: 2044 } },
      fs: { "/dev/vda1": { type: "xfs", size: 1024 }, "/dev/rhel/root": { type: "xfs", size: 17408 }, "/dev/rhel/swap": { type: "swap", size: 2044 } },
      mounts: { "/": "/dev/rhel/root", "/boot": "/dev/vda1" }, swaps: { "/dev/rhel/swap": 1 },
      users: { root: { uid: 0, gid: "root", groups: [], shell: "/bin/bash", pw: "x", home: "/root", max: 99999, lock: false } },
      groups: { root: { gid: 0 }, wheel: { gid: 10 } },
      paths: { "/": { d: 1, o: "root", g: "root", m: "755" }, "/root": { d: 1, o: "root", g: "root", m: "550" }, "/home": { d: 1, o: "root", g: "root", m: "755" }, "/mnt": { d: 1, o: "root", g: "root", m: "755" },
        "/etc": { d: 1, o: "root", g: "root", m: "755" }, "/tmp": { d: 1, o: "root", g: "root", m: "1777" }, "/var": { d: 1, o: "root", g: "root", m: "755" }, "/var/www": { d: 1, o: "root", g: "root", m: "755" },
        "/var/www/html": { d: 1, o: "root", g: "root", m: "755", ctx: "httpd_sys_content_t" }, "/usr": { d: 1, o: "root", g: "root", m: "755" }, "/usr/local": { d: 1, o: "root", g: "root", m: "755" }, "/srv": { d: 1, o: "root", g: "root", m: "755" }, "/opt": { d: 1, o: "root", g: "root", m: "755" } },
      files: {
        "/etc/fstab": ["/dev/mapper/rhel-root   /       xfs     defaults        0 0", "UUID=" + uuidOf("/dev/vda1") + " /boot xfs defaults 0 0", "/dev/mapper/rhel-swap   none    swap    defaults        0 0"],
        "/etc/hosts": ["127.0.0.1   localhost localhost.localdomain"],
        "/etc/chrony.conf": ["pool 2.rhel.pool.ntp.org iburst", "driftfile /var/lib/chrony/drift", "makestep 1.0 3", "rtcsync"],
        "/etc/httpd/conf/httpd.conf": ["ServerRoot \"/etc/httpd\"", "Listen 80", "DocumentRoot \"/var/www/html\""],
        "/etc/auto.master": ["/misc   /etc/auto.misc", "/net    -hosts"]
      },
      pkgs: { cronie: 1, chrony: 1, tuned: 1, firewalld: 1, "openssh-server": 1, "policycoreutils-python-utils": 1, "container-tools": 0, httpd: 0, autofs: 0, "nfs-utils": 1 },
      svc: { NetworkManager: { en: 1, act: 1 }, rsyslog: { en: 1, act: 1 }, crond: { en: 1, act: 1 }, chronyd: { en: 1, act: 1 }, tuned: { en: 1, act: 1 }, firewalld: { en: 1, act: 1 }, sshd: { en: 1, act: 1 } },
      started: {}, edited: {},
      fw: { rt: { services: ["ssh", "dhcpv6-client", "cockpit"], ports: [] }, perm: { services: ["ssh", "dhcpv6-client", "cockpit"], ports: [] } },
      sel: { mode: "Enforcing", ports: { "80/tcp": "http_port_t", "443/tcp": "http_port_t", "8008/tcp": "http_port_t", "8009/tcp": "http_port_t", "8443/tcp": "http_port_t" }, fctx: [], bool: { httpd_enable_homedirs: 0, httpd_can_network_connect: 0, ftpd_anon_write: 0, samba_enable_home_dirs: 0, use_nfs_home_dirs: 0 } },
      cron: {}, nm: { ens160: { up: { "ipv4.method": "auto", "ipv4.addresses": "", "ipv4.gateway": "", "ipv4.dns": "", "connection.autoconnect": "yes" }, cfg: null } },
      tz: "America/New_York", ntp: true, tuned: { active: "balanced", rec: "virtual-guest" }, target: "graphical.target",
      procs: {}, podman: { images: {}, ctr: {}, units: {}, linger: {} }, journal: {}, last: ""
    };
  }

  /* ───── 장치 ───── */
  function canonDev(st, d) {
    d = String(d || "");
    var m = /^\/dev\/mapper\/([^-]+(?:--[^-]+)*)-(.+)$/.exec(d);
    if (m) return "/dev/" + m[1].replace(/--/g, "-") + "/" + m[2].replace(/--/g, "-");
    m = /^UUID=(.+)$/.exec(d);
    if (m) { for (var k in st.fs) if (uuidOf(k) === m[1]) return k; return "UUID?" + m[1]; }
    m = /^LABEL=(.+)$/.exec(d);
    if (m) { for (var k2 in st.fs) if (st.fs[k2].label === m[1]) return k2; return "LABEL?" + m[1]; }
    return d;
  }
  function devSize(st, d) {
    var m = /^\/dev\/([a-z]+)(\d+)$/.exec(d);
    if (m && st.disks[m[1]]) { var p = st.disks[m[1]].parts.filter(function (x) { return x.n === +m[2]; })[0]; return p ? p.size : -1; }
    if (st.lv[d]) return st.lv[d].size;
    m = /^\/dev\/([a-z]+)$/.exec(d);
    if (m && st.disks[m[1]]) return st.disks[m[1]].size;
    return -1;
  }
  function diskFree(st, dk) { var D = st.disks[dk]; return D.size - 1 - D.parts.reduce(function (a, p) { return a + p.size; }, 0); }
  function vgFree(st, vg) {
    var V = st.vg[vg]; if (!V) return 0;
    var tot = V.pvs.reduce(function (a, p) { return a + Math.floor((devSize(st, p) - 1) / V.pe) * V.pe; }, 0);
    var used = Object.keys(st.lv).filter(function (k) { return k.split("/")[2] === vg; }).reduce(function (a, k) { return a + st.lv[k].size; }, 0);
    return tot - used;
  }
  function mountOf(st, dev) { for (var d in st.mounts) if (st.mounts[d] === dev) return d; return ""; }

  /* ───── 파일·폴더 ───── */
  function exists(st, p) { p = normPath(p); return !!(st.paths[p] || st.files[p]); }
  function isDir(st, p) { p = normPath(p); return !!(st.paths[p] && st.paths[p].d); }
  function meta(st, p) { p = normPath(p); if (!st.paths[p]) st.paths[p] = { d: 0, o: "root", g: "root", m: "644" }; return st.paths[p]; }
  function writeFile(st, p, lines, append) {
    p = normPath(p);
    if (under(p, "/home") && !isDir(st, dirOf(p))) return "No such file or directory";   /* 홈 아래 없는 폴더에는 못 씀 (v74) */
    if (!isDir(st, dirOf(p)) && !/^\/(etc|root|tmp|home|var|usr|srv|opt|mnt)/.test(p)) return "No such file or directory";
    if (st.paths[p] && st.paths[p].d) return "Is a directory";
    st.files[p] = append && st.files[p] ? st.files[p].concat(lines) : lines.slice();
    meta(st, p); st.edited[p] = (st.edited[p] || 0) + 1; st.tick = (st.tick || 0) + 1; st.mtime = st.mtime || {}; st.mtime[p] = st.tick;
    return "";
  }
  function modeStr(m) {
    var o = parseInt(m, 8), s = "";
    ["r", "w", "x", "r", "w", "x", "r", "w", "x"].forEach(function (c, i) { s += o & (256 >> i) ? c : "-"; });
    s = s.split("");
    if (o & 2048) s[2] = s[2] === "x" ? "s" : "S";
    if (o & 1024) s[5] = s[5] === "x" ? "s" : "S";
    if (o & 512) s[8] = s[8] === "x" ? "t" : "T";
    return s.join("");
  }
  function chmod(cur, spec) {
    if (/^[0-7]{3,4}$/.test(spec)) return spec.length === 3 ? spec : spec.replace(/^0/, "") === spec.slice(1) && spec[0] === "0" ? spec.slice(1) : spec;
    var v = parseInt(cur, 8), ok = true;
    spec.split(",").forEach(function (part) {
      var m = /^([ugoa]*)([+\-=])([rwxst]*)$/.exec(part); if (!m) { ok = false; return; }
      var who = m[1] || "a", bits = 0;
      m[3].split("").forEach(function (c) {
        if (c === "s") { if (/[ua]/.test(who)) bits |= 2048; if (/[ga]/.test(who)) bits |= 1024; return; }
        if (c === "t") { bits |= 512; return; }
        var b = c === "r" ? 4 : c === "w" ? 2 : 1;
        if (/[ua]/.test(who)) bits |= b << 6; if (/[ga]/.test(who)) bits |= b << 3; if (/[oa]/.test(who)) bits |= b;
      });
      if (m[2] === "+") v |= bits;
      else if (m[2] === "-") v &= ~bits;
      else { var mask = 0; if (/[ua]/.test(who)) mask |= 448 | 2048; if (/[ga]/.test(who)) mask |= 56 | 1024; if (/[oa]/.test(who)) mask |= 7 | 512; v = (v & ~mask) | bits; }
    });
    if (!ok) return null;
    var s = v.toString(8);
    return s.length > 3 ? s : ("000" + s).slice(-3);
  }
  function modeNum(m) { var s = String(m); return s.length === 4 && s[0] === "0" ? s.slice(1) : s; }
  function under(p, base) { return p === base || p.indexOf(base === "/" ? "/" : base + "/") === 0; }

  /* fstab 줄 읽기 */
  function fstab(st) {
    return (st.files["/etc/fstab"] || []).map(function (l) { return l.trim(); }).filter(function (l) { return l && l[0] !== "#"; })
      .map(function (l) { var f = l.split(/\s+/); return { dev: f[0], dir: f[1], type: f[2], opts: f[3] || "", d: f[4], p: f[5], raw: l, cdev: canonDev(st, f[0]) }; });
  }
  /* ini 파일 (저장소) 읽기 */
  function ini(lines) {
    var out = {}, sec = null;
    (lines || []).forEach(function (l) {
      l = l.trim(); var m = /^\[(.+)\]$/.exec(l);
      if (m) { sec = m[1]; out[sec] = out[sec] || {}; return; }
      m = /^([\w.]+)\s*=\s*(.*)$/.exec(l);
      if (m && sec) out[sec][m[1]] = m[2];
    });
    return out;
  }
  function repos(st) {
    var all = {};
    Object.keys(st.files).filter(function (f) { return /^\/etc\/yum\.repos\.d\/.+\.repo$/.test(f); }).forEach(function (f) { var r = ini(st.files[f]); for (var k in r) all[k] = r[k]; });
    return all;
  }
  var GOOD_REPO = /^(https?|ftp|file):\/\/\S+\/(BaseOS|AppStream)\/?$/;
  function reposOk(st, which) {
    var r = repos(st), ok = { BaseOS: 0, AppStream: 0 };
    for (var k in r) { var u = r[k].baseurl || ""; if (r[k].enabled !== "0" && GOOD_REPO.test(u)) ok[/AppStream\/?$/.test(u) ? "AppStream" : "BaseOS"] = 1; }
    return which ? ok[which] : ok.BaseOS && ok.AppStream;
  }

  /* SELinux: fcontext 규칙으로 기대 타입 */
  function fctxFor(st, p) {
    var t = null;
    st.sel.fctx.forEach(function (r) { try { if (new RegExp("^" + r.re + "$").test(p)) t = r.t; } catch (e) {} });
    if (t) return t;
    if (under(p, "/var/www")) return "httpd_sys_content_t";
    if (under(p, "/home")) return "user_home_t";
    return "default_t";
  }

  /* ───── 명령 하나 실행 ───── */
  function E(msg) { return { out: msg, err: true }; }
  /* 실제 리눅스에선 되지만 연습 터미널이 못 하는 것: 안내만 하고 틀린 입력으로 세지 않음 (앱이 r.soft 를 봄, v70) */
  function SOFT(msg) { return { out: "안내: " + (msg || "연습 터미널은 이 문법을 아직 몰라요. 명령을 한 줄씩 나눠서 써 주세요.") + " (틀린 것으로 세지 않아요)", err: true, soft: true }; }
  var KNOWN = " awk gawk xargs perl python3 python man watch screen tmux time env nohup rsync scp dd diff cut tr uniq yes seq bc expr read set unset export alias source . bash sh test [ [[ printf install rename shred split paste ";
  function O(msg) { return { out: msg || "", err: false }; }
  var INFO = { info: true };
  /* v73: 정해진 값 목록이 있는 명령은 없는 값이면 실제와 같은 오류를 냄 */
  function words(s) { var o = {}; s.split(/\s+/).forEach(function (w) { if (w) o[w] = 1; }); return o; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* 시간대: 자주 쓰는 이름은 표로, 나머지는 기기가 아는 시간대 목록으로 (이름은 대소문자까지 같아야 함) */
  var TZ = words("UTC Etc/UTC Asia/Seoul Asia/Tokyo Asia/Shanghai Asia/Kolkata Asia/Singapore Asia/Hong_Kong Asia/Dubai Europe/London Europe/Paris Europe/Berlin Europe/Madrid Europe/Rome America/New_York America/Chicago America/Denver America/Los_Angeles America/Sao_Paulo Australia/Sydney Pacific/Auckland Africa/Cairo");
  function tzOk(z) {
    if (has(TZ, z)) return true;
    if (!/^[A-Z][A-Za-z0-9_+\-]*(\/[A-Z][A-Za-z0-9_+\-]*){0,2}$/.test(z) || z.split("/").some(function (w) { return /^[A-Z]{4,}$/.test(w); })) return false;
    try { new Intl.DateTimeFormat("en", { timeZone: z }); return true; } catch (e) { return false; }
  }
  var PKGS = words("httpd httpd-tools httpd-manual mod_ssl autofs tree zsh ksh tmux rsync lsof vim-enhanced vim-minimal vim-common nano emacs nginx python3 python3-pip php perl gcc make git chrony cronie crontabs at tuned firewalld openssh-server openssh-clients policycoreutils policycoreutils-python-utils selinux-policy-targeted selinux-policy-devel setools-console setroubleshoot-server container-tools podman buildah skopeo nfs-utils cifs-utils samba samba-client vsftpd bind bind-utils net-tools iproute iputils traceroute tcpdump nmap nmap-ncat telnet wget curl tar gzip bzip2 xz zip unzip lvm2 xfsprogs e2fsprogs dosfstools gdisk parted util-linux mariadb-server mariadb postgresql-server postgresql redis squid strace sysstat bash bash-completion man-pages man-db mlocate plocate psmisc procps-ng acl attr sudo stratisd stratis-cli vdo cockpit createrepo_c dnf dnf-utils yum-utils dnf-automatic NetworkManager NetworkManager-tui rsyslog logrotate bc expect sssd realmd krb5-workstation openldap-clients flatpak java-17-openjdk nodejs ruby golang diffutils patch file less which words");
  var PORT_T = words("http_port_t http_cache_port_t ssh_port_t ftp_port_t smtp_port_t dns_port_t mysqld_port_t postgresql_port_t nfs_port_t ntp_port_t ldap_port_t unreserved_port_t ephemeral_port_t");
  var FILE_T = words("httpd_sys_content_t httpd_sys_rw_content_t httpd_sys_ra_content_t httpd_sys_script_exec_t httpd_user_content_t httpd_config_t httpd_log_t public_content_t public_content_rw_t samba_share_t nfs_t container_file_t default_t user_home_t user_home_dir_t admin_home_t home_root_t root_t etc_t usr_t lib_t bin_t var_t var_log_t tmp_t mnt_t swapfile_t");
  var SHELLS = words("/bin/bash /usr/bin/bash /bin/sh /usr/bin/sh /sbin/nologin /usr/sbin/nologin /bin/false /usr/bin/false /bin/tcsh /bin/csh");
  function shellWarn(st, c, s) { return !s || has(SHELLS, s) || (st.pkgs.zsh && /^(\/usr)?\/bin\/zsh$/.test(s)) ? "" : c + ": Warning: missing or non-executable shell '" + s + "'"; }
  /* nmcli 처럼 앞 글자만 써도 되는 낱말 찾기 */
  function pfx(w, list) { return w && list.filter(function (x) { return x.indexOf(w) === 0; })[0] || ""; }

  function cmd0(st, argv, stdin) {
    var c = argv[0], a = argv.slice(1), r, p, i, k;
    if (c === "sudo") return cmdRun(st, a, stdin);
    switch (c) {
      /* 네트워크 */
      case "hostnamectl":
        if ((a[0] === "set-hostname" || a[0] === "hostname") && a[1]) { st.host = a[1]; return O(""); }
        if (!a.length || a[0] === "status") return O(" Static hostname: " + st.host);
        return a[0] === "set-hostname" || a[0] === "hostname" ? E("Too few arguments.") : E("Unknown command verb " + a[0] + ".");
      case "hostname": if (a[0] && a[0][0] !== "-") { st.tmpHost = a[0]; return O(""); } return O(st.tmpHost || st.host);
      case "nmcli": return nmcli(st, a);
      case "ip": if (/^a/.test(a[0] || "") || /^addr/.test(a[0] || "")) { var u = st.nm.ens160.up; return O("2: ens160: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500\n    inet " + (u["ipv4.addresses"] || "192.168.122.57/24") + " scope global ens160"); } if (/^r/.test(a[0] || "")) return O("default via " + (st.nm.ens160.up["ipv4.gateway"] || "192.168.122.1") + " dev ens160"); return O("");
      case "ping": return O("PING " + a[a.length - 1] + " 56(84) bytes of data.\n64 bytes: icmp_seq=1 ttl=64 time=0.4 ms");
      /* 패키지 */
      case "dnf": case "yum": return dnf(st, a);
      case "rpm": if (a[0] === "-q") { return st.pkgs[a[1]] ? O(a[1] + "-1.0-1.el9.x86_64") : E("package " + a[1] + " is not installed"); } return O("");
      /* 사용자 */
      case "useradd": return useradd(st, a);
      case "usermod": return usermod(st, a);
      case "userdel": r = opts(a, { "-r": 0 }); if (!st.users[r.rest[0]]) return E("userdel: user '" + r.rest[0] + "' does not exist"); delete st.users[r.rest[0]]; return O("");
      case "groupadd": r = opts(a, { "-g": 1, "-r": 0 }); if (!r.rest[0]) return E("groupadd: 그룹 이름이 필요해요"); if (st.groups[r.rest[0]]) return E("groupadd: group '" + r.rest[0] + "' already exists"); st.groups[r.rest[0]] = { gid: r.o["-g"] ? +r.o["-g"] : nextGid(st) }; return O("");
      case "groupdel": if (!st.groups[a[0]]) return E("groupdel: group '" + a[0] + "' does not exist"); for (k in st.users) if (st.users[k].gid === a[0]) return E("groupdel: cannot remove the primary group of user '" + k + "'"); delete st.groups[a[0]]; for (k in st.users) st.users[k].groups = st.users[k].groups.filter(function (x) { return x !== a[0]; }); return O("");
      case "groupmod": r = opts(a, { "-g": 1, "-n": 1 }); if (!st.groups[r.rest[0]]) return E("groupmod: group '" + r.rest[0] + "' does not exist"); if (r.o["-g"]) st.groups[r.rest[0]].gid = +r.o["-g"]; return O("");
      case "gpasswd": r = opts(a, { "-a": 1, "-d": 1, "-M": 1 }); var gg = r.rest[0]; if (!st.groups[gg]) return E("gpasswd: group '" + gg + "' does not exist");
        if (r.o["-a"]) { if (!st.users[r.o["-a"]]) return E("gpasswd: user '" + r.o["-a"] + "' does not exist"); addGroup(st.users[r.o["-a"]], gg); return O("Adding user " + r.o["-a"] + " to group " + gg); }
        if (r.o["-d"]) { var uu = st.users[r.o["-d"]]; if (uu) uu.groups = uu.groups.filter(function (x) { return x !== gg; }); return O(""); }
        return O("");
      case "passwd": return passwd(st, a, stdin);
      case "chpasswd": (stdin || "").split("\n").forEach(function (l) { var m = /^([^:]+):(.+)$/.exec(l.trim()); if (m && st.users[m[1]]) { st.users[m[1]].pw = m[2]; st.users[m[1]].lock = false; } }); return O("");
      case "chage": return chage(st, a);
      case "id": var nm = a[a.length - 1] || st.who, U = st.users[nm]; if (!U) return E("id: '" + nm + "': no such user");
        return O("uid=" + U.uid + "(" + nm + ") gid=" + gidOf(st, U.gid) + "(" + U.gid + ") groups=" + gidOf(st, U.gid) + "(" + U.gid + ")" + U.groups.map(function (g) { return "," + gidOf(st, g) + "(" + g + ")"; }).join(""));
      case "getent":
        if (a[0] === "passwd") return O(Object.keys(st.users).filter(function (n) { return !a[1] || n === a[1]; }).map(function (n) { var U2 = st.users[n]; return n + ":x:" + U2.uid + ":" + gidOf(st, U2.gid) + "::" + U2.home + ":" + U2.shell; }).join("\n"));
        if (a[0] === "group") return O(Object.keys(st.groups).filter(function (n) { return !a[1] || n === a[1]; }).map(function (n) { return n + ":x:" + st.groups[n].gid + ":" + Object.keys(st.users).filter(function (u2) { return st.users[u2].groups.indexOf(n) >= 0; }).join(","); }).join("\n"));
        return O("");
      case "su": var who = a.filter(function (x) { return x !== "-" && x !== "-l"; })[0] || "root"; if (!st.users[who]) return E("su: user " + who + " does not exist"); st.who = who; if (a.some(function (x) { return /^(-|-l|--login)$/.test(x); })) st.cwd = null; else st.cwd = st.cwd || "/root"; return O("");
      case "ssh": var m0 = /^(\w+)@/.exec(a[a.length - 1] || ""); if (m0 && st.users[m0[1]]) { st.who = m0[1]; st.cwd = null; return O(""); } return m0 ? E(a[a.length - 1] + ": Permission denied (publickey,gssapi-keyex,gssapi-with-mic,password).") : O("");
      case "exit": case "logout":
        if (st.chroot) { st.chroot = false; return O(""); }
        if (st.who !== "root") { st.who = "root"; st.cwd = null; return O("logout"); }
        if (st.rescue) { st.rescue = 2; return O("(재부팅 중…)"); }
        return O("");
      case "whoami": return O(st.who);
      case "pwd": return O(cwdOf(st));
      case "cd": return cd(st, a);
      /* 파일 */
      case "mkdir": r = opts(a, { "-p": 0, "-m": 1, "-v": 0 }); if (!r.rest.length) return E("mkdir: missing operand");
        for (i = 0; i < r.rest.length; i++) {
          p = normPath(r.rest[i]);
          if (exists(st, p)) { if (!r.o["-p"]) return E("mkdir: cannot create directory '" + p + "': File exists"); continue; }
          if (!isDir(st, dirOf(p))) { if (!r.o["-p"]) return E("mkdir: cannot create directory '" + p + "': No such file or directory"); var parts = p.split("/"), acc = ""; for (k = 1; k < parts.length - 1; k++) { acc += "/" + parts[k]; if (!exists(st, acc)) st.paths[acc] = { d: 1, o: st.who, g: st.who, m: "755" }; } }
          st.paths[p] = { d: 1, o: st.who, g: st.users[st.who] ? st.users[st.who].gid : "root", m: r.o["-m"] || "755" };
          if (st.paths[dirOf(p)] && /^[2367]/.test(st.paths[dirOf(p)].m) && st.paths[dirOf(p)].m.length === 4) st.paths[p].g = st.paths[dirOf(p)].g;
        }
        return O("");
      case "mv": r = opts(a, { "-f": 0, "-v": 0 }); if (r.rest.length < 2) return E("mv: missing destination file operand"); var ms = normPath(r.rest[0]), md = normPath(r.rest[1]); if (!exists(st, ms)) return E("mv: cannot stat '" + ms + "': No such file or directory"); if (isDir(st, md)) md = md + "/" + ms.split("/").pop(); if (st.files[ms]) { st.files[md] = st.files[ms]; delete st.files[ms]; } if (st.paths[ms]) { st.paths[md] = st.paths[ms]; delete st.paths[ms]; } return O("");
      case "touch": if (st.rescue && a.some(function (x) { return (st.chroot && normPath(x) === "/.autorelabel") || normPath(x) === "/sysroot/.autorelabel"; })) { if (!st.sysrootRw) return E("touch: cannot touch '/.autorelabel': Read-only file system"); st.relabel = 1; return O(""); }
        a.forEach(function (x) { x = normPath(x); if (!exists(st, x)) { st.files[x] = []; var pm = st.paths[dirOf(x)]; st.paths[x] = { d: 0, o: st.who, g: pm && pm.m.length === 4 && /^[2367]/.test(pm.m) ? pm.g : (st.users[st.who] ? st.users[st.who].gid : "root"), m: "644" }; } }); return O("");
      case "chown": case "chgrp": return chownCmd(st, c, a);
      case "chmod": r = opts(a, { "-R": 0, "-v": 0 }); if (r.rest.length < 2) return E("chmod: missing operand");
        for (i = 1; i < r.rest.length; i++) { p = normPath(r.rest[i]); if (!exists(st, p)) return E("chmod: cannot access '" + p + "': No such file or directory"); var nmode = chmod(meta(st, p).m, r.rest[0]); if (nmode == null) return E("chmod: invalid mode: '" + r.rest[0] + "'"); meta(st, p).m = modeNum(nmode); }
        return O("");
      case "setfacl": return setfacl(st, a);
      case "getfacl": p = normPath(a[a.length - 1]); if (!exists(st, p)) return E("getfacl: No such file or directory"); var M = meta(st, p);
        return O("# file: " + p.slice(1) + "\n# owner: " + M.o + "\n# group: " + M.g + "\nuser::" + modeStr(M.m).slice(0, 3) + "\n" + Object.keys(M.acl || {}).map(function (q) { return q + ":" + M.acl[q]; }).join("\n") + (M.acl ? "\n" : "") + "group::" + modeStr(M.m).slice(3, 6) + "\nother::" + modeStr(M.m).slice(6));
      case "ls": return ls(st, a);
      case "cat": if (!a[0]) return O(stdin || ""); p = normPath(a[0]); if (!st.files[p]) return E("cat: " + p + ": No such file or directory"); return O(st.files[p].join("\n"));
      case "head": case "tail": var hn = 10, hi = a.indexOf("-n"); if (hi >= 0) hn = +a[hi + 1] || 10; a.forEach(function (x) { if (/^-\d+$/.test(x)) hn = +x.slice(1); });
        p = normPath(a[a.length - 1]); if (!st.files[p]) return E(c + ": cannot open '" + p + "'"); return O((c === "head" ? st.files[p].slice(0, hn) : st.files[p].slice(-hn)).join("\n"));
      case "echo": return O(a.filter(function (x) { return x !== "-e" && x !== "-n"; }).join(" "));
      case "cp": return cp(st, a);
      case "rm": r = opts(a, { "-r": 0, "-f": 0, "-rf": 0 }); r.rest.forEach(function (x) { x = normPath(x); delete st.files[x]; delete st.paths[x]; }); return O("");
      case "grep": return grep(st, a, stdin);
      case "wc": var lines = stdin != null ? stdin.split("\n").filter(Boolean) : (st.files[normPath(a[a.length - 1])] || []); return O(String(lines.length));
      case "sort": return O((stdin || "").split("\n").sort().join("\n"));
      case "sed": return sed(st, a);
      case "find": return find(st, a);
      case "tar": return tar(st, a);
      /* 디스크 */
      case "lsblk": return lsblk(st, a);
      case "blkid": return O(Object.keys(st.fs).filter(function (d) { return !a[0] || canonDev(st, a[0]) === d; }).map(function (d) { return (st.lv[d] ? "/dev/mapper/" + d.split("/")[2] + "-" + d.split("/")[3] : d) + ': UUID="' + uuidOf(d) + '" TYPE="' + st.fs[d].type + '"'; }).join("\n"));
      case "fdisk": case "gdisk": if (a[0] === "-l") return fdiskList(st, a[1]); return part(st, a[0], null, c === "gdisk" ? "gpt" : "msdos");
      case "parted": return parted(st, a);
      case "partprobe": case "udevadm": return O("");
      case "pvcreate": if (!a.length) return E("pvcreate: 장치가 필요해요"); for (i = 0; i < a.length; i++) { if (a[i][0] === "-") continue; var d0 = a[i]; if (devSize(st, d0) < 0) return E("  Cannot use " + d0 + ": device not found"); if (st.pv[d0] != null) return E("  Can't initialize physical volume \"" + d0 + "\" of volume group \"" + st.pv[d0] + "\" without -ff"); st.pv[d0] = ""; } return O("  Physical volume \"" + a.filter(function (x) { return x[0] !== "-"; }).join(" ") + "\" successfully created.");
      case "vgcreate": r = opts(a, { "-s": 1, "--physicalextentsize": 1 }); var vg = r.rest[0], pe = mib(r.o["-s"] || r.o["--physicalextentsize"] || "4M"); if (!vg || r.rest.length < 2) return E("vgcreate: VG 이름과 장치가 필요해요"); if (st.vg[vg]) return E("  A volume group called " + vg + " already exists."); if (!pe || pe & (pe - 1)) return E("  Invalid argument for --physicalextentsize");
        for (i = 1; i < r.rest.length; i++) { var dv = r.rest[i]; if (devSize(st, dv) < 0) return E("  No device found for " + dv + "."); if (st.pv[dv]) return E("  Physical volume '" + dv + "' is already in volume group '" + st.pv[dv] + "'"); }
        st.vg[vg] = { pe: pe, pvs: [] }; r.rest.slice(1).forEach(function (dv2) { st.pv[dv2] = vg; st.vg[vg].pvs.push(dv2); }); return O("  Volume group \"" + vg + "\" successfully created");
      case "vgextend": if (!st.vg[a[0]]) return E("  Volume group \"" + a[0] + "\" not found"); for (i = 1; i < a.length; i++) { if (devSize(st, a[i]) < 0) return E("  No device found for " + a[i] + "."); if (st.pv[a[i]]) return E("  Physical volume '" + a[i] + "' is already in volume group '" + st.pv[a[i]] + "'"); st.pv[a[i]] = a[0]; st.vg[a[0]].pvs.push(a[i]); } return O("  Volume group \"" + a[0] + "\" successfully extended");
      case "lvcreate": return lvcreate(st, a);
      case "lvextend": case "lvresize": return lvextend(st, a);
      case "vgs": case "pvs": case "lvs": return vgList(st, c, a);
      case "vgdisplay": if (!st.vg[a[0]]) return E("  Volume group \"" + a[0] + "\" not found"); return O("  VG Name               " + a[0] + "\n  PE Size               " + st.vg[a[0]].pe + ".00 MiB\n  Free  PE / Size       " + Math.floor(vgFree(st, a[0]) / st.vg[a[0]].pe) + " / " + fmt(vgFree(st, a[0])));
      case "mkfs": r = opts(a, { "-t": 1, "-F": 1 }); return mkfs(st, r.o["-t"] || "ext2", r.rest[r.rest.length - 1]);
      case "mkswap": return mkfs(st, "swap", a.filter(function (x) { return x[0] !== "-"; })[0]);
      case "swapon":
        if (a[0] === "--show" || a[0] === "-s" || !a.length) return O("NAME TYPE SIZE\n" + Object.keys(st.swaps).map(function (q) { return q + " partition " + fmt(st.fs[q] ? st.fs[q].size : 0); }).join("\n"));
        if (a[0] === "-a") { var bad = ""; fstab(st).filter(function (f) { return f.type === "swap"; }).forEach(function (f) { if (st.fs[f.cdev] && st.fs[f.cdev].type === "swap") st.swaps[f.cdev] = 1; else bad = "swapon: " + f.dev + ": 스왑 장치가 아니에요"; }); return bad ? E(bad) : O(""); }
        p = canonDev(st, a.filter(function (x) { return x[0] !== "-"; })[0]); if (!st.fs[p] || st.fs[p].type !== "swap") return E("swapon: " + p + ": read swap header failed"); st.swaps[p] = 1; return O("");
      case "swapoff": p = canonDev(st, a[0]); delete st.swaps[p]; return O("");
      case "mount": return mount(st, a);
      case "umount": p = normPath(a[0]); for (k in st.mounts) if (k === p || st.mounts[k] === canonDev(st, p)) delete st.mounts[k]; return O("");
      case "df": return df(st, a);
      case "findmnt": return findmnt(st, a);
      case "xfs_growfs": p = st.mounts[normPath(a[a.length - 1])] || canonDev(st, a[a.length - 1]); if (!st.fs[p] || st.fs[p].type !== "xfs") return E("xfs_growfs: " + a[a.length - 1] + " is not a mounted XFS filesystem"); if (!mountOf(st, p)) return E("xfs_growfs: " + a[a.length - 1] + " is not a mounted XFS filesystem"); st.fs[p].size = devSize(st, p); return O("data blocks changed");
      case "resize2fs": p = canonDev(st, a[a.length - 1]); if (!st.fs[p] || !/^ext/.test(st.fs[p].type)) return E("resize2fs: Bad magic number in super-block"); st.fs[p].size = devSize(st, p); return O("The filesystem on " + a[a.length - 1] + " is now resized.");
      /* 서비스 */
      case "systemctl": return systemctl(st, a);
      case "journalctl": r = opts(a, { "-u": 1, "-xe": 0, "-b": 0, "-e": 0, "-x": 0 }); var ju = (r.o["-u"] || "").replace(/\.service$/, ""); return O(st.journal[ju] || "-- No entries --");
      case "firewall-cmd": return firewall(st, a);
      /* SELinux */
      case "getenforce": return O(st.sel.mode);
      case "setenforce": if (!/^([01]|enforcing|permissive)$/i.test(a[0] || "")) return E("usage:  setenforce [ Enforcing | Permissive | 1 | 0 ]"); st.sel.mode = /^(1|enforcing)$/i.test(a[0]) ? "Enforcing" : "Permissive"; return O("");
      case "semanage": return semanage(st, a);
      case "restorecon": r = opts(a, { "-R": 0, "-v": 0, "-F": 0 });
        r.rest.forEach(function (x) { x = normPath(x); Object.keys(st.paths).forEach(function (q) { if (q === x || (r.o["-R"] && under(q, x))) st.paths[q].ctx = fctxFor(st, q); }); });
        return O("");
      case "chcon": r = opts(a, { "-t": 1, "-R": 0, "-v": 0 }); if (!r.o["-t"]) return E("chcon: 타입(-t)이 필요해요"); if (!has(FILE_T, r.o["-t"])) return E("chcon: failed to change context of '" + (r.rest[0] || "") + "' to 'unconfined_u:object_r:" + r.o["-t"] + ":s0': Invalid argument"); r.rest.forEach(function (x) { x = normPath(x); Object.keys(st.paths).forEach(function (q) { if (q === x || (r.o["-R"] && under(q, x))) st.paths[q].ctx = r.o["-t"]; }); }); return O("");
      case "setsebool": r = opts(a, { "-P": 0 }); if (!(r.rest[0] in st.sel.bool)) return E("Boolean " + r.rest[0] + " is not defined"); if (!/^(0|1|on|off|true|false)$/i.test(r.rest[1] || "")) return E("setsebool:  illegal value " + (r.rest[1] || "") + " for boolean " + r.rest[0]); var on = /^(1|on|true)$/i.test(r.rest[1]) ? 1 : 0; st.sel.bool[r.rest[0]] = on; if (r.o["-P"]) { st.sel.boolP = st.sel.boolP || {}; st.sel.boolP[r.rest[0]] = on; } return O("");
      case "getsebool": if (a[0] === "-a") return O(Object.keys(st.sel.bool).map(function (b) { return b + " --> " + (st.sel.bool[b] ? "on" : "off"); }).join("\n")); return st.sel.bool[a[0]] == null ? E("Error getting active value for " + a[0]) : O(a[0] + " --> " + (st.sel.bool[a[0]] ? "on" : "off"));
      /* 예약·시간 */
      case "crontab": return crontab(st, a, stdin);
      case "timedatectl":
        if (a[0] === "set-timezone") { if (!a[1]) return E("Too few arguments."); if (!tzOk(a[1])) return E("Failed to set time zone: Invalid or not installed time zone '" + a[1] + "'"); st.tz = a[1]; return O(""); }
        if (a[0] === "set-ntp") { if (!a[1]) return E("Too few arguments."); if (!/^(1|0|yes|no|y|n|true|false|t|f|on|off)$/i.test(a[1])) return E("Failed to parse NTP setting '" + a[1] + "': Invalid argument"); st.ntp = /^(1|yes|y|true|t|on)$/i.test(a[1]); return O(""); }
        if (a[0] === "list-timezones") return O(Object.keys(TZ).sort().join("\n") + "\n(일부만 보여 줘요)");
        if (a[0] === "set-time") return st.ntp ? E("Failed to set time: Automatic time synchronization is enabled") : O("");
        if (/^(set-local-rtc|timesync-status|show-timesync)$/.test(a[0] || "")) return SOFT("연습 터미널은 timedatectl " + a[0] + " 를 아직 몰라요.");
        if (a[0] && a[0][0] !== "-" && !/^(status|show)$/.test(a[0])) return E("Unknown command verb " + a[0] + ".");
        return O("Time zone: " + st.tz + "\nNTP service: " + (st.ntp ? "active" : "inactive"));
      case "chronyc": r = a.filter(function (x) { return x[0] !== "-"; }); if (!r.length) return SOFT("chronyc 는 chronyc sources 처럼 뒤에 할 일을 붙여 써 주세요.");
        if (!/^(sources|sourcestats|tracking|activity|ntpdata|clients|serverstats|makestep|burst|online|offline|waitsync|authdata|selectdata|rtcdata|refresh|reload|help)$/.test(r[0])) return E("Unrecognized command");
        if (!(st.svc.chronyd && st.svc.chronyd.act)) return E("506 Cannot talk to daemon");
        if (r[0] === "sources") return O("MS Name/IP address  Stratum Poll Reach\n" + (st.files["/etc/chrony.conf"] || []).filter(function (l) { return /^(server|pool)\s/.test(l); }).map(function (l) { return "^* " + l.split(/\s+/)[1] + "  2  6  377"; }).join("\n"));
        return O(r[0] === "tracking" ? "Stratum         : 3\nLeap status     : Normal" : "200 OK");
      case "at": return O("job 1 at " + a.join(" "));
      /* 성능 */
      case "tuned-adm": if (a[0] === "recommend") return O(st.tuned.rec); if (a[0] === "active") return st.svc.tuned.act ? O("Current active profile: " + st.tuned.active) : E("Cannot talk to TuneD daemon via DBus. Is TuneD daemon running?"); if (a[0] === "list") return O("Available profiles:\n- balanced\n- powersave\n- throughput-performance\n- virtual-guest\n- virtual-host\n- latency-performance\n- network-latency\n- network-throughput"); if (a[0] === "profile") { if (!/^(balanced|powersave|throughput-performance|virtual-guest|virtual-host|latency-performance|network-latency|network-throughput|desktop|hpc-compute)$/.test(a[1] || "")) return E("Requested profile '" + a[1] + "' doesn't exist."); if (!st.svc.tuned.act) return E("Cannot talk to TuneD daemon via DBus. Is TuneD daemon running?"); st.tuned.active = a[1]; return O(""); } if (a[0] === "off") { st.tuned.active = ""; return O(""); } if (!a[0] || /^(profile_info|verify|auto_profile|profile_mode|instance_acquire_devices)$/.test(a[0])) return SOFT("연습 터미널은 tuned-adm " + (a[0] || "") + " 를 아직 몰라요."); return E("tuned-adm: error: argument {list,active,off,profile,profile_info,recommend,verify,auto_profile,profile_mode}: invalid choice: '" + a[0] + "'");
      case "ps": return O("    PID  NI CMD\n" + Object.keys(st.procs).map(function (q) { return ("     " + q).slice(-7) + "  " + (("  " + st.procs[q].ni).slice(-3)) + " " + st.procs[q].cmd; }).join("\n"));
      case "pgrep": return O(Object.keys(st.procs).filter(function (q) { return st.procs[q].cmd.indexOf(a[a.length - 1]) >= 0; }).join("\n"));
      case "renice": r = opts(a, { "-n": 1, "-p": 1 }); var pid = r.o["-p"] || r.rest[r.rest.length - 1], ni = r.o["-n"] != null ? r.o["-n"] : r.rest[0]; if (!st.procs[pid]) return E("renice: failed to get priority for " + pid + " (process ID): No such process"); st.procs[pid].ni = +ni; return O(pid + " (process ID) old priority 0, new priority " + ni);
      case "nice": r = opts(a, { "-n": 1 }); var np = String(9000 + Object.keys(st.procs).length); st.procs[np] = { cmd: r.rest.join(" "), ni: +(r.o["-n"] || 10) }; return O("");
      case "kill": case "pkill": return O("");
      /* 컨테이너 */
      case "podman": return podman(st, a);
      case "loginctl": if (/^(enable|disable)-linger$/.test(a[0] || "")) { p = a[1] || st.who; if (!st.users[p]) return E("Failed to look up user " + p + ": No such process"); if (a[0][0] === "e") st.podman.linger[p] = 1; else delete st.podman.linger[p]; return O(""); } if (a[0] === "show-user") return O("Linger=" + (st.podman.linger[a[1]] ? "yes" : "no")); if (a[0] && a[0][0] !== "-" && !/^(list-sessions|list-users|list-seats|session-status|user-status|show-session|terminate-user|terminate-session|kill-user|kill-session)$/.test(a[0])) return E("Unknown command verb " + a[0] + "."); return O("");
      case "wget": case "curl": return fetch(st, c, a);
      /* 복구 */
      case "chroot": if (!st.rescue) return E("chroot: 복구 모드에서만 써요"); if (normPath(a[0]) !== "/sysroot") return E("chroot: cannot change root directory to '" + a[0] + "'"); st.chroot = true; return O("");
      case "load_policy": return O("");
      case "fixfiles": if (a[0] === "onboot" || a.indexOf("onboot") >= 0) { st.relabel = 1; return O(""); } return O("");
      case "reboot": if (st.rescue) st.rescue = 2; return O("(재부팅…)");
      case "visudo": if (a[0] === "-c") return O("/etc/sudoers: parsed OK" + Object.keys(st.files).filter(function (f) { return /^\/etc\/sudoers\.d\//.test(f); }).map(function (f) { return "\n" + f + ": " + (sudoOk(st.files[f]) ? "parsed OK" : "syntax error"); }).join("")); r = opts(a, { "-f": 1 }); return { out: "", edit: { file: r.o["-f"] || "/etc/sudoers" } };
      case "vi": case "vim": case "nano": case "vedit": if (!a[0]) return E(c + ": 파일 이름이 필요해요"); return { out: "", edit: { file: normPath(a[a.length - 1]) } };
      case "tee": r = opts(a, { "-a": 0 }); if (stdin == null) return SOFT(); for (i = 0; i < r.rest.length; i++) { var te = r.rest[i] === "/dev/null" ? "" : writeFile(st, normPath(r.rest[i]), stdin === "" ? [] : String(stdin).split("\n"), r.o["-a"]); if (te) return E("tee: " + r.rest[i] + ": " + te); } return O(stdin);
      case "restart": case "true": case ":": return O("");
      case "clear": return O("");
    }
    if (/^mkfs\.(xfs|ext[234]|vfat|fat|msdos|swap)$/.test(c)) { var fa = a.filter(function (x, i) { return x[0] !== "-" && !/^-[nLF]$/.test(a[i - 1] || ""); }); var lb = a.indexOf("-L") >= 0 ? a[a.indexOf("-L") + 1] : a.indexOf("-n") >= 0 ? a[a.indexOf("-n") + 1] : null; var rr = mkfs(st, c.slice(5), fa[fa.length - 1]); if (!rr.err && lb) st.fs[canonDev(st, fa[fa.length - 1])].label = lb; return rr; }
    if (KNOWN.indexOf(" " + c + " ") >= 0 || /^\w+=/.test(c)) return SOFT(/^\w+=/.test(c) ? "연습 터미널에서는 변수를 쓸 수 없어요. 값을 바로 써 주세요." : "연습 터미널에는 " + c + " 명령이 없어요. 다른 방법으로 해 보세요.");
    return E("bash: " + c + ": command not found (연습 터미널이 모르는 명령이에요)");
  }

  function nextUid(st) { var m = 999; for (var u in st.users) if (st.users[u].uid >= 1000 && st.users[u].uid < 60000) m = Math.max(m, st.users[u].uid); return m + 1; }
  function nextGid(st) { var m = 999; for (var g in st.groups) if (st.groups[g].gid >= 1000 && st.groups[g].gid < 60000) m = Math.max(m, st.groups[g].gid); for (var u in st.users) if (st.users[u].uid >= 1000 && st.users[u].uid < 60000) m = Math.max(m, st.users[u].uid); return m + 1; }
  function gidOf(st, g) { return st.groups[g] ? st.groups[g].gid : "?"; }
  function addGroup(U, g) { if (U.groups.indexOf(g) < 0) U.groups.push(g); }

  function useradd(st, a) {
    var r = opts(a, { "-u": 1, "-g": 1, "-G": 1, "-s": 1, "-c": 1, "-d": 1, "-m": 0, "-M": 0, "-e": 1, "-r": 0, "-p": 1, "-N": 0, "-U": 0 });
    var n = r.rest[0]; if (!n || r.rest.length > 1) return E("useradd: 사용자 이름 하나가 필요해요");
    if (st.users[n]) return E("useradd: user '" + n + "' already exists");
    var gl = r.o["-G"] ? r.o["-G"].split(",") : [];
    for (var i = 0; i < gl.length; i++) if (!st.groups[gl[i]]) return E("useradd: group '" + gl[i] + "' does not exist");
    if (r.o["-g"] && !st.groups[r.o["-g"]] && !Object.keys(st.groups).some(function (g) { return String(st.groups[g].gid) === r.o["-g"]; })) return E("useradd: group '" + r.o["-g"] + "' does not exist");
    var uid = r.o["-u"] ? +r.o["-u"] : nextUid(st);
    for (var u in st.users) if (st.users[u].uid === uid) return E("useradd: UID " + uid + " is not unique");
    var pg = r.o["-g"] || n;
    if (!r.o["-g"]) st.groups[n] = { gid: st.groups[n] ? st.groups[n].gid : (Object.keys(st.groups).some(function (g) { return st.groups[g].gid === uid; }) ? nextGid(st) : uid) };
    else if (/^\d+$/.test(pg)) pg = Object.keys(st.groups).filter(function (g) { return String(st.groups[g].gid) === pg; })[0];
    var home = r.o["-d"] || "/home/" + n, sw = shellWarn(st, "useradd", r.o["-s"]);
    if (r.o["-s"] && r.o["-s"][0] !== "/") return E("useradd: invalid shell '" + r.o["-s"] + "'");
    st.users[n] = { uid: uid, gid: pg, groups: gl, shell: r.o["-s"] || "/bin/bash", pw: "", home: home, max: 99999, lock: false, comment: r.o["-c"] || "" };
    if (r.o["-e"] != null) st.users[n].expire = r.o["-e"];
    if (!r.o["-M"]) st.paths[normPath(home)] = { d: 1, o: n, g: pg, m: "700" };
    return O(sw);
  }
  function usermod(st, a) {
    var r = opts(a, { "-u": 1, "-g": 1, "-G": 1, "-a": 0, "-s": 1, "-c": 1, "-d": 1, "-m": 0, "-L": 0, "-U": 0, "-e": 1, "-l": 1, "-aG": 1 });
    var n = r.rest[0], U = st.users[n];
    if (!U) return E("usermod: user '" + n + "' does not exist");
    if (r.o["-aG"]) { r.o["-a"] = true; r.o["-G"] = r.o["-aG"]; }
    if (r.o["-G"] != null) {
      var gl = r.o["-G"] ? r.o["-G"].split(",") : [];
      for (var i = 0; i < gl.length; i++) if (!st.groups[gl[i]]) return E("usermod: group '" + gl[i] + "' does not exist");
      if (r.o["-a"]) gl.forEach(function (g) { addGroup(U, g); }); else U.groups = gl;
    }
    if (r.o["-s"] && r.o["-s"][0] !== "/") return E("usermod: invalid shell '" + r.o["-s"] + "'");
    if (r.o["-s"]) U.shell = r.o["-s"];
    if (r.o["-u"]) U.uid = +r.o["-u"];
    if (r.o["-g"]) { if (!st.groups[r.o["-g"]]) return E("usermod: group '" + r.o["-g"] + "' does not exist"); U.gid = r.o["-g"]; }
    if (r.o["-c"] != null) U.comment = r.o["-c"];
    if (r.o["-d"]) U.home = r.o["-d"];
    if (r.o["-L"]) U.lock = true;
    if (r.o["-U"]) U.lock = false;
    if (r.o["-e"] != null) U.expire = r.o["-e"];
    return O(shellWarn(st, "usermod", r.o["-s"]));
  }
  function passwd(st, a, stdin) {
    var r = opts(a, { "--stdin": 0, "-l": 0, "-u": 0, "-S": 0, "-x": 1, "-n": 1, "-w": 1, "-e": 0, "-d": 0 });
    var n = r.rest[0] || st.who, U = st.users[n];
    if (!U) return E("passwd: Unknown user name '" + n + "'.");
    if (r.o["-S"]) return O(n + " " + (U.lock ? "LK" : U.pw ? "PS" : "NP") + " 2026-12-15 0 " + U.max + " 7 -1");
    if (r.o["-l"]) { U.lock = true; return O("Locking password for user " + n + "."); }
    if (r.o["-u"]) { U.lock = false; return O("Unlocking password for user " + n + "."); }
    if (r.o["-x"]) { U.max = +r.o["-x"]; return O(""); }
    if (r.o["-e"]) { U.mustChange = true; return O(""); }
    if (r.o["-d"]) { U.pw = ""; return O(""); }
    if (r.o["--stdin"]) { var pw = String(stdin || "").split("\n")[0].trim(); if (!pw) return E("passwd: 비밀번호가 비었어요"); if (st.rescue && !st.chroot && n === "root") return E("passwd: Authentication token manipulation error (chroot 먼저)"); if (st.rescue && !st.sysrootRw) return E("passwd: Authentication token manipulation error (읽기 전용)"); U.pw = pw; return O("Changing password for user " + n + ".\npasswd: all authentication tokens updated successfully."); }
    return Object.assign(O("(연습 터미널에서는 비밀번호를 echo 비밀번호 | passwd --stdin " + n + " 로 넣어요)"), INFO);
  }
  function chage(st, a) {
    var r = opts(a, { "-M": 1, "-m": 1, "-W": 1, "-E": 1, "-d": 1, "-l": 0, "-I": 1 });
    var n = r.rest[0], U = st.users[n];
    if (!U) return E("chage: user '" + n + "' does not exist in /etc/passwd");
    var nb = ["-M", "-m", "-W", "-I"].filter(function (k) { return r.o[k] != null && !/^-?\d+$/.test(r.o[k]); })[0]; if (nb) return E("chage: invalid numeric argument '" + r.o[nb] + "'");
    if (r.o["-l"]) return O("Maximum number of days between password change\t\t: " + U.max + "\nAccount expires\t\t\t\t\t\t: " + (U.expire || "never"));
    if (r.o["-M"] != null) U.max = +r.o["-M"];
    if (r.o["-m"] != null) U.min = +r.o["-m"];
    if (r.o["-W"] != null) U.warn = +r.o["-W"];
    if (r.o["-E"] != null) U.expire = r.o["-E"];
    if (r.o["-d"] === "0") U.mustChange = true;
    return O("");
  }
  function chownCmd(st, c, a) {
    var r = opts(a, { "-R": 0, "-v": 0, "-h": 0 });
    if (r.rest.length < 2) return E(c + ": missing operand");
    var spec = r.rest[0], o = null, g = null;
    if (c === "chgrp") g = spec;
    else { var m = /^([^:.]*)(?:[:.](.*))?$/.exec(spec); o = m[1] || null; g = m[2] || null; if (m[2] === "" && o) g = st.users[o] ? st.users[o].gid : null; }
    if (o && !st.users[o]) return E(c + ": invalid user: '" + spec + "'");
    if (g && !st.groups[g]) return E(c + ": invalid group: '" + spec + "'");
    for (var i = 1; i < r.rest.length; i++) {
      var p = normPath(r.rest[i]);
      if (!exists(st, p)) return E(c + ": cannot access '" + p + "': No such file or directory");
      Object.keys(st.paths).forEach(function (q) { if (q === p || (r.o["-R"] && under(q, p))) { if (o) st.paths[q].o = o; if (g) st.paths[q].g = g; } });
      meta(st, p);
      if (o) st.paths[p].o = o; if (g) st.paths[p].g = g;
    }
    return O("");
  }
  function setfacl(st, a) {
    var r = opts(a, { "-m": 1, "-x": 1, "-R": 0, "-b": 0, "-d": 0 });
    var p = normPath(r.rest[0]); if (!p || !exists(st, p)) return E("setfacl: " + (r.rest[0] || "") + ": No such file or directory");
    var M = meta(st, p); M.acl = M.acl || {};
    if (r.o["-b"]) { M.acl = {}; return O(""); }
    var spec = r.o["-m"] || r.o["-x"]; if (!spec) return E("setfacl: -m 또는 -x 가 필요해요");
    var bad = "";
    spec.split(",").forEach(function (s) {
      var m = /^(u|user|g|group|o|other|m|mask):([^:]*)(?::([rwx-]{0,3}|[0-7]))?$/.exec(s); if (!m) { bad = "setfacl: Option -m: Invalid argument near character 1"; return; }
      var t = m[1][0], who = m[2];
      if (t === "u" && who && !st.users[who]) { bad = "setfacl: Option -m: Invalid argument near character 3"; return; }
      if (t === "g" && who && !st.groups[who]) { bad = "setfacl: Option -m: Invalid argument near character 3"; return; }
      var key = (t === "u" ? "user" : t === "g" ? "group" : t === "o" ? "other" : "mask") + ":" + who;
      if (r.o["-x"]) { delete M.acl[key]; return; }
      var pr = m[3] || ""; if (/^[0-7]$/.test(pr)) pr = modeStr("00" + pr).slice(6);
      pr = (pr.indexOf("r") >= 0 ? "r" : "-") + (pr.indexOf("w") >= 0 ? "w" : "-") + (pr.indexOf("x") >= 0 ? "x" : "-");
      if (t === "o") { M.m = M.m.slice(0, M.m.length - 1) + String((pr[0] === "r" ? 4 : 0) + (pr[1] === "w" ? 2 : 0) + (pr[2] === "x" ? 1 : 0)); return; }
      M.acl[key] = pr;
    });
    return bad ? E(bad) : O("");
  }
  function ls(st, a) {
    var r = opts(a, { "-l": 0, "-d": 0, "-Z": 0, "-a": 0, "-h": 0, "-R": 0 });
    var p = normPath(r.rest[0] || cwdOf(st));
    if (!exists(st, p)) return E("ls: cannot access '" + p + "': No such file or directory");
    var all = Object.keys(st.paths).concat(Object.keys(st.files)).filter(function (q, i, arr) { return arr.indexOf(q) === i; });
    /* 이름은 친 그대로(목록 안에서는 파일 이름만), 디렉터리 링크 수는 2 + 하위 디렉터리 수 (v76) */
    function links(q) { return isDir(st, q) ? 2 + all.filter(function (k) { return k !== q && dirOf(k) === q && isDir(st, k); }).length : 1; }
    function row(q, as) { var M = meta(st, q); var nm = typeof as === "string" ? as : q.split("/").pop() || "/"; if (r.o["-Z"] && !r.o["-l"]) return "unconfined_u:object_r:" + (M.ctx || fctxFor(st, q)) + ":s0 " + nm; return (M.d ? "d" : "-") + modeStr(M.m) + (M.acl && Object.keys(M.acl).length ? "+" : ".") + " " + links(q) + " " + M.o + " " + M.g + (r.o["-Z"] ? " unconfined_u:object_r:" + (M.ctx || fctxFor(st, q)) + ":s0" : "") + " 4096 Dec 15 10:00 " + nm; }
    if (isDir(st, p) && !r.o["-d"]) { var kids = all.filter(function (q) { return dirOf(q) === p && q !== p; }).sort(); return O(r.o["-l"] || r.o["-Z"] ? kids.map(function (q) { return row(q); }).join("\n") : kids.map(function (q) { return q.split("/").pop(); }).join("  ")); }
    var names = r.rest.length ? r.rest : ["."], miss = names.filter(function (n) { return !exists(st, normPath(n)); })[0];
    if (miss) return E("ls: cannot access '" + miss + "': No such file or directory");
    return O(names.map(function (n) { return r.o["-l"] || r.o["-Z"] ? row(n === "." ? cwdOf(st) : normPath(n), n) : n; }).join(r.o["-l"] || r.o["-Z"] ? "\n" : "  "));
  }
  function cp(st, a) {
    var r = opts(a, { "-a": 0, "-p": 0, "-r": 0, "-R": 0, "-v": 0, "-f": 0, "--preserve": 0 });
    if (r.rest.length < 2) return E("cp: missing destination file operand");
    var dst = normPath(r.rest[r.rest.length - 1]), keep = !!(r.o["-a"] || r.o["-p"] || r.o["--preserve"] || a.some(function (x) { return /^--preserve/.test(x); }));
    for (var i = 0; i < r.rest.length - 1; i++) {
      var s = normPath(r.rest[i]); if (!exists(st, s)) return E("cp: cannot stat '" + s + "': No such file or directory");
      var t = isDir(st, dst) ? dst + "/" + s.split("/").pop() : dst;
      if (!isDir(st, dirOf(t))) return E("cp: cannot create regular file '" + t + "': No such file or directory");
      var M = meta(st, s);
      st.files[t] = (st.files[s] || []).slice();
      st.paths[t] = keep ? Object.assign({}, M) : { d: M.d, o: st.who, g: st.users[st.who] ? st.users[st.who].gid : "root", m: M.m };
      st.paths[t].from = s; st.paths[t].keep = keep;
    }
    return O("");
  }
  function grepLines(st, a, src) {
    var r = opts(a, { "-i": 0, "-v": 0, "-E": 0, "-n": 0, "-c": 0, "-w": 0, "-e": 1, "-o": 0 });
    var pat = r.o["-e"] != null ? r.o["-e"] : r.rest.shift();
    if (pat == null) return { err: "grep: 찾을 글자가 필요해요" };
    var lines = src;
    if (r.rest.length) { var f = normPath(r.rest[0]); if (!st.files[f]) return { err: "grep: " + f + ": No such file or directory" }; lines = st.files[f]; }
    if (!lines) return { err: "grep: 파일 이름이 필요해요" };
    var re; try { re = new RegExp(r.o["-E"] ? pat : pat.replace(/\\\|/g, "|").replace(/\\([(){}+?])/g, "$1"), r.o["-i"] ? "i" : ""); } catch (e) { return { err: "grep: 패턴이 잘못됐어요" }; }
    if (r.o["-w"]) re = new RegExp("\\b(?:" + re.source + ")\\b", re.flags);
    var out = lines.filter(function (l) { return re.test(l) !== !!r.o["-v"]; });
    if (r.o["-c"]) out = [String(out.length)];
    return { lines: out };
  }
  function grep(st, a, stdin) { var g = grepLines(st, a, stdin != null ? stdin.split("\n") : null); return g.err ? E(g.err) : O(g.lines.join("\n")); }
  /* sed 정규식(BRE, -E 면 ERE) → JS 정규식. BRE 는 \( \) \{ \} \+ \? \| 가 특수 글자이고 그냥 ( ) { } + ? | 는 글자 (v70) */
  function sedRe(p, ere, d) {
    var o = "";
    for (var i = 0; i < p.length; i++) {
      var c = p[i];
      if (c === "[") { var e = p.indexOf("]", i + (p[i + 1] === "^" ? 3 : 2)); if (e < 0) return null; o += p.slice(i, e + 1).replace(/\\(?![\]\\])/g, "\\\\").replace(/\[:(\w+):\]/g, function (m, k) { return { space: "\\s", digit: "0-9", alpha: "A-Za-z", alnum: "A-Za-z0-9", upper: "A-Z", lower: "a-z" }[k] || m; }); i = e; continue; }
      if (c === "\\") {
        var n = p[++i]; if (n == null) return null;
        if (n === d && !/[\w.*^$]/.test(n)) o += /[\/#,:@!%=&~;"' -]/.test(n) ? (n === "/" ? "\\/" : n) : "\\" + n;   /* 구분 글자를 이스케이프: 그 글자 그대로 (s/a\/b/c/) */
        else if (n === "<" || n === ">") o += "\\b";
        else if (!ere && /[(){}+?|]/.test(n)) o += n;
        else o += /[wWsSbB1-9.*^$\[\]\\(){}+?|\/]/.test(n) ? "\\" + n : n;
      } else o += !ere && /[(){}+?|]/.test(c) ? "\\" + c : c;
    }
    return o;
  }
  /* 바꿀 말: \1 → 묶음, & → 찾은 것, \& \/ → 글자 그대로 */
  function sedTo(p) {
    var o = [];
    for (var i = 0; i < p.length; i++) {
      if (p[i] === "\\" && i + 1 < p.length) { var n = p[++i]; o.push(/\d/.test(n) ? +n : n === "n" ? "\n" : n === "t" ? "\t" : n); }
      else o.push(p[i] === "&" ? 0 : p[i]);
    }
    return function () { var g = arguments; return o.map(function (x) { return typeof x === "number" ? g[x] || "" : x; }).join(""); };
  }
  /* 식 하나: [주소]s/찾기/바꾸기/깃발 또는 [주소]d. 주소 = 줄 번호, $, /패턴/ */
  function sedParse(x, ere) {
    var i = 0, ad = null, m; x = x.trim();
    function upto(d) { var s = ""; for (; i < x.length; i++) { if (x[i] === "\\" && i + 1 < x.length) { s += x[i] + x[++i]; continue; } if (x[i] === d) { i++; return s; } s += x[i]; } return null; }
    if ((m = /^(\d+|\$)/.exec(x))) { ad = m[1]; i = m[1].length; }
    else if (x[0] === "/") { i = 1; var ap = upto("/"), as = ap == null ? null : sedRe(ap, ere, "/"); if (as == null) return { e: "unterminated address regex" }; try { ad = new RegExp(as); } catch (e) { return { e: "잘못된 정규식" }; } }
    while (x[i] === " ") i++;
    var c = x[i++];
    if (c === "d" && i >= x.length) return { d: 1, ad: ad };
    if (c !== "s") return /[aicypnq]/.test(c || "") ? { soft: 1 } : { e: "unknown command" };
    var d = x[i++]; if (!d) return { e: "unterminated `s' command" };
    var a = upto(d), b = a == null ? null : upto(d); if (b == null) return { e: "unterminated `s' command" };
    var fl = x.slice(i).trim(); if (!/^[giIp\d]*$/.test(fl)) return { e: "unknown option to `s'" };
    var src = sedRe(a, ere, d), re; if (src == null) return { e: "잘못된 정규식" };
    try { re = new RegExp(src, (/g/.test(fl) ? "g" : "") + (/i/i.test(fl) ? "i" : "")); } catch (e2) { return { e: "잘못된 정규식" }; }
    return { re: re, to: sedTo(b), ad: ad };
  }
  function sed(st, a) {
    a = a.map(function (x) { return /^-i\.\w+$/.test(x) ? "-i" : x; });   /* -i.bak */
    var ere = a.some(function (x) { return x === "-E" || x === "-r"; }); a = a.filter(function (x) { return x !== "-E" && x !== "-r"; });
    var r = opts(a, { "-i": 0, "-e": 1 }); var expr = r.o["-e"] || r.rest.shift(), f = normPath(r.rest[0]);
    if (!st.files[f]) return E("sed: can't read " + f + ": No such file or directory");
    var out = st.files[f].slice(), cs = [], cm = sedParse(expr || "", ere);
    if (cm.e && /;/.test(expr || "")) { cs = String(expr).split(";").filter(function (x) { return x.trim(); }).map(function (x) { return sedParse(x, ere); }); if (cs.some(function (x) { return x.e || x.soft; })) cs = []; }   /* 's/a/b/;s/c/d/' */
    if (!cs.length) { if (cm.soft) return SOFT("이 sed 명령(추가·삽입·출력)은 연습 터미널이 아직 몰라요. s/찾기/바꾸기/ 나 vi 로 해 보세요."); if (cm.e) return E("sed: -e expression #1: " + cm.e); cs = [cm]; }
    cs.forEach(function (k) {
      var N = out.length, hit = function (l, i) { return k.ad == null || (k.ad === "$" ? i === N - 1 : typeof k.ad === "string" ? i === +k.ad - 1 : k.ad.test(l)); };
      out = k.d ? out.filter(function (l, i) { return !hit(l, i); }) : out.map(function (l, i) { return hit(l, i) ? l.replace(k.re, k.to) : l; });
    });
    if (r.o["-i"] && out.join("\n") === st.files[f].join("\n")) return O("");   /* 찾는 글자가 없으면 파일은 그대로 (v72) */
    if (r.o["-i"]) { writeFile(st, f, out); return O(""); }
    return O(out.join("\n"));
  }
  function find(st, a) {
    var base = [], i = 0;
    while (i < a.length && a[i][0] !== "-") base.push(absPath(st, a[i++]));
    if (!base.length) base = ["/"];
    var tests = [], exec = null, bad = "";
    for (; i < a.length; i++) {
      var t = a[i], v = a[i + 1];
      if (t === "-exec") { var j = a.indexOf(";", i); if (j < 0) j = a.indexOf("+", i); if (j < 0) { bad = "find: missing argument to `-exec'"; break; } exec = a.slice(i + 1, j); i = j; continue; }
      if (/^-(user|group|name|iname|size|perm|type|mtime|mmin|uid)$/.test(t)) {
        if (v == null) { bad = "find: missing argument to `" + t + "'"; break; }
        if (/^-(user|group)$/.test(t) && !/^\d+$/.test(v) && !(t === "-user" ? st.users : st.groups)[v] && !Object.keys(st.paths).some(function (q) { return st.paths[q][t === "-user" ? "o" : "g"] === v; })) { bad = "find: '" + v + "' is not the name of " + (t === "-user" ? "a known user" : "an existing group"); break; }
        if (t === "-type" && !/^[bcdpfls]$/.test(v)) { bad = "find: Unknown argument to -type: " + v; break; }
        tests.push([t, v]); i++; continue;
      }
      if (t === "-print" || t === "-ls") continue;
      if (t === "-o" || t === "-a" || t === "!" || t === "-not") continue;
      bad = "find: unknown predicate `" + t + "'"; break;
    }
    if (bad) return E(bad);
    var all = Object.keys(st.paths).filter(function (p) { return base.some(function (b) { return under(p, b); }); }).filter(function (p) { return !/^\/(proc|sys)/.test(p); });
    var hits = all.filter(function (p) {
      var M = st.paths[p];
      return tests.every(function (x) {
        var k = x[0], v2 = x[1];
        if (k === "-user") return M.o === v2 || (st.users[M.o] && String(st.users[M.o].uid) === v2);
        if (k === "-uid") return st.users[M.o] && String(st.users[M.o].uid) === v2;
        if (k === "-group") return M.g === v2;
        if (k === "-type") return v2 === "d" ? !!M.d : v2 === "f" ? !M.d : false;
        if (k === "-name" || k === "-iname") { var re = new RegExp("^" + v2.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", k === "-iname" ? "i" : ""); return re.test(p.split("/").pop()); }
        if (k === "-size") { var sm = /^([+-]?)(\d+)([kMG]?)$/.exec(v2); if (!sm) return false; var want = +sm[2] * (sm[3] === "G" ? 1048576 : sm[3] === "M" ? 1024 : sm[3] === "k" ? 1 : 0.5), sz = M.kb || 4; return sm[1] === "+" ? sz > want : sm[1] === "-" ? sz < want : Math.ceil(sz / (sm[3] === "M" ? 1024 : sm[3] === "G" ? 1048576 : 1)) === +sm[2]; }
        if (k === "-perm") { var pm = /^([-/]?)([0-7]{3,4})$/.exec(v2); if (!pm) return false; var want2 = parseInt(pm[2], 8), have = parseInt(M.m, 8); return pm[1] === "-" ? (have & want2) === want2 : pm[1] === "/" ? (have & want2) !== 0 : have === want2; }
        if (k === "-mtime" || k === "-mmin") return true;
        return true;
      });
    });
    if (exec) {
      var bin = exec[0];
      for (var h = 0; h < hits.length; h++) {
        if (st.paths[hits[h]].d && bin === "cp" && exec.indexOf("-r") < 0 && exec.indexOf("-a") < 0 && exec.indexOf("-R") < 0) continue;
        var res = cmdRun(st, exec.map(function (x) { return x === "{}" ? hits[h] : x; }), null);
        if (res.err) return E(res.out);
      }
      return O("");
    }
    return O(hits.join("\n"));
  }
  function tar(st, a) {
    var flags = "", rest = [], file = null, dir = null;
    for (var i = 0; i < a.length; i++) {
      var x = a[i];
      if (i === 0 && /^[a-zA-Z]+$/.test(x) && /[ctx]/.test(x)) x = "-" + x;
      if (x === "-C" || x === "--directory") { dir = a[++i]; continue; }
      if (x === "-f" || x === "--file") { file = a[++i]; continue; }
      if (/^--(gzip|bzip2|xz)$/.test(x)) { flags += x === "--gzip" ? "z" : x === "--bzip2" ? "j" : "J"; continue; }
      if (/^--(create|extract|list)$/.test(x)) { flags += x[2]; continue; }
      if (/^-[a-zA-Z]+$/.test(x)) { var s = x.slice(1); if (s.indexOf("f") >= 0) { var fi = s.indexOf("f"); flags += s.slice(0, fi) + s.slice(fi + 1); if (fi === s.length - 1) file = a[++i]; else { file = s.slice(fi + 1); flags = flags.replace(file, ""); } } else flags += s; continue; }
      rest.push(x);
    }
    if (!file) return E("tar: 파일 이름(-f)이 필요해요");
    file = absPath(st, file);
    var comp = /z/.test(flags) ? "gzip" : /j/.test(flags) ? "bzip2" : /J/.test(flags) ? "xz" : "none";
    function inDir(x) { return absPath(st, x[0] === "/" || !dir ? x : absPath(st, dir) + "/" + x); }   /* -C 폴더 기준 */
    if (/c/.test(flags)) {
      if (!rest.length) return E("tar: Cowardly refusing to create an empty archive");
      for (var k = 0; k < rest.length; k++) if (!exists(st, inDir(rest[k]))) return E("tar: " + rest[k] + ": Cannot stat: No such file or directory");
      st.files[file] = ["(tar " + comp + ")"]; st.paths[file] = { d: 0, o: st.who, g: st.who === "root" ? "root" : st.who, m: "644", tar: { comp: comp, src: rest.map(inDir) } };
      return O(/v/.test(flags) ? rest.join("\n") : "");
    }
    var T = st.paths[file] && st.paths[file].tar;
    if (!T) return E("tar: " + file + ": Cannot open: No such file or directory");
    if (comp !== "none" && comp !== T.comp) return E("tar: 압축 형식이 달라요 (This does not look like a tar archive)");
    if (/t/.test(flags)) return O(T.src.map(function (s2) { return s2.slice(1) + "/"; }).join("\n"));
    if (/x/.test(flags)) {
      var to = absPath(st, dir || ".");
      if (!isDir(st, to)) return E("tar: " + to + ": Cannot open: No such file or directory");
      T.src.forEach(function (s3) { var t2 = normPath(to + "/" + s3.slice(1)); st.paths[t2] = { d: 1, o: "root", g: "root", m: "755", from: s3 }; });
      st.extracted = st.extracted || {}; st.extracted[to] = T.src.slice();
      return O("");
    }
    return E("tar: c, x, t 중 하나가 필요해요");
  }

  /* 표 모양 출력: 칸 너비를 내용에 맞춤 (이름이 잘리지 않게, v72). right = 오른쪽 맞춤 칸 번호 */
  function table(rows, right) {
    var w = []; rows.forEach(function (r) { r.forEach(function (c, i) { w[i] = Math.max(w[i] || 0, String(c).length); }); });
    return rows.map(function (r) { return r.map(function (c, i) { c = String(c); return (right || []).indexOf(i) >= 0 ? c.padStart(w[i]) : c.padEnd(w[i]); }).join(" ").replace(/\s+$/, ""); }).join("\n");
  }
  function mapper(st, d) { return st.lv[d] ? "/dev/mapper/" + d.split("/")[2].replace(/-/g, "--") + "-" + d.split("/")[3].replace(/-/g, "--") : d; }
  /* 장치 나무: { dev, name, size, type, kids } */
  function devTree(st) {
    function lvs(dv) { var vg = st.pv[dv]; return vg ? Object.keys(st.lv).filter(function (l) { return l.split("/")[2] === vg; }).map(function (l) { return { dev: l, name: mapper(st, l).slice(12), size: st.lv[l].size, type: "lvm", kids: [] }; }) : []; }
    return Object.keys(st.disks).map(function (d) {
      return { dev: "/dev/" + d, name: d, size: st.disks[d].size, type: "disk", kids: st.disks[d].parts.map(function (p) { var dv = "/dev/" + d + p.n; return { dev: dv, name: d + p.n, size: p.size, type: "part", kids: lvs(dv) }; }).concat(lvs("/dev/" + d)) };
    });
  }
  function lsblk(st, a) {
    var r = opts(a || [], { "-f": 0, "--fs": 0, "-p": 0, "-o": 1, "--output": 1, "-a": 0, "-l": 0, "-n": 0, "-i": 0 }), fs = r.o["-f"] || r.o["--fs"], cols = r.o["-o"] || r.o["--output"];
    cols = cols ? cols.toUpperCase().split(",") : fs ? ["NAME", "FSTYPE", "LABEL", "UUID", "MOUNTPOINTS"] : ["NAME", "SIZE", "TYPE", "MOUNTPOINTS"];
    var no = cols.filter(function (c) { return !/^(NAME|SIZE|TYPE|FSTYPE|LABEL|UUID|MOUNTPOINTS?)$/.test(c); })[0]; if (no) return E("lsblk: unknown column: " + no);
    var tree = devTree(st), pick = [];
    for (var i = 0; i < r.rest.length; i++) {
      var want = canonDev(st, r.rest[i]), hit = null;
      (function go(l) { l.forEach(function (n) { if (!hit && n.dev === want) hit = n; go(n.kids); }); })(tree);
      if (!hit) return E("lsblk: " + r.rest[i] + ": not a block device");
      pick.push(hit);
    }
    var rows = r.o["-n"] ? [] : [cols];
    (function out(l, pre, top) {
      l.forEach(function (n, k) {
        var last = k === l.length - 1, f = st.fs[n.dev] || {};
        var v = { NAME: (top ? "" : pre + (last ? "└─" : "├─")) + (r.o["-p"] ? mapper(st, n.dev) : n.name), SIZE: fmt(n.size), TYPE: n.type, FSTYPE: st.pv[n.dev] != null ? "LVM2_member" : f.type || "", LABEL: f.label || "", UUID: f.type ? uuidOf(n.dev) : "" };
        v.MOUNTPOINTS = v.MOUNTPOINT = mountOf(st, n.dev) || (st.swaps[n.dev] ? "[SWAP]" : "");
        rows.push(cols.map(function (c) { return v[c]; }));
        out(n.kids, top ? "" : pre + (last ? "  " : "│ "), false);
      });
    })(pick.length ? pick : tree, "", true);
    return O(table(rows, [cols.indexOf("SIZE")]));
  }
  /* df [-h] [-T] [경로…] · findmnt [경로]: 경로를 주면 그 경로가 들어 있는 파일 시스템만 (v72) */
  function holder(st, x) {
    var dv = canonDev(st, x), m = mountOf(st, dv); if (m) return m;
    if (devSize(st, dv) >= 0) return "/dev";
    var q = normPath(x); if (!exists(st, q) && !st.mounts[q]) return null;
    while (!st.mounts[q]) { if (q === "/") return "/"; q = dirOf(q); }
    return q;
  }
  function df(st, a) {
    var r = opts(a, { "-h": 0, "-H": 0, "-T": 0, "-t": 1, "-k": 0, "-m": 0, "-a": 0, "-i": 0, "--print-type": 0, "--human-readable": 0 }), ty = r.o["-T"] || r.o["--print-type"], bad = [], list = Object.keys(st.mounts);
    if (r.rest.length) list = r.rest.map(function (x) { var m = holder(st, x); if (!m) bad.push("df: " + x + ": No such file or directory"); return m; }).filter(function (m, i, l) { return m && l.indexOf(m) === i; });
    var rows = list.map(function (d) { var dv = st.mounts[d], f = st.fs[dv] || {}; if (d === "/dev" && !dv) return ["devtmpfs"].concat(ty ? ["devtmpfs"] : [], ["4M", d]); return [mapper(st, dv)].concat(ty ? [f.type || "nfs4"] : [], [f.size ? fmt(f.size) : "-", d]); });
    if (r.o["-t"]) rows = rows.filter(function (x, i) { return (st.fs[st.mounts[list[i]]] || {}).type === r.o["-t"]; });
    var out = bad.concat(rows.length ? [table([["Filesystem"].concat(ty ? ["Type"] : [], ["Size", "Mounted on"])].concat(rows), [ty ? 2 : 1])] : []).join("\n");
    return bad.length ? E(out) : O(out);
  }
  function findmnt(st, a) {
    var r = opts(a, { "-t": 1, "-n": 0, "-l": 0, "-o": 1 }), list = Object.keys(st.mounts);
    if (r.rest.length) list = list.filter(function (d) { return d === normPath(r.rest[0]) || st.mounts[d] === canonDev(st, r.rest[0]); });
    if (r.o["-t"]) list = list.filter(function (d) { return (st.fs[st.mounts[d]] || {}).type === r.o["-t"]; });
    return list.length ? O(table([["TARGET", "SOURCE", "FSTYPE"]].concat(list.map(function (d) { return [d, mapper(st, st.mounts[d]), (st.fs[st.mounts[d]] || {}).type || "nfs4"]; })))) : E("");
  }
  /* 파티션 표 종류: 새 빈 디스크에는 아직 없음 (v72) */
  function labelOf(D) { return D.label || (D.parts.length ? "gpt" : ""); }
  function fdiskList(st, dev) {
    var ds = Object.keys(st.disks).filter(function (d) { return !dev || "/dev/" + d === dev; });
    if (!ds.length) return E("fdisk: cannot open " + dev + ": No such file or directory");
    return O(ds.map(function (d) { var D = st.disks[d], lb = labelOf(D); return "Disk /dev/" + d + ": " + fmt(D.size) + (lb ? "\nDisklabel type: " + (lb === "msdos" ? "dos" : lb) : "") + (D.parts.length ? "\n" + table([["Device", "Size"]].concat(D.parts.map(function (p) { return ["/dev/" + d + p.n, fmt(p.size)]; })), [1]) : ""); }).join("\n\n"));
  }
  /* vgs·pvs·lvs */
  function vgTot(st, v) { var V = st.vg[v]; return V.pvs.reduce(function (s, q) { return s + Math.floor((devSize(st, q) - 1) / V.pe) * V.pe; }, 0); }
  function vgList(st, c, a) {
    var w = a.filter(function (x) { return x[0] !== "-"; }).map(function (x) { return canonDev(st, x).replace(/^\/dev\/([^\/]+\/)/, c === "lvs" ? "$1" : "/dev/$1"); }), rows;
    if (c === "vgs") rows = Object.keys(st.vg).filter(function (v) { return !w.length || w.indexOf(v) >= 0; }).map(function (v) { return ["", v, st.vg[v].pvs.length, Object.keys(st.lv).filter(function (l) { return l.split("/")[2] === v; }).length, "wz--n-", fmt(vgTot(st, v)), vgFree(st, v) ? fmt(vgFree(st, v)) : "0"]; });
    else if (c === "pvs") rows = Object.keys(st.pv).filter(function (q) { return !w.length || w.indexOf(q) >= 0; }).map(function (q) { return ["", q, st.pv[q] || "", "lvm2", fmt(devSize(st, q))]; });
    else rows = Object.keys(st.lv).filter(function (l) { var s = l.split("/"); return !w.length || w.indexOf(s[2]) >= 0 || w.indexOf(s[2] + "/" + s[3]) >= 0; }).map(function (l) { var s = l.split("/"); return ["", s[3], s[2], fmt(st.lv[l].size)]; });
    if (w.length && !rows.length) return E("  " + (c === "pvs" ? "Failed to find physical volume" : "Volume group") + " \"" + w[0] + "\"" + (c === "pvs" ? "." : " not found"));
    return O(table([c === "vgs" ? ["", "VG", "#PV", "#LV", "Attr", "VSize", "VFree"] : c === "pvs" ? ["", "PV", "VG", "Fmt", "PSize"] : ["", "LV", "VG", "LSize"]].concat(rows), c === "vgs" ? [2, 3, 5, 6] : c === "pvs" ? [4] : [3]));
  }
  /* 꼭 있어야 하는 /etc/fstab 줄(/, /boot, 스왑)이 바뀌거나 사라졌는지 (v72): 실제 서버라면 부팅이 깨짐 */
  var BASEFS = null;
  function hurtFstab(st) {
    if (!BASEFS) { var f0 = fresh(); BASEFS = fstab(f0); }
    var now = fstab(st);
    return BASEFS.filter(function (b) { return now.filter(function (f) { return f.cdev === b.cdev && f.dir === b.dir && f.type === b.type && f.opts === b.opts; }).length !== 1 || (b.dir !== "none" && now.some(function (f) { return f.dir === b.dir && f.cdev !== b.cdev; })); });
  }
  /* fdisk/gdisk: 문제에서 정한 크기(pend)로 파티션 하나 (대화형 입력은 연습 터미널에서 줄여요) */
  function part(st, dev, size, label) {
    var m = /^\/dev\/([a-z]+)$/.exec(dev || "");
    if (!m || !st.disks[m[1]]) return E("fdisk: cannot open " + (dev || "") + ": No such file or directory");
    var D = st.disks[m[1]], q = st.pend[m[1]] || [];
    var sz = size || (q.length ? q.shift() : Math.min(1024, diskFree(st, m[1])));
    if (sz > diskFree(st, m[1])) return E("Value out of range. (디스크 남은 공간 " + fmt(diskFree(st, m[1])) + ")");
    var n = D.parts.length ? D.parts[D.parts.length - 1].n + 1 : 1;
    if (!labelOf(D)) D.label = label || "gpt";
    D.parts.push({ n: n, size: sz });
    return O("(n → 크기 +" + fmt(sz) + " → w)\nCreated a new partition " + n + " of size " + fmt(sz) + ".\nThe partition table has been altered.");
  }
  /* parted -s 장치 명령… : 한 줄에 여러 명령을 이어 써도 차례로 (mklabel gpt mkpart …, v71) */
  function parted(st, a) {
    var r = a.filter(function (x) { return x !== "-s" && x !== "--script"; });
    for (var q = 0; q < r.length; q++) if (r[q] === "-a" || r[q] === "--align") { r.splice(q, 2); q--; }
    var m = /^\/dev\/([a-z]+)$/.exec(r[0] || ""), dk = m && m[1], D = dk && st.disks[dk], made = false, out = [];
    if (r[0] === "-l" || r[0] === "--list") return fdiskList(st);
    if (!D) return E("Error: Could not stat device " + (r[0] || "") + " - No such file or directory.");
    if (r.length < 2) return SOFT("대화형 parted 는 연습 터미널에 없어요. parted -s /dev/" + dk + " mkpart … 처럼 한 줄로 써 주세요.");
    function used(p) { var d = "/dev/" + dk + p.n; return st.pv[d] || mountOf(st, d) || st.swaps[d]; }
    function pos(v) { return /%$/.test(v) ? D.size * parseFloat(v) / 100 : mib(String(v).replace(/([kMGT])(iB|B)$/i, "$1").replace(/^([\d.]+)$/, "$1M")); }
    function drop(p) { var d = "/dev/" + dk + p.n; delete st.fs[d]; delete st.pv[d]; D.parts = D.parts.filter(function (x) { return x !== p; }); }
    for (var i = 1; i < r.length; i++) {
      var c = r[i];
      if (c === "mklabel" || c === "mktable") {
        if (!/^(gpt|msdos)$/.test(r[++i] || "")) return E("parted: invalid token: " + (r[i] || "") + "\nError: Expecting a disk label type.");
        if (D.parts.some(used) || st.pv["/dev/" + dk] || mountOf(st, "/dev/" + dk)) return E("Error: Partition(s) on /dev/" + dk + " are being used.");
        D.parts.slice().forEach(drop); D.label = r[i]; made = true;
      } else if (c === "mkpart") {
        if (!labelOf(D)) return SOFT("/dev/" + dk + ": unrecognised disk label. 새 디스크에는 파티션 표가 없어요. parted -s /dev/" + dk + " mklabel gpt 를 먼저 하세요.");
        var w = [];
        while (i + 1 < r.length && w.length < 5) { w.push(r[++i]); if (w.filter(function (x) { return /^[\d.]+/.test(x); }).length === 2) break; }
        var nums = w.filter(function (x) { return /^[\d.]+/.test(x); });
        if (nums.length < 2) return E("Error: 시작과 끝 위치가 필요해요");
        var s = pos(nums[0]), e = pos(nums[1]);
        if (!(e > s)) return E("Error: 끝 위치가 시작보다 커야 해요");
        if (/%$/.test(nums[1]) || e > D.size - 1) { if (e > D.size) return E("Error: The location " + nums[1] + " is outside of the device /dev/" + dk + "."); e = Math.min(e, s + diskFree(st, dk)); }
        if (st.pend[dk] && st.pend[dk].length) st.pend[dk].shift();
        var p = part(st, r[0], Math.round(e - s)); if (p.err) return E("Error: Unable to satisfy all constraints on the partition.");
        made = true;
      } else if (c === "rm") {
        var n = +r[++i], P = D.parts.filter(function (x) { return x.n === n; })[0];
        if (!P) return E("Error: Partition doesn't exist.");
        if (used(P)) return E("Error: Partition /dev/" + dk + n + " is being used.");
        drop(P); made = true;
      } else if (c === "set") i += 3;
      else if (c === "name") i += 2;
      else if (c === "unit") i += 1;
      else if (c === "print") {
        var at = 1;
        if (!labelOf(D)) { out.push("Error: /dev/" + dk + ": unrecognised disk label\nDisk /dev/" + dk + ": " + D.size + "MiB\nPartition Table: unknown"); continue; }
        out.push("Disk /dev/" + dk + ": " + D.size + "MiB\nPartition Table: " + labelOf(D) + "\n\nNumber  Start    End      Size");
        D.parts.forEach(function (x) { out.push((" " + x.n + "       ").slice(0, 8) + (at + "MiB        ").slice(0, 9) + ((at + x.size) + "MiB        ").slice(0, 9) + x.size + "MiB"); at += x.size; });
      } else return E("parted: invalid token: " + c);
    }
    if (made) out.push("Information: You may need to update /etc/fstab.");
    return O(out.join("\n"));
  }
  function mkfs(st, type, dev) {
    type = String(type || "").replace(/^mkfs\./, "").replace(/^(fat|msdos)$/, "vfat");
    if (!/^(xfs|ext4|ext3|ext2|vfat|swap)$/.test(type)) return E("mkfs: failed to execute mkfs." + type + ": No such file or directory");
    var d = canonDev(st, dev);
    if (!dev) return E("mkfs: 장치가 필요해요");
    if (devSize(st, d) < 0) return E("mkfs." + type + ": " + dev + ": No such file or directory");
    if (st.pv[d] != null) return E("mkfs." + type + ": " + dev + " 는 LVM 물리 볼륨이에요");
    if (mountOf(st, d)) return E(dev + " is mounted; will not make a filesystem here!");
    st.fs[d] = { type: type, size: devSize(st, d) };
    return O(type === "swap" ? "Setting up swapspace version 1, size = " + fmt(devSize(st, d)) + "\nno label, UUID=" + uuidOf(d) : "");
  }
  function lvcreate(st, a) {
    var r = opts(a, { "-L": 1, "-l": 1, "-n": 1, "--size": 1, "--extents": 1, "--name": 1, "-y": 0 });
    var vg = r.rest[0], name = r.o["-n"] || r.o["--name"];
    if (!vg || !st.vg[vg]) return E("  Volume group \"" + (vg || "") + "\" not found");
    if (!name) return E("  이름(-n)이 필요해요");
    var p = "/dev/" + vg + "/" + name; if (st.lv[p]) return E("  Logical Volume \"" + name + "\" already exists in volume group \"" + vg + "\"");
    var V = st.vg[vg], size;
    if (r.o["-l"] || r.o["--extents"]) { var ex = r.o["-l"] || r.o["--extents"]; if (/%FREE$/i.test(ex)) size = Math.floor(vgFree(st, vg) * parseInt(ex, 10) / 100 / V.pe) * V.pe; else { if (!/^\d+$/.test(ex)) return E("  Invalid argument for --extents: " + ex); size = +ex * V.pe; } }
    else if (r.o["-L"] || r.o["--size"]) { size = mib(r.o["-L"] || r.o["--size"]); if (!size) return E("  Invalid argument for --size"); size = Math.ceil(size / V.pe) * V.pe; }
    else return E("  크기(-L 또는 -l)가 필요해요");
    if (size > vgFree(st, vg)) return E("  Volume group \"" + vg + "\" has insufficient free space");
    st.lv[p] = { size: size };
    return O("  Logical volume \"" + name + "\" created.");
  }
  function lvextend(st, a) {
    var r = opts(a, { "-L": 1, "-l": 1, "-r": 0, "--resizefs": 0, "--size": 1, "--extents": 1 });
    var p = canonDev(st, r.rest[0]); if (!st.lv[p]) return E("  Failed to find logical volume \"" + (r.rest[0] || "") + "\"");
    var vg = p.split("/")[2], V = st.vg[vg], cur = st.lv[p].size, want;
    var L = r.o["-L"] || r.o["--size"], l = r.o["-l"] || r.o["--extents"];
    if (L) want = /^\+/.test(L) ? cur + mib(L) : mib(L);
    else if (l) want = /^\+/.test(l) ? cur + parseInt(l.slice(1), 10) * V.pe : /%FREE$/i.test(l) ? cur + Math.floor(vgFree(st, vg) * parseInt(l, 10) / 100 / V.pe) * V.pe : parseInt(l, 10) * V.pe;
    else if (r.rest[1]) { var pvSz = devSize(st, r.rest[1]); want = cur + pvSz; }
    else return E("  크기(-L 또는 -l)가 필요해요");
    want = Math.ceil(want / V.pe) * V.pe;
    if (!(want > 0)) return E("  Invalid argument");
    if (want <= cur) return E("  New size given (" + want / V.pe + " extents) not larger than existing size (" + cur / V.pe + " extents)");
    if (want - cur > vgFree(st, vg)) return E("  Insufficient free space: " + (want - cur) / V.pe + " extents needed, but only " + vgFree(st, vg) / V.pe + " available");
    st.lv[p].size = want;
    if ((r.o["-r"] || r.o["--resizefs"]) && st.fs[p]) { if (st.fs[p].type === "xfs" && !mountOf(st, p)) return E("  xfs 는 마운트한 채로만 늘릴 수 있어요"); if (st.fs[p].type !== "swap" && st.fs[p].type !== "vfat") st.fs[p].size = want; }
    return O("  Size of logical volume " + vg + "/" + p.split("/")[3] + " changed to " + fmt(want) + ".");
  }
  function mount(st, a) {
    var r = opts(a, { "-o": 1, "-t": 1, "-a": 0, "-v": 0 });
    if (r.o["-o"] && /remount/.test(r.o["-o"])) { if (st.rescue && normPath(r.rest[0]) === "/sysroot") { if (/rw/.test(r.o["-o"])) st.sysrootRw = true; return O(""); } if (st.rescue && st.chroot && normPath(r.rest[0]) === "/") { if (/rw/.test(r.o["-o"])) st.sysrootRw = true; return O(""); } return O(""); }
    if (r.o["-a"]) {
      var err = [];
      fstab(st).forEach(function (f) {
        if (f.type === "swap" || f.dir === "none") return;
        if (st.mounts[f.dir]) return;
        if (!isDir(st, f.dir)) { err.push("mount: " + f.dir + ": mount point does not exist."); return; }
        var fs2 = st.fs[f.cdev];
        if (!fs2) { err.push("mount: " + f.dir + ": special device " + f.dev + " does not exist."); return; }
        if (!/^(xfs|ext[234]|vfat|auto|nfs4?|iso9660|tmpfs)$/.test(f.type)) { err.push("mount: " + f.dir + ": unknown filesystem type '" + f.type + "'."); return; }
        if (f.type !== fs2.type && !(f.type === "auto")) { err.push("mount: " + f.dir + ": wrong fs type, bad option, bad superblock on " + f.dev + "."); return; }
        st.mounts[f.dir] = f.cdev;
      });
      return err.length ? E(err.join("\n")) : O("");
    }
    if (!r.rest.length) return O(Object.keys(st.mounts).map(function (d) { return st.mounts[d] + " on " + d + " type " + (st.fs[st.mounts[d]] || {}).type; }).join("\n"));
    if (r.rest.length === 1) { var f1 = fstab(st).filter(function (f) { return f.dir === normPath(r.rest[0]) || f.dev === r.rest[0]; })[0]; if (!f1) return E("mount: " + r.rest[0] + ": can't find in /etc/fstab."); r.rest = [f1.dev, f1.dir]; }
    var dev = canonDev(st, r.rest[0]), dir = normPath(r.rest[1]);
    if (!isDir(st, dir)) return E("mount: " + dir + ": mount point does not exist.");
    if (/:/.test(r.rest[0])) { st.mounts[dir] = r.rest[0]; return O(""); }
    if (!st.fs[dev] || st.fs[dev].type === "swap") return E("mount: " + dir + ": wrong fs type, bad option, bad superblock on " + r.rest[0] + ", missing codepage or helper program, or other error.");
    if (r.o["-t"] && r.o["-t"] !== st.fs[dev].type) return E("mount: " + dir + ": wrong fs type");
    st.mounts[dir] = dev;
    return O("");
  }
  function nmcli(st, a) {
    var obj = pfx(a[0], ["general", "networking", "radio", "connection", "device", "agent", "monitor"]), verb = a[1] || "";
    if (!obj) return a[0] && a[0][0] !== "-" ? E("Error: argument '" + a[0] + "' not understood. Try passing --help instead.") : SOFT("nmcli con mod 처럼 할 일을 붙여 써 주세요.");
    if (obj === "device" && (!verb || pfx(verb, ["status", "show"]))) return O("DEVICE  TYPE      STATE      CONNECTION\nens160  ethernet  connected  ens160\nlo      loopback  unmanaged  --");
    if (obj === "connection" && verb) { verb = pfx(verb, ["show", "up", "down", "add", "modify", "clone", "edit", "delete", "monitor", "reload", "load", "import", "export"]); if (!verb) return E("Error: argument '" + a[1] + "' not understood. Try passing --help instead."); if (/^(clone|edit|delete|monitor|load|import|export)$/.test(verb)) return SOFT("연습 터미널은 nmcli con " + verb + " 를 아직 몰라요."); if (verb === "down") return st.nm[a[2]] ? O("Connection '" + a[2] + "' successfully deactivated") : E("Error: '" + (a[2] || "") + "' is not an active connection."); }
    if (/^g/.test(obj) && /^h/.test(verb)) { if (a[2]) { st.host = a[2]; return O(""); } return O(st.host); }
    if (!/^c/.test(obj)) return SOFT("연습 터미널은 nmcli connection 과 general hostname 만 알아요.");
    if (!verb || /^s/.test(verb)) { if (a[2]) { var C = st.nm[a[2]]; if (!C) return E("Error: " + a[2] + " - no such connection profile."); var v = C.cfg || C.up; return O(Object.keys(v).map(function (k) { return (k + ":                    ").slice(0, 24) + (v[k] || "--"); }).join("\n")); } return O("NAME    TYPE      DEVICE\n" + Object.keys(st.nm).map(function (n) { return n + "  ethernet  " + (st.nm[n].dev || "ens160"); }).join("\n")); }
    if (/^m/.test(verb) || /^a/.test(verb)) {
      var name, kv;
      if (/^a/.test(verb)) { var ci = a.indexOf("con-name"); if (ci < 0) return E("Error: con-name 이 필요해요"); name = a[ci + 1]; st.nm[name] = st.nm[name] || { up: { "ipv4.method": "auto", "ipv4.addresses": "", "ipv4.gateway": "", "ipv4.dns": "", "connection.autoconnect": "yes" }, cfg: null, dev: a[a.indexOf("ifname") + 1] }; kv = a.slice(2).filter(function (x, i2, arr) { return !/^(type|con-name|ifname)$/.test(x) && !/^(type|con-name|ifname)$/.test(arr[i2 - 1] + ""); }); }
      else { name = a[2]; kv = a.slice(3); }
      var C2 = st.nm[name]; if (!C2) return E("Error: unknown connection '" + name + "'.");
      var cfg = C2.cfg ? clone(C2.cfg) : clone(C2.up);
      var alias = { ip4: "ipv4.addresses", gw4: "ipv4.gateway", "ipv4.address": "ipv4.addresses", "ipv4.dns-servers": "ipv4.dns", autoconnect: "connection.autoconnect" };
      for (var i = 0; i < kv.length; i += 2) {
        var k = kv[i], val = kv[i + 1], plus = k[0] === "+";
        if (plus) k = k.slice(1);
        k = alias[k] || k;
        if (val == null) return E("Error: value for '" + k + "' is missing.");
        if (!/^(ipv4\.(addresses|gateway|dns|method)|connection\.autoconnect|ipv6\.method)$/.test(k)) return E("Error: invalid property '" + k + "'");
        if (k === "ipv4.method" && !/^(manual|auto|disabled)$/.test(val)) return E("Error: failed to modify ipv4.method: '" + val + "' not among [auto, manual, ...]");
        if (k === "ipv4.addresses" && !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(val)) return E("Error: failed to modify ipv4.addresses: invalid IP address: " + val);
        cfg[k] = plus && cfg[k] ? cfg[k] + "," + val : val.replace(/\s+/g, ",");
      }
      if (cfg["ipv4.addresses"] && cfg["ipv4.method"] === "auto" && /^a/.test(verb)) cfg["ipv4.method"] = "manual";
      C2.cfg = cfg; return O(/^a/.test(verb) ? "Connection '" + name + "' successfully added." : "");
    }
    if (/^u/.test(verb)) { var C3 = st.nm[a[2]]; if (!C3) return E("Error: unknown connection '" + a[2] + "'."); if (C3.cfg) { if (C3.cfg["ipv4.method"] === "manual" && !C3.cfg["ipv4.addresses"]) return E("Error: Connection activation failed: ipv4.addresses 가 비었어요"); C3.up = C3.cfg; C3.cfg = null; } return O("Connection successfully activated"); }
    if (/^r/.test(verb)) return O("");
    return E("Error: 연습 터미널이 모르는 nmcli 하위 명령");
  }
  function dnf(st, a) {
    var r = opts(a, { "-y": 0, "-q": 0 });
    var v = r.rest[0];
    if (v === "repolist") { var rp = repos(st); return O("repo id                 repo name\n" + Object.keys(rp).filter(function (k) { return rp[k].enabled !== "0"; }).map(function (k) { return (k + "                    ").slice(0, 24) + (rp[k].name || k); }).join("\n")); }
    if (v === "config-manager") { var u = (a.filter(function (x) { return /^--add-repo/.test(x); })[0] || ""); var url = u.indexOf("=") > 0 ? u.slice(u.indexOf("=") + 1) : a[a.indexOf("--add-repo") + 1]; if (!url) return E("dnf config-manager: --add-repo 주소가 필요해요"); var id = url.replace(/^\w+:\/\//, "").replace(/[\/:]/g, "_").replace(/_$/, ""); writeFile(st, "/etc/yum.repos.d/" + id + ".repo", ["[" + id + "]", "name=created by dnf config-manager from " + url, "baseurl=" + url, "enabled=1"]); return O("Adding repo from: " + url); }
    if (v === "clean" || v === "makecache") return O("");
    if (v === "install" || v === "reinstall") {
      var pk = r.rest.slice(1); if (!pk.length) return E("Error: 설치할 패키지 이름이 필요해요");
      if (!reposOk(st)) return E("Error: There are no enabled repositories in \"/etc/yum.repos.d\" (또는 baseurl 이 잘못됐어요).");
      if (pk.some(function (p) { return /^@|[*\/]|\.rpm$/.test(p); })) return SOFT("연습 터미널은 패키지 이름으로만 설치할 수 있어요.");
      var no = pk.filter(function (p) { return !has(PKGS, p) && !has(st.pkgs, p); }); if (no.length) return E(no.map(function (p) { return "No match for argument: " + p; }).join("\n") + "\nError: Unable to find a match: " + no.join(" "));
      pk.forEach(function (p) { st.pkgs[p] = 1; var sv = Object.keys(SVC_PKG).filter(function (s) { return SVC_PKG[s] === p; })[0]; if (sv && !st.svc[sv]) st.svc[sv] = { en: 0, act: 0 }; });
      return O("Installed:\n  " + pk.join(" ") + "\nComplete!");
    }
    if (v === "list" || v === "info" || v === "search") return O(r.rest.slice(1).join(" ") + "  (예시)");
    if (v === "remove") { var gone = r.rest.slice(1).filter(function (p) { return !st.pkgs[p]; }); if (gone.length) return E(gone.map(function (p) { return "No match for argument: " + p; }).join("\n") + "\nNo packages marked for removal."); r.rest.slice(1).forEach(function (p) { st.pkgs[p] = 0; }); return O("Complete!"); }
    if (!v || /^(update|upgrade|check-update|group|groupinstall|grouplist|module|history|provides|whatprovides|autoremove|erase|downgrade|download|repoquery|repoinfo|localinstall|deplist|distro-sync|mark|swap|updateinfo|help|shell|alias)$/.test(v)) return SOFT("연습 터미널은 dnf " + (v || "") + " 를 아직 몰라요.");
    return E("No such command: " + v + ". Please use /usr/bin/dnf --help\nIt could be a DNF plugin command, try: \"dnf install 'dnf-command(" + v + ")'\"");
  }
  function unitName(u) { return String(u || "").replace(/\.service$/, ""); }
  function systemctl(st, a) {
    var r = opts(a, { "--now": 0, "--user": 0, "-l": 0, "--no-pager": 0 }), v = r.rest[0], us = r.rest.slice(1).map(unitName);
    var userMode = !!r.o["--user"];
    if (v && !/^(daemon-reload|daemon-reexec|set-default|get-default|isolate|enable|disable|reenable|start|restart|reload|try-restart|reload-or-restart|stop|mask|unmask|status|is-enabled|is-active|is-failed|list-units|list-unit-files|list-timers|list-sockets|list-dependencies|show|cat|edit|kill|reset-failed|reboot|poweroff|halt|suspend|rescue|emergency|default|preset|help)$/.test(v)) return E("Unknown command verb " + v + ".");
    if (/^list-/.test(v || "") || !v) return O("UNIT                LOAD   ACTIVE\n" + Object.keys(st.svc).filter(function (q) { return st.svc[q] && (v !== "list-timers" || /\.timer$/.test(q)); }).map(function (q) { return ((/\./.test(q) ? q : q + ".service") + "                    ").slice(0, 20) + "loaded " + (st.svc[q].act ? "active" : "inactive"); }).join("\n"));
    if (/^(edit|kill|reset-failed|poweroff|halt|suspend|rescue|emergency|default|preset|help|reenable|daemon-reexec|is-failed|show)$/.test(v)) return SOFT("연습 터미널은 systemctl " + v + " 를 아직 몰라요.");
    if (v === "reboot") return cmdRun(st, ["reboot"]);
    if (v === "daemon-reload") { st.reloaded = (st.tick || 0); return O(""); }
    if (v === "set-default") { if (!/^(multi-user|graphical|rescue|emergency)\.target$/.test(r.rest[1] || "")) return r.rest[1] ? E("Failed to set default target: Unit file " + r.rest[1] + " does not exist.") : E("Too few arguments."); st.target = r.rest[1]; return O("Created symlink /etc/systemd/system/default.target → /usr/lib/systemd/system/" + r.rest[1] + "."); }
    if (v === "get-default") return O(st.target);
    if (v === "isolate") return O("");
    if (!us.length) return E("Too few arguments.");
    if (userMode) {
      var U = userUnits(st), out2 = [], ue = "";
      for (var j = 0; j < us.length; j++) {
        var un = us[j];
        if (!U[un]) {
          var lost = Object.keys(st.files).filter(function (f) { return f.split("/").pop() === un + ".service" && under(f, homeOf(st)); })[0];
          if (lost) return SOFT("Unit " + un + ".service 를 못 찾았어요. " + lost + " 를 ~/.config/systemd/user/ 로 옮겨 주세요.");
          return E(v === "status" ? "Unit " + un + ".service could not be found." : "Failed to " + v + " unit: Unit file " + un + ".service does not exist.");
        }
        if (v === "enable") { U[un].en = 1; if (r.o["--now"]) ue = startUser(st, U, un); }
        else if (/^(start|restart|try-restart|reload-or-restart)$/.test(v)) ue = startUser(st, U, un);
        else if (v === "stop") U[un].act = 0;
        else if (v === "disable") { U[un].en = 0; if (r.o["--now"]) U[un].act = 0; }
        else if (v === "status" || /^is-/.test(v)) out2.push(un + ": " + (U[un].en ? "enabled" : "disabled") + ", " + (U[un].act ? "active" : "inactive"));
        if (ue) return E(ue);
      }
      return O(out2.join("\n"));
    }
    var out = [];
    for (var i = 0; i < us.length; i++) {
      var u = us[i], S = st.svc[u];
      if (!S) return E((v === "status" ? "Unit " : "Failed to " + v + " " ) + u + ".service" + (v === "status" ? " could not be found." : ": Unit " + u + ".service not found."));
      if (v === "enable") { S.en = 1; if (r.o["--now"]) startSvc(st, u); }
      else if (v === "disable") { S.en = 0; if (r.o["--now"]) S.act = 0; }
      else if (v === "start" || v === "restart" || v === "reload" || v === "try-restart" || v === "reload-or-restart") { var e = startSvc(st, u); if (e) return E("Job for " + u + ".service failed because the control process exited with error code.\nSee \"systemctl status " + u + ".service\" and \"journalctl -xeu " + u + ".service\" for details."); }
      else if (v === "stop") S.act = 0;
      else if (v === "mask") { S.en = 0; S.masked = 1; S.act = 0; }
      else if (v === "unmask") S.masked = 0;
      else if (v === "status") out.push((S.act ? "● " : "○ ") + u + ".service\n     Loaded: loaded (/usr/lib/systemd/system/" + u + ".service; " + (S.masked ? "masked" : S.en ? "enabled" : "disabled") + ")\n     Active: " + (S.act ? "active (running)" : S.failed ? "failed (Result: exit-code)" : "inactive (dead)") + (S.failed && st.journal[u] ? "\n" + st.journal[u].split("\n").slice(-2).join("\n") : ""));
      else if (v === "is-enabled") out.push(S.en ? "enabled" : "disabled");
      else if (v === "is-active") out.push(S.act ? "active" : "inactive");
      else return E("Unknown command verb " + v + ".");
      if (S.masked && (v === "start" || v === "enable")) { S.act = 0; S.en = 0; return E("Failed to " + v + " " + u + ".service: Unit " + u + ".service is masked."); }
    }
    return O(out.join("\n"));
  }
  /* 서비스를 켤 때: 설정 검사 (httpd 포트가 SELinux 에 없으면 실패 등) */
  function startSvc(st, u) {
    var S = st.svc[u];
    if (u === "httpd") {
      var ports = (st.files["/etc/httpd/conf/httpd.conf"] || []).filter(function (l) { return /^Listen\s+/.test(l); }).map(function (l) { return l.split(/\s+/)[1].replace(/^.*:/, ""); });
      var bad = ports.filter(function (p) { return st.sel.mode === "Enforcing" && !st.sel.ports[p + "/tcp"]; })[0];
      if (bad) { S.act = 0; S.failed = 1; st.journal.httpd = "httpd: (13)Permission denied: AH00072: make_sock: could not bind to address [::]:" + bad + "\nhttpd: no listening sockets available, shutting down"; return "fail"; }
    }
    if (u === "autofs" && st.autofsBroken) { S.act = 0; S.failed = 1; return "fail"; }
    S.act = 1; S.failed = 0; st.started[u] = st.tick || 0;
    return "";
  }
  function firewall(st, a) {
    var r = opts(a, { "--permanent": 0, "--reload": 0, "--list-all": 0, "--list-services": 0, "--list-ports": 0, "--state": 0, "--runtime-to-permanent": 0 });
    if (!st.svc.firewalld.act) return E("FirewallD is not running");
    if (r.o["--reload"]) { st.fw.rt = clone(st.fw.perm); return O("success"); }
    if (r.o["--runtime-to-permanent"]) { st.fw.perm = clone(st.fw.rt); return O("success"); }
    if (r.o["--state"]) return O("running");
    var fbad = a.filter(function (x) { return !/^--(permanent|reload|complete-reload|state|runtime-to-permanent|list-(all|services|ports|all-zones|rich-rules|sources|interfaces)|(add|remove|query)-(service|port|rich-rule|source|interface|masquerade|forward-port|protocol|icmp-block)|zone|timeout|get-[a-z-]+|set-default-zone|info-[a-z-]+|new-[a-z-]+|delete-[a-z-]+|check-config)(=.*)?$/.test(x); });
    if (fbad.length) return E("usage: see firewall-cmd man page\nfirewall-cmd: error: unrecognized arguments: " + fbad.join(" "));
    var Z = r.o["--permanent"] ? st.fw.perm : st.fw.rt;
    if (r.o["--list-all"]) return O("public (active)\n  services: " + Z.services.join(" ") + "\n  ports: " + Z.ports.join(" "));
    if (r.o["--list-services"]) return O(Z.services.join(" "));
    if (r.o["--list-ports"]) return O(Z.ports.join(" "));
    var did = false, bad = "";
    a.forEach(function (x) {
      var m = /^--(add|remove)-(service|port)=(.+)$/.exec(x); if (!m) return;
      did = true;
      if (m[2] === "port" && !/^\d+(-\d+)?\/(tcp|udp)$/.test(m[3])) { bad = "Error: INVALID_PORT: " + m[3]; return; }
      if (m[2] === "service" && !/^(http|https|ssh|nfs|mountd|rpc-bind|ftp|dns|samba|ntp|cockpit|dhcpv6-client|mysql|postgresql|smtp|smtps|smtp-submission|imap|imaps|pop3|pop3s|telnet|tftp|nfs3|samba-client|ldap|ldaps|kerberos|dhcp|dhcpv6|squid|syslog|snmp|redis|git|vnc-server|rsyncd|high-availability|freeipa-4)$/.test(m[3])) { bad = "Error: INVALID_SERVICE: " + m[3]; return; }
      var list = m[2] === "port" ? Z.ports : Z.services;
      if (m[1] === "add") { if (list.indexOf(m[3]) < 0) list.push(m[3]); } else { var ix = list.indexOf(m[3]); if (ix >= 0) list.splice(ix, 1); }
    });
    if (bad) return E(bad);
    if (a.some(function (x) { return /^--zone=/.test(x) && !/^--zone=public$/.test(x); })) return E("Error: INVALID_ZONE (연습 터미널은 public 만 써요)");
    return did ? O("success") : SOFT("연습 터미널은 이 firewall-cmd 옵션을 아직 몰라요. 값은 --add-service=http 처럼 = 로 붙여 주세요.");
  }
  function semanage(st, a) {
    var obj = a[0], r = opts(a.slice(1), { "-a": 0, "-m": 0, "-d": 0, "-l": 0, "-t": 1, "-p": 1, "-n": 0 });
    if (obj === "port") {
      if (r.o["-l"]) return O(["http_port_t                    tcp      " + Object.keys(st.sel.ports).filter(function (k) { return st.sel.ports[k] === "http_port_t"; }).map(function (k) { return k.split("/")[0]; }).join(", ")].join("\n"));
      var port = r.rest[0], proto = r.o["-p"];
      if (!r.o["-t"] || !proto || !/^\d+$/.test(port || "")) return E("ValueError: 포트, -p 프로토콜, -t 타입이 필요해요");
      if (!/^(tcp|udp|dccp|sctp)$/.test(proto)) return E("semanage port: error: argument -p/--proto: invalid choice: '" + proto + "' (choose from 'tcp', 'udp', 'dccp', 'sctp')");
      if (!r.o["-d"] && !has(PORT_T, r.o["-t"])) return E("ValueError: Type " + r.o["-t"] + " is invalid, must be a port type");
      if (r.o["-a"] && st.sel.ports[port + "/" + proto]) return E("ValueError: Port " + proto + "/" + port + " already defined (이미 있으면 -m 으로 바꿔요)");
      if (r.o["-d"]) { delete st.sel.ports[port + "/" + proto]; return O(""); }
      st.sel.ports[port + "/" + proto] = r.o["-t"]; return O("");
    }
    if (obj === "fcontext") {
      if (r.o["-l"]) return O(st.sel.fctx.map(function (x) { return x.re + "  all files  system_u:object_r:" + x.t + ":s0"; }).join("\n"));
      var re = r.rest[0]; if (!r.o["-t"] || !re) return E("ValueError: -t 타입과 경로 식이 필요해요");
      if (!r.o["-d"] && !has(FILE_T, r.o["-t"])) return E("ValueError: Type " + r.o["-t"] + " is invalid, must be a file or device type");
      st.sel.fctx = st.sel.fctx.filter(function (x) { return x.re !== re; }); if (!r.o["-d"]) st.sel.fctx.push({ re: re, t: r.o["-t"] }); return O("");
    }
    if (obj === "boolean") { var b = r.rest[0]; if (!(b in st.sel.bool)) return E("ValueError: Boolean " + b + " is not defined"); st.sel.bool[b] = a.indexOf("--on") >= 0 || a.indexOf("-1") >= 0 ? 1 : 0; st.sel.boolP = st.sel.boolP || {}; st.sel.boolP[b] = st.sel.bool[b]; return O(""); }
    if (/^(login|user|interface|module|node|permissive|dontaudit|export|import|ibpkey|ibendport)$/.test(obj || "")) return SOFT("연습 터미널은 semanage " + obj + " 를 아직 몰라요.");
    return E("semanage: error: argument subcommand: invalid choice: '" + (obj || "") + "' (choose from 'import', 'export', 'login', 'user', 'port', 'module', 'fcontext', 'boolean', 'permissive')");
  }
  function crontab(st, a, stdin) {
    var r = opts(a, { "-u": 1, "-e": 0, "-l": 0, "-r": 0 }), u = r.o["-u"] || st.who;
    if (!st.users[u]) return E("crontab: user '" + u + "' unknown");
    if (r.o["-l"]) return st.cron[u] && st.cron[u].length ? O(st.cron[u].join("\n")) : E("no crontab for " + u);
    if (r.o["-r"]) { delete st.cron[u]; return O(""); }
    if (r.o["-e"]) return { out: "", edit: { file: "crontab:" + u } };
    if (r.rest[0] === "-" && stdin != null) { st.cron[u] = stdin.split("\n").filter(Boolean); return O(""); }
    return E("crontab: -e, -l, -u 사용자 중에서 써요");
  }
  function imgName(n) { return String(n).replace(/^localhost\//, "").replace(/:latest$/, ""); }
  function unitDir(st) { return homeOf(st) + "/.config/systemd/user"; }
  /* ~/.config/systemd/user 의 파일 → 사용자 서비스 (v74) */
  function userUnits(st) {
    var U = st.podman.units[st.who] = st.podman.units[st.who] || {}, d = unitDir(st);
    Object.keys(st.files).forEach(function (f) { var m = /^(.+)\.service$/.exec(f.split("/").pop()); if (m && dirOf(f) === d && !U[m[1]]) U[m[1]] = { en: 0, act: 0, file: f }; });
    Object.keys(U).forEach(function (n) { if (U[n].file && !st.files[U[n].file]) delete U[n]; });
    return U;
  }
  /* 켤 때: --new 로 만든 유닛은 컨테이너를 새로 만들고, 아니면 있던 컨테이너를 켬 */
  function startUser(st, U, n) {
    var L = (U[n].file && st.files[U[n].file] || []).filter(function (l) { return /^ExecStart=\S*podman /.test(l); })[0], c = L && lex(L.replace(/^ExecStart=\S*podman /, ""));
    if (c) { var r = podman(st, c); if (r.err) return "Job for " + n + ".service failed because the control process exited with error code.\n" + r.out; }
    U[n].act = 1; return "";
  }
  function fetch(st, c, a) {
    var url = a.filter(function (x) { return /^https?:/.test(x); })[0] || "", save = c === "wget", name = "", dir = ".", body = ["FROM registry.lab.example.com/ubi9", "RUN dnf -y install httpd"];
    a.forEach(function (x, i) {
      var m = c === "wget" ? /^-O$|^--output-document$/.test(x) : /^-[a-zA-Z]*o$|^--output$/.test(x), n = c === "wget" ? /^--output-document=(.+)/.exec(x) : /^--output=(.+)/.exec(x);
      if (m || n) { save = true; name = n ? n[1] : a[i + 1] || ""; }
      else if (c === "curl" && /^-[a-zA-Z]*O[a-zA-Z]*$|^--remote-name$/.test(x)) save = true;
      else if (c === "wget" && x === "-P") dir = a[i + 1] || ".";
    });
    if (!url) return E(c === "wget" ? "wget: missing URL" : "curl: no URL specified!");
    if (!save) return O(st.web === url ? body.join("\n") : "Hello");
    if (st.web && url !== st.web) { var hu = url.replace(/^https?:\/\//, "").split("/")[0]; return hu !== st.web.replace(/^https?:\/\//, "").split("/")[0] ? E(c === "wget" ? "wget: unable to resolve host address '" + hu + "'" : "curl: (6) Could not resolve host: " + hu) : E(c === "wget" ? "ERROR 404: Not Found." : "curl: (22) The requested URL returned error: 404"); }
    if (name === "-") return O(body.join("\n"));
    var fn = absPath(st, name || dir + "/" + url.split("/").pop()), e = writeFile(st, fn, body); if (e) return E(c + ": " + fn + ": " + e);
    st.paths[fn].o = st.paths[fn].g = st.who; (st.got = st.got || {})[fn] = 1; return O("saved '" + fn + "'");
  }
  function podman(st, a) {
    var who = st.who, P = st.podman, v = a[0];
    var mine = function (o) { o[who] = o[who] || {}; return o[who]; };
    if (v === "login") return O("Login Succeeded!");
    if (v === "pull") { mine(P.images)[a[a.length - 1]] = 1; return O("Writing manifest to image destination"); }
    if (v === "build") {
      var r = opts(a.slice(1), { "-t": 1, "-f": 1, "--tag": 1, "--file": 1, "--no-cache": 0, "--pull": 0, "--rm": 0, "-q": 0 }), t = r.o["-t"] || r.o["--tag"]; if (!t) return E("Error: 이름(-t)을 붙여 주세요");
      var fa = r.o["-f"] || r.o["--file"], ctx = absPath(st, r.rest[0] || "."), cf = fa ? absPath(st, fa) : ctx + "/Containerfile"; if (!fa && !st.files[cf]) cf = ctx + "/Dockerfile";
      if (!st.files[cf]) return E(fa ? "Error: the specified Containerfile or Dockerfile does not exist, " + fa + ": no such file or directory" : "Error: no Containerfile or Dockerfile specified or found in context directory, " + ctx + ": no such file or directory");
      t = imgName(t); mine(P.images)["localhost/" + t] = 1; return O("COMMIT " + t + "\nSuccessfully tagged localhost/" + t + ":latest");
    }
    if (v === "images") return O("REPOSITORY  TAG\n" + Object.keys(mine(P.images)).map(function (i) { return i + "  latest"; }).join("\n"));
    if (v === "run") {
      var RUN1 = { "-d": 0, "--detach": 0, "--name": 1, "-p": 1, "--publish": 1, "-v": 1, "--volume": 1, "-e": 1, "--env": 1, "-i": 0, "-t": 0, "-it": 0, "--interactive": 0, "--tty": 0, "--rm": 0, "--replace": 0, "--restart": 1, "-h": 1, "--hostname": 1, "--network": 1, "-u": 1, "--user": 1, "-w": 1, "--workdir": 1, "-l": 1, "--label": 1, "--privileged": 0, "-P": 0, "--pull": 1, "--userns": 1 };
      var r2 = opts(a.slice(1), RUN1), vols = [];
      a.forEach(function (x, i) { var m = /^--volume=(.+)$/.exec(x) || /^-v(.+)$/.exec(x); if (m) vols.push(m[1]); else if ((a[i - 1] === "-v" || a[i - 1] === "--volume") && x) vols.push(x); });
      var img = r2.rest[0]; if (!img) return E("Error: 이미지 이름이 필요해요"); img = imgName(img); var key = Object.keys(mine(P.images)).filter(function (i) { return i === "localhost/" + img || imgName(i) === img || i.split("/").pop() === img; })[0];
      if (!key) return E("Error: " + img + ": image not known");

      for (var k = 0; k < vols.length; k++) { var vp = vols[k].split(":"); vp[0] = absPath(st, vp[0]); if (vp[1]) vp[1] = normPath(vp[1]); vols[k] = vp.join(":"); if (!isDir(st, vp[0])) return { out: "Error: statfs " + vp[0] + ": no such file or directory\n안내: 호스트 폴더 " + vp[0] + " 를 먼저 만들어 주세요. (틀린 것으로 세지 않아요)", err: true, soft: true }; }   /* 명령은 맞고 폴더만 없음 (v75) */
      var name = r2.o["--name"] || "ctr" + Object.keys(mine(P.ctr)).length;
      mine(P.ctr)[name] = { img: key, vols: vols, port: r2.o["-p"] || r2.o["--publish"] || "", up: 1, cmd: r2.rest.slice(1) };
      return O(hex(name.length * 77, 12));
    }
    if (v === "ps") return O("CONTAINER ID  IMAGE  STATUS  NAMES\n" + Object.keys(mine(P.ctr)).filter(function (n) { return mine(P.ctr)[n].up || a.some(function (x) { return x === "--all" || /^-[a-z]*a/.test(x); }); }).map(function (n) { return hex(n.length * 77, 12) + "  " + mine(P.ctr)[n].img + "  " + (mine(P.ctr)[n].up ? "Up" : "Exited") + "  " + n; }).join("\n"));
    if (/^(stop|rm|start|restart)$/.test(v)) {
      var r4 = opts(a.slice(1), { "-f": 0, "--force": 0, "-a": 0, "--all": 0, "-t": 1, "--time": 1, "-v": 0, "-i": 0 }), cs = r4.o["-a"] || r4.o["--all"] ? Object.keys(mine(P.ctr)) : r4.rest;
      if (!cs.length && !(r4.o["-a"] || r4.o["--all"])) return E("Error: you must provide at least one name or id");
      for (var q = 0; q < cs.length; q++) {
        var C = mine(P.ctr)[cs[q]]; if (!C) return E("Error: no container with name or ID \"" + cs[q] + "\" found: no such container");
        if (v === "rm") { if (C.up && !r4.o["-f"] && !r4.o["--force"]) return E("Error: cannot remove container " + hex(cs[q].length * 77, 12) + " as it is running - running or paused containers cannot be removed without force: container state improper"); delete mine(P.ctr)[cs[q]]; }
        else C.up = v === "stop" ? 0 : 1;
      }
      return O(cs.join("\n"));
    }
    /* 유닛 파일은 지금 폴더에 생김. systemctl --user 는 ~/.config/systemd/user 에 있는 것만 봄 (v74) */
    if (v === "generate" && a[1] === "systemd") {
      var r3 = opts(a.slice(2), { "--name": 0, "-n": 0, "--files": 0, "-f": 0, "--new": 0, "--no-header": 0, "-t": 1, "--time": 1, "--stop-timeout": 1, "--start-timeout": 1, "--restart-policy": 1, "--restart-sec": 1, "--container-prefix": 1, "--separator": 1, "--wants": 1, "--after": 1, "--requires": 1, "-e": 1, "--env": 1 });
      var cn = r3.rest[0] || (typeof r3.o["--name"] === "string" ? r3.o["--name"] : ""), G = mine(P.ctr)[cn];
      if (!cn) return E("Error: accepts 1 arg(s), received 0");
      if (!G) return E("Error: " + cn + " does not refer to a container or pod: no pod with name or ID " + cn + " found: no such pod: no container with name or ID \"" + cn + "\" found: no such container");
      var body = ["# container-" + cn + ".service", "# autogenerated by Podman", "", "[Unit]", "Description=Podman container-" + cn + ".service", "Wants=network-online.target", "After=network-online.target", "", "[Service]", "Restart=on-failure",
        "ExecStart=/usr/bin/podman " + (r3.o["--new"] ? "run -d --replace --name " + cn + G.vols.map(function (x) { return " -v " + x; }).join("") + (G.port ? " -p " + G.port : "") + " " + G.img + (G.cmd || []).map(function (x) { return " " + x; }).join("") : "start " + cn), "", "[Install]", "WantedBy=default.target"];
      if (!r3.o["--files"] && !r3.o["-f"]) return O(body.join("\n"));
      var uf = absPath(st, "container-" + cn + ".service"), we = writeFile(st, uf, body); if (we) return E("Error: " + uf + ": " + we);
      return O(uf + (dirOf(uf) === unitDir(st) ? "" : "\n(systemctl --user 는 ~/.config/systemd/user/ 에 있는 파일만 찾아요)"));
    }
    if (!v || /^(inspect|logs|exec|start|restart|kill|create|tag|push|save|load|search|secret|volume|network|pod|system|info|version|cp|top|stats|port|rmi|image|container|history|commit|unshare|login|logout|generate|auto-update|healthcheck|wait|pause|unpause|rename|diff|events|export|import|quadlet|--version|--help)$/.test(v)) return SOFT("연습 터미널은 podman " + (v || "") + " 를 아직 몰라요.");
    return E("Error: unrecognized command `podman " + v + "`\nTry 'podman --help' for more information");
  }
  function sudoOk(lines) { return (lines || []).every(function (l) { l = l.trim(); return !l || l[0] === "#" || /^%?[\w.-]+\s+[\w,!]+\s*=\s*(\([\w:, ]+\)\s*)?(NOPASSWD:\s*)?(ALL|\/\S+.*)$/.test(l) || /^Defaults/.test(l); }); }

  /* ───── 한 줄 실행 (파이프, 리디렉션, ;, &&) ───── */
  /* for u in a b; do 명령 "$u"; done (v70). 목록은 낱말과 {1..3}·{a,b}, 본문은 ; 로 여러 개. $u 와 ${u} 를 바꿔 넣음 */
  function braces(w) {
    var m = /^([^{]*)\{([^{}]+)\}(.*)$/.exec(w); if (!m) return [w];
    var r = /^(\d+)\.\.(\d+)$/.exec(m[2]), l = [];
    if (r) { for (var i = +r[1], d = +r[2] >= i ? 1 : -1; l.length < 100; i += d) { l.push(String(i)); if (i === +r[2]) break; } }
    else if (m[2].indexOf(",") >= 0) l = m[2].split(","); else return [w];
    return [].concat.apply([], l.map(function (x) { return braces(m[1] + x + m[3]); }));
  }
  function forLoop(st, line) {
    var m = /^for\s+([A-Za-z_]\w*)\s+in\s+([^;]+?)\s*;\s*do\s+([\s\S]+?)\s*;\s*done$/.exec(line), ws = m && lex(m[2]);
    if (!m || !ws || !ws.length || /[$`*?]/.test(m[2]) || /[|<>&]/.test(m[2])) return SOFT();
    ws = [].concat.apply([], ws.map(braces));
    var outs = [], bad = false;
    for (var i = 0; i < ws.length; i++) {
      /* 작은따옴표 안은 바꾸지 않음 (큰따옴표 안의 작은따옴표는 글자) */
      var body = m[3].replace(/"(?:\\.|[^"])*"|'[^']*'|[^"']+/g, function (p) { return p[0] === "'" ? p : p.replace(new RegExp("\\$\\{" + m[1] + "\\}|\\$" + m[1] + "(?!\\w)", "g"), function () { return ws[i]; }); });
      var res = run(st, body);
      if (res.edit) { st.ed = null; return SOFT("반복문 안에서는 편집기를 쓸 수 없어요."); }
      if (res.soft) return res;
      if (res.out) outs.push(res.out);
      if (res.err) bad = true;
    }
    return { out: outs.join("\n"), err: bad };
  }
  function run(st, line) {
    line = String(line || "").trim();
    if (!line) return O("");
    /* 편집기 안 */
    if (st.ed) return edLine(st, line);
    var wide = /[\uFF01-\uFF5E]/.exec(line); if (wide) return SOFT("넓은 글자 " + wide[0] + " 가 들어 있어요. 영문 자판의 " + String.fromCharCode(wide[0].charCodeAt(0) - 0xFEE0) + " 로 써 주세요.");   /* 휴대폰 자판의 넓은 글자 (v75) */
    if (/^for\s/.test(line)) return forLoop(st, line.replace(/\s*;\s*$/, ""));
    if (/^(while|until|if|case|select|function)\b|^\w+\s*\(\)|;\s*(for|while|if)\s|<<|(^|[^\\'])`/.test(line) || /\$\(/.test(line.replace(/'[^']*'/g, ""))) return SOFT();
    line = line.replace(/'[^']*'|\$\{?(HOME|USER)\b\}?/g, function (q, n) { return n ? (n === "HOME" ? homeOf(st) : st.who) : q; });
    var t = lex(line);
    if (!t) return E("bash: 따옴표가 닫히지 않았어요");
    var tilde = /(^|\s|>)~/.test(line);
    /* ; 와 && 로 나눠서 차례로 */
    var groups = [[]];
    t.forEach(function (x) { if (x === ";;" || x === "&&") groups.push([]); else groups[groups.length - 1].push(x); });
    var outs = [];
    for (var g = 0; g < groups.length; g++) {
      if (!groups[g].length) continue;
      if (tilde) groups[g] = groups[g].map(function (x) { return x.replace(/^~([\w-]*)(?=\/|$|:)/, function (q, u) { return u ? (st.users[u] ? st.users[u].home : q) : homeOf(st); }); });
      var res = pipeline(st, groups[g]);
      if (res.out) outs.push(res.out);
      if (res.err) return { out: outs.join("\n"), err: true, soft: res.soft };
      if (res.edit) { st.ed = { file: res.edit.file, buf: [] }; return { out: outs.join("\n"), edit: res.edit }; }
      if (res.info) return { out: outs.join("\n"), info: true };
    }
    return O(outs.join("\n"));
  }
  /* /etc/passwd·/etc/group 은 지금 사용자·그룹으로 만들어 둠 (v71). 문제가 따로 준비한 내용이 있으면 그대로 */
  var SYSU = ["bin:x:1:1:bin:/bin:/sbin/nologin", "daemon:x:2:2:daemon:/sbin:/sbin/nologin", "nobody:x:65534:65534:Kernel Overflow User:/:/sbin/nologin", "sshd:x:74:74:Privilege-separated SSH:/usr/share/empty.sshd:/usr/sbin/nologin"];
  function sysFiles(st) {
    st.vf = st.vf || {};
    var us = Object.keys(st.users).map(function (n) { var U = st.users[n]; return n + ":x:" + U.uid + ":" + gidOf(st, U.gid) + ":" + (n === "root" ? "root" : "") + ":" + U.home + ":" + U.shell; });
    var gs = Object.keys(st.groups).map(function (n) { return n + ":x:" + st.groups[n].gid + ":" + Object.keys(st.users).filter(function (u) { return st.users[u].groups.indexOf(n) >= 0; }).join(","); });
    [["/etc/passwd", us.slice(0, 1).concat(SYSU, us.slice(1))], ["/etc/group", gs]].forEach(function (x) { if (!st.files[x[0]] || st.vf[x[0]]) { st.files[x[0]] = x[1]; st.vf[x[0]] = 1; } });
  }
  function isSys(st, p) { return !!(st.vf && st.vf[absPath(st, p)]); }
  function pipeline(st, toks) {
    sysFiles(st);
    if (/^(vi|vim|nano|tee|sed|rm|mv)$/.test(toks[0] === "sudo" ? toks[1] : toks[0]) && (toks.indexOf("sed") < 0 || toks.some(function (x) { return /^(-i|--in-place|-[nEr]+i)/.test(x); })) && toks.some(function (x, i) { return i && isSys(st, x); })
      || toks.some(function (x, i) { return /^>>?$/.test(x) && isSys(st, toks[i + 1]); })) return SOFT("이 파일은 직접 고치지 않아요. useradd, usermod, groupadd 같은 명령을 써 주세요.");
    var red = null, ix = toks.indexOf(">"), ix2 = toks.indexOf(">>");
    var at = ix >= 0 ? ix : ix2;
    if (at >= 0) { red = { file: absPath(st, toks[at + 1]), app: toks[at] === ">>" }; if (!toks[at + 1]) return E("bash: syntax error near unexpected token `newline'"); toks = toks.slice(0, at).concat(toks.slice(at + 2)); }
    var segs = [[]];
    toks.forEach(function (x) { if (x === "|") segs.push([]); else segs[segs.length - 1].push(x); });
    var input = null, res = O("");
    for (var i = 0; i < segs.length; i++) {
      if (!segs[i].length) return E("bash: syntax error near unexpected token `|'");
      res = cmdRun(st, segs[i], input);
      if (res.err || res.edit) return res;
      input = res.out;
    }
    if (red) {
      var lines = res.out === "" ? [] : String(res.out).split("\n");
      if (red.file === "/dev/null") return O("");
      if (segs[0][0] === "curl" && st.web && segs[0].indexOf(st.web) > 0) (st.got = st.got || {})[red.file] = 1;
      var e = writeFile(st, red.file, lines, red.app);
      if (e) return E("bash: " + red.file + ": " + e);
      return O("");
    }
    return res;
  }
  /* 편집기: 줄을 쓰면 파일에 더해요. 같은 키(key=)·같은 마운트 지점·같은 지시어(Listen) 줄은 고쳐 써요. :wq 로 저장, :q! 로 버림 */
  function edKey(file, l, st) {
    var f = l.trim().split(/\s+/);
    if (/\.repo$/.test(file)) { var m = /^([\w.]+)\s*=/.exec(l.trim()); return m ? "k:" + m[1] : null; }
    if (file === "/etc/fstab") return f[1] ? (/^(none|swap)$/.test(f[1]) ? "s:" + canonDev(st, f[0]) : "m:" + f[1]) : null;   /* 스왑 줄은 장치로 구분: 새 스왑 줄이 원래 스왑 줄을 덮어쓰지 않게 (v72) */
    if (/^crontab:/.test(file)) return f.length >= 6 ? "c:" + f.slice(5).join(" ") : null;
    if (/httpd\.conf$/.test(file)) return /^(Listen|DocumentRoot|ServerName)$/.test(f[0]) ? "d:" + f[0] : null;
    if (/(Container|Docker)file$/.test(file)) { var df = /^(FROM|EXPOSE|WORKDIR|CMD|ENTRYPOINT|USER)\s/i.exec(l.trim()); return df ? "f:" + df[1].toUpperCase() : null; }   /* 하나만 쓰는 지시어 (v75) */
    if (/^\/etc\/auto\./.test(file)) return "a:" + f[0];
    /* 서버·경로 줄은 같은 지시어끼리 바꿈. '#pool …' 은 pool 줄을 주석으로 만든 것 (v74) */
    if (/chrony\.conf$/.test(file)) { var cm = /^#?\s*(server|pool|peer|driftfile|makestep|rtcsync|logdir|keyfile|leapsectz)\b/.exec(l.trim()); return cm ? "n:" + cm[1] : null; }
    if (file === "/etc/hosts") return f[1] && f[0][0] !== "#" ? "h:" + f[0] : null;
    if (/login\.defs$|sshd_config$/.test(file)) return f[1] && /^#?[A-Za-z_]+$/.test(f[0]) ? "w:" + f[0].replace("#", "") : null;
    if (/sudoers/.test(file)) return f[1] && !/^(#|Defaults)/.test(f[0]) ? "u:" + f[0] : null;
    var m2 = /^([\w.]+)\s*=/.exec(l.trim()); if (m2 && !/sudoers/.test(file)) return "k:" + m2[1];
    return null;
  }
  function edLine(st, line) {
    var E2 = st.ed, file = E2.file;
    if (/^:(wq!?|x)$|^ZZ$/.test(line)) {
      var base = /^crontab:/.test(file) ? (st.cron[file.slice(8)] || []).slice() : (st.files[file] || []).slice(), mineL = [];   /* 이번에 쓴 줄끼리는 서로 덮어쓰지 않음 (server 두 줄 등) */
      var sec = null;
      E2.buf.forEach(function (l) {
        var mm = /^\[(.+)\]$/.exec(l.trim());
        if (mm) { sec = mm[1]; if (base.indexOf(l.trim()) < 0) base.push(l.trim()); return; }
        var k = edKey(file, l, st), done = false;
        if (k) {
          var cur = null;
          for (var i = 0; i < base.length; i++) {
            var sm = /^\[(.+)\]$/.exec(base[i].trim()); if (sm) { cur = sm[1]; continue; }
            if (/\.repo$/.test(file) && sec && cur !== sec) continue;
            if (edKey(file, base[i], st) === k && !(/^[nu]:/.test(k) && mineL.indexOf(base[i]) >= 0)) { base[i] = l; done = true; break; }
          }
        }
        if (!done) {
          if (/\.repo$/.test(file) && sec) { var end = base.length, inS = false; for (var j = 0; j < base.length; j++) { var s2 = /^\[(.+)\]$/.exec(base[j].trim()); if (s2) { if (inS) { end = j; break; } inS = s2[1] === sec; } } base.splice(end, 0, l); }
          else base.push(l);
        }
        mineL.push(l);
      });
      st.ed = null;
      if (/^crontab:/.test(file)) {
        var bad = base.filter(function (l) { return l.trim() && l.trim()[0] !== "#" && !cronOk(l); })[0];
        if (bad) return E("crontab: installing new crontab\n\"-\":1: bad minute (시간 칸이 5개가 아니에요: " + bad + ")\nerrors in crontab file, can't install.");
        st.cron[file.slice(8)] = base; return O("crontab: installing new crontab");
      }
      writeFile(st, file, base);
      if (/sudoers/.test(file) && !sudoOk(base)) return E(">>> " + file + ": syntax error near line " + base.length + " <<<");
      return O("\"" + file + "\" " + base.length + "L written");
    }
    if (/^:q!?$/.test(line)) { st.ed = null; return O("(저장하지 않고 나왔어요)"); }
    E2.buf.push(line);
    return O("");
  }
  function cronOk(l) { var f = l.trim().split(/\s+/); if (f[0] && f[0][0] === "@") return f.length >= 2; if (f.length < 6) return false; return f.slice(0, 5).every(function (x) { return /^(\*|\d+(-\d+)?)(\/\d+)?(,(\d+(-\d+)?)(\/\d+)?)*$|^[a-zA-Z]{3}(-[a-zA-Z]{3})?$/.test(x); }); }

  /* 프롬프트 글자 */
  function prompt(st) {
    if (st.ed) return "✎ " + (/^crontab:/.test(st.ed.file) ? "crontab (" + st.ed.file.slice(8) + ")" : st.ed.file) + " ›";
    if (st.rescue === 1 && !st.chroot) return "switch_root:/#";
    if (st.rescue === 1 && st.chroot) return "sh-5.1#";
    return "[" + st.who + "@" + st.host.split(".")[0] + " " + (cwdOf(st) === homeOf(st) ? "~" : cwdOf(st).split("/").pop() || "/") + "]" + (st.who === "root" ? "#" : "$");
  }

  /* 채점 도우미 */
  var Q = {
    fstab: fstab, ini: ini, repos: repos, reposOk: reposOk, canonDev: canonDev, devSize: devSize, mountOf: mountOf, uuidOf: uuidOf, mib: mib, fmt: fmt,
    isDir: isDir, exists: exists, meta: function (st, p) { return st.paths[normPath(p)] || null; }, fctxFor: fctxFor, cronOk: cronOk, sudoOk: sudoOk, under: under, normPath: normPath, vgFree: vgFree, hurtFstab: hurtFstab, lex: lex
  };
  var SIM = { fresh: fresh, run: run, prompt: prompt, clone: clone, lineKey: edKey, Q: Q };
  if (typeof module !== "undefined" && module.exports) module.exports = SIM;
  else root.SIM = SIM;
})(this);
