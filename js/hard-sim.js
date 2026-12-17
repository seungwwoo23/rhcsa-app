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
  function normPath(p) { p = String(p || ""); if (p.length > 1) p = p.replace(/\/+$/, ""); return p.replace(/\/+/g, "/"); }

  /* 셸 낱말 나누기: 따옴표, | > >> ; && */
  function lex(line) {
    var out = [], cur = "", q = null, has = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === q) q = null; else cur += c; continue; }
      if (c === "'" || c === '"') { q = c; has = true; continue; }
      if (c === "\\" && line[i + 1] === ";") { cur += ";"; has = true; i++; continue; }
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
  var SVC_PKG = { httpd: "httpd", autofs: "autofs", chronyd: "chrony", crond: "cronie", tuned: "tuned", firewalld: "firewalld", sshd: "openssh-server", nfs: "nfs-utils" };
  function fresh() {
    return {
      host: "server.lab.example.com", who: "root", rescue: 0, chroot: false, sysrootRw: false,
      disks: { vda: { size: 20480, parts: [{ n: 1, size: 1024 }, { n: 2, size: 19455 }] } },
      pend: {}, pv: { "/dev/vda2": "rhel" }, vg: { rhel: { pe: 4, pvs: ["/dev/vda2"] } },
      lv: { "/dev/rhel/root": { size: 17408 }, "/dev/rhel/swap": { size: 2047 } },
      fs: { "/dev/vda1": { type: "xfs", size: 1024 }, "/dev/rhel/root": { type: "xfs", size: 17408 }, "/dev/rhel/swap": { type: "swap", size: 2047 } },
      mounts: { "/": "/dev/rhel/root", "/boot": "/dev/vda1" }, swaps: { "/dev/rhel/swap": 1 },
      users: { root: { uid: 0, gid: "root", groups: [], shell: "/bin/bash", pw: "x", home: "/root", max: 99999, lock: false } },
      groups: { root: { gid: 0 }, wheel: { gid: 10 } },
      paths: { "/": { d: 1, o: "root", g: "root", m: "755" }, "/root": { d: 1, o: "root", g: "root", m: "550" }, "/home": { d: 1, o: "root", g: "root", m: "755" }, "/mnt": { d: 1, o: "root", g: "root", m: "755" },
        "/etc": { d: 1, o: "root", g: "root", m: "755" }, "/tmp": { d: 1, o: "root", g: "root", m: "1777" }, "/var": { d: 1, o: "root", g: "root", m: "755" }, "/var/www": { d: 1, o: "root", g: "root", m: "755" },
        "/var/www/html": { d: 1, o: "root", g: "root", m: "755", ctx: "httpd_sys_content_t" }, "/usr": { d: 1, o: "root", g: "root", m: "755" }, "/usr/local": { d: 1, o: "root", g: "root", m: "755" }, "/srv": { d: 1, o: "root", g: "root", m: "755" } },
      files: {
        "/etc/fstab": ["/dev/mapper/rhel-root   /       xfs     defaults        0 0", "UUID=" + uuidOf("/dev/vda1") + " /boot xfs defaults 0 0", "/dev/mapper/rhel-swap   none    swap    defaults        0 0"],
        "/etc/hosts": ["127.0.0.1   localhost localhost.localdomain"],
        "/etc/chrony.conf": ["pool 2.rhel.pool.ntp.org iburst", "driftfile /var/lib/chrony/drift", "makestep 1.0 3", "rtcsync"],
        "/etc/httpd/conf/httpd.conf": ["ServerRoot \"/etc/httpd\"", "Listen 80", "DocumentRoot \"/var/www/html\""],
        "/etc/auto.master": ["/misc   /etc/auto.misc", "/net    -hosts"]
      },
      pkgs: { cronie: 1, chrony: 1, tuned: 1, firewalld: 1, "openssh-server": 1, "policycoreutils-python-utils": 1, "container-tools": 0, httpd: 0, autofs: 0, "nfs-utils": 1 },
      svc: { crond: { en: 1, act: 1 }, chronyd: { en: 1, act: 1 }, tuned: { en: 1, act: 1 }, firewalld: { en: 1, act: 1 }, sshd: { en: 1, act: 1 } },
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
  function reposOk(st) {
    var r = repos(st), ok = { BaseOS: 0, AppStream: 0 };
    for (var k in r) { var u = r[k].baseurl || ""; if (r[k].enabled !== "0" && GOOD_REPO.test(u)) ok[/AppStream\/?$/.test(u) ? "AppStream" : "BaseOS"] = 1; }
    return ok.BaseOS && ok.AppStream;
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
  function O(msg) { return { out: msg || "", err: false }; }
  var INFO = { info: true };

  function cmdRun(st, argv, stdin) {
    var c = argv[0], a = argv.slice(1), r, p, i, k;
    if (c === "sudo") return cmdRun(st, a, stdin);
    switch (c) {
      /* 네트워크 */
      case "hostnamectl":
        if ((a[0] === "set-hostname" || a[0] === "hostname") && a[1]) { st.host = a[1]; return O(""); }
        if (!a.length || a[0] === "status") return O(" Static hostname: " + st.host);
        return E("hostnamectl: 알 수 없는 하위 명령");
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
      case "su": var who = a.filter(function (x) { return x !== "-" && x !== "-l"; })[0] || "root"; if (!st.users[who]) return E("su: user " + who + " does not exist"); st.who = who; return O("");
      case "ssh": var m0 = /^(\w+)@/.exec(a[a.length - 1] || ""); if (m0 && st.users[m0[1]]) { st.who = m0[1]; return O(""); } return O("");
      case "exit": case "logout":
        if (st.chroot) { st.chroot = false; return O(""); }
        if (st.who !== "root") { st.who = "root"; return O("logout"); }
        if (st.rescue) { st.rescue = 2; return O("(재부팅 중…)"); }
        return O("");
      case "whoami": return O(st.who);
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
      case "lsblk": return O(lsblk(st));
      case "blkid": return O(Object.keys(st.fs).filter(function (d) { return !a[0] || canonDev(st, a[0]) === d; }).map(function (d) { return (st.lv[d] ? "/dev/mapper/" + d.split("/")[2] + "-" + d.split("/")[3] : d) + ': UUID="' + uuidOf(d) + '" TYPE="' + st.fs[d].type + '"'; }).join("\n"));
      case "fdisk": case "gdisk": if (a[0] === "-l") return O(lsblk(st)); return part(st, a[0], null);
      case "parted": return parted(st, a);
      case "partprobe": case "udevadm": return O("");
      case "pvcreate": if (!a.length) return E("pvcreate: 장치가 필요해요"); for (i = 0; i < a.length; i++) { if (a[i][0] === "-") continue; var d0 = a[i]; if (devSize(st, d0) < 0) return E("  Cannot use " + d0 + ": device not found"); if (st.pv[d0] != null) return E("  Can't initialize physical volume \"" + d0 + "\" of volume group \"" + st.pv[d0] + "\" without -ff"); st.pv[d0] = ""; } return O("  Physical volume \"" + a.filter(function (x) { return x[0] !== "-"; }).join(" ") + "\" successfully created.");
      case "vgcreate": r = opts(a, { "-s": 1, "--physicalextentsize": 1 }); var vg = r.rest[0], pe = mib(r.o["-s"] || r.o["--physicalextentsize"] || "4M"); if (!vg || r.rest.length < 2) return E("vgcreate: VG 이름과 장치가 필요해요"); if (st.vg[vg]) return E("  A volume group called " + vg + " already exists."); if (!pe || pe & (pe - 1)) return E("  Invalid argument for --physicalextentsize");
        for (i = 1; i < r.rest.length; i++) { var dv = r.rest[i]; if (devSize(st, dv) < 0) return E("  No device found for " + dv + "."); if (st.pv[dv]) return E("  Physical volume '" + dv + "' is already in volume group '" + st.pv[dv] + "'"); }
        st.vg[vg] = { pe: pe, pvs: [] }; r.rest.slice(1).forEach(function (dv2) { st.pv[dv2] = vg; st.vg[vg].pvs.push(dv2); }); return O("  Volume group \"" + vg + "\" successfully created");
      case "vgextend": if (!st.vg[a[0]]) return E("  Volume group \"" + a[0] + "\" not found"); for (i = 1; i < a.length; i++) { if (devSize(st, a[i]) < 0) return E("  No device found for " + a[i] + "."); if (st.pv[a[i]]) return E("  Physical volume '" + a[i] + "' is already in volume group '" + st.pv[a[i]] + "'"); st.pv[a[i]] = a[0]; st.vg[a[0]].pvs.push(a[i]); } return O("  Volume group \"" + a[0] + "\" successfully extended");
      case "lvcreate": return lvcreate(st, a);
      case "lvextend": case "lvresize": return lvextend(st, a);
      case "vgs": return O("  VG      #PV #LV Attr   VSize   VFree\n" + Object.keys(st.vg).map(function (v) { var V = st.vg[v]; var tot = V.pvs.reduce(function (s, q) { return s + Math.floor((devSize(st, q) - 1) / V.pe) * V.pe; }, 0); return "  " + (v + "        ").slice(0, 8) + V.pvs.length + "   " + Object.keys(st.lv).filter(function (l) { return l.split("/")[2] === v; }).length + "   wz--n- " + fmt(tot) + "  " + fmt(vgFree(st, v)); }).join("\n"));
      case "pvs": return O("  PV         VG     PSize\n" + Object.keys(st.pv).map(function (q) { return "  " + q + "  " + (st.pv[q] || "     ") + "  " + fmt(devSize(st, q)); }).join("\n"));
      case "lvs": return O("  LV      VG      LSize\n" + Object.keys(st.lv).map(function (l) { var s2 = l.split("/"); return "  " + s2[3] + "  " + s2[2] + "  " + fmt(st.lv[l].size); }).join("\n"));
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
      case "findmnt": case "df": return O("Filesystem            Size  Mounted on\n" + Object.keys(st.mounts).map(function (d) { var dv = st.mounts[d]; return (st.lv[dv] ? "/dev/mapper/" + dv.split("/")[2] + "-" + dv.split("/")[3] : dv) + "  " + fmt(st.fs[dv] ? st.fs[dv].size : 0) + "  " + d; }).join("\n"));
      case "xfs_growfs": p = st.mounts[normPath(a[a.length - 1])] || canonDev(st, a[a.length - 1]); if (!st.fs[p] || st.fs[p].type !== "xfs") return E("xfs_growfs: " + a[a.length - 1] + " is not a mounted XFS filesystem"); if (!mountOf(st, p)) return E("xfs_growfs: " + a[a.length - 1] + " is not a mounted XFS filesystem"); st.fs[p].size = devSize(st, p); return O("data blocks changed");
      case "resize2fs": p = canonDev(st, a[a.length - 1]); if (!st.fs[p] || !/^ext/.test(st.fs[p].type)) return E("resize2fs: Bad magic number in super-block"); st.fs[p].size = devSize(st, p); return O("The filesystem on " + a[a.length - 1] + " is now resized.");
      /* 서비스 */
      case "systemctl": return systemctl(st, a);
      case "journalctl": r = opts(a, { "-u": 1, "-xe": 0, "-b": 0, "-e": 0, "-x": 0 }); var ju = (r.o["-u"] || "").replace(/\.service$/, ""); return O(st.journal[ju] || "-- No entries --");
      case "firewall-cmd": return firewall(st, a);
      /* SELinux */
      case "getenforce": return O(st.sel.mode);
      case "setenforce": st.sel.mode = /^(1|enforcing)$/i.test(a[0]) ? "Enforcing" : "Permissive"; return O("");
      case "semanage": return semanage(st, a);
      case "restorecon": r = opts(a, { "-R": 0, "-v": 0, "-F": 0 });
        r.rest.forEach(function (x) { x = normPath(x); Object.keys(st.paths).forEach(function (q) { if (q === x || (r.o["-R"] && under(q, x))) st.paths[q].ctx = fctxFor(st, q); }); });
        return O("");
      case "chcon": r = opts(a, { "-t": 1, "-R": 0, "-v": 0 }); if (!r.o["-t"]) return E("chcon: 타입(-t)이 필요해요"); r.rest.forEach(function (x) { x = normPath(x); Object.keys(st.paths).forEach(function (q) { if (q === x || (r.o["-R"] && under(q, x))) st.paths[q].ctx = r.o["-t"]; }); }); return O("");
      case "setsebool": r = opts(a, { "-P": 0 }); if (!(r.rest[0] in st.sel.bool)) return E("Boolean " + r.rest[0] + " is not defined"); var on = /^(1|on|true)$/i.test(r.rest[1]) ? 1 : 0; st.sel.bool[r.rest[0]] = on; if (r.o["-P"]) { st.sel.boolP = st.sel.boolP || {}; st.sel.boolP[r.rest[0]] = on; } return O("");
      case "getsebool": if (a[0] === "-a") return O(Object.keys(st.sel.bool).map(function (b) { return b + " --> " + (st.sel.bool[b] ? "on" : "off"); }).join("\n")); return st.sel.bool[a[0]] == null ? E("Error getting active value for " + a[0]) : O(a[0] + " --> " + (st.sel.bool[a[0]] ? "on" : "off"));
      /* 예약·시간 */
      case "crontab": return crontab(st, a, stdin);
      case "timedatectl": if (a[0] === "set-timezone") { st.tz = a[1]; return O(""); } if (a[0] === "set-ntp") { st.ntp = /^(1|yes|true)$/.test(a[1]); return O(""); } if (a[0] === "list-timezones") return O("Asia/Seoul\nAmerica/New_York\nEurope/London"); return O("Time zone: " + st.tz + "\nNTP service: " + (st.ntp ? "active" : "inactive"));
      case "chronyc": if (a[0] === "sources") { var sv = (st.files["/etc/chrony.conf"] || []).filter(function (l) { return /^(server|pool)\s/.test(l); }); var good = st.svc.chronyd && st.svc.chronyd.act; return O("MS Name/IP address  Stratum Poll Reach\n" + sv.map(function (l) { return (good ? "^* " : "^? ") + l.split(/\s+/)[1] + "  2  6  377"; }).join("\n")); } return O("");
      case "at": return O("job 1 at " + a.join(" "));
      /* 성능 */
      case "tuned-adm": if (a[0] === "recommend") return O(st.tuned.rec); if (a[0] === "active") return st.svc.tuned.act ? O("Current active profile: " + st.tuned.active) : E("Cannot talk to TuneD daemon via DBus. Is TuneD daemon running?"); if (a[0] === "list") return O("Available profiles:\n- balanced\n- powersave\n- throughput-performance\n- virtual-guest\n- virtual-host\n- latency-performance\n- network-latency\n- network-throughput"); if (a[0] === "profile") { if (!/^(balanced|powersave|throughput-performance|virtual-guest|virtual-host|latency-performance|network-latency|network-throughput|desktop|hpc-compute)$/.test(a[1] || "")) return E("Requested profile '" + a[1] + "' doesn't exist."); if (!st.svc.tuned.act) return E("Cannot talk to TuneD daemon via DBus. Is TuneD daemon running?"); st.tuned.active = a[1]; return O(""); } if (a[0] === "off") { st.tuned.active = ""; return O(""); } return E("tuned-adm: 알 수 없는 하위 명령");
      case "ps": return O("    PID  NI CMD\n" + Object.keys(st.procs).map(function (q) { return ("     " + q).slice(-7) + "  " + (("  " + st.procs[q].ni).slice(-3)) + " " + st.procs[q].cmd; }).join("\n"));
      case "pgrep": return O(Object.keys(st.procs).filter(function (q) { return st.procs[q].cmd.indexOf(a[a.length - 1]) >= 0; }).join("\n"));
      case "renice": r = opts(a, { "-n": 1, "-p": 1 }); var pid = r.o["-p"] || r.rest[r.rest.length - 1], ni = r.o["-n"] != null ? r.o["-n"] : r.rest[0]; if (!st.procs[pid]) return E("renice: failed to get priority for " + pid + " (process ID): No such process"); st.procs[pid].ni = +ni; return O(pid + " (process ID) old priority 0, new priority " + ni);
      case "nice": r = opts(a, { "-n": 1 }); var np = String(9000 + Object.keys(st.procs).length); st.procs[np] = { cmd: r.rest.join(" "), ni: +(r.o["-n"] || 10) }; return O("");
      case "kill": case "pkill": return O("");
      /* 컨테이너 */
      case "podman": return podman(st, a);
      case "loginctl": if (a[0] === "enable-linger") { st.podman.linger[a[1] || st.who] = 1; return O(""); } if (a[0] === "show-user") return O("Linger=" + (st.podman.linger[a[1]] ? "yes" : "no")); return O("");
      case "wget": case "curl": if (a.indexOf("-O") >= 0 || a.indexOf("-o") >= 0 || c === "wget") { var url = a.filter(function (x) { return /^https?:/.test(x); })[0] || ""; var fn = normPath((st.users[st.who] || {}).home + "/" + url.split("/").pop()); st.files[fn] = ["FROM registry.lab.example.com/ubi9", "RUN dnf -y install httpd"]; st.paths[fn] = { d: 0, o: st.who, g: st.who, m: "644" }; return O("saved '" + fn + "'"); } return O("Hello");
      /* 복구 */
      case "chroot": if (!st.rescue) return E("chroot: 복구 모드에서만 써요"); if (normPath(a[0]) !== "/sysroot") return E("chroot: cannot change root directory to '" + a[0] + "'"); st.chroot = true; return O("");
      case "load_policy": return O("");
      case "fixfiles": if (a[0] === "onboot" || a.indexOf("onboot") >= 0) { st.relabel = 1; return O(""); } return O("");
      case "reboot": if (st.rescue) st.rescue = 2; return O("(재부팅…)");
      case "visudo": if (a[0] === "-c") return O("/etc/sudoers: parsed OK" + Object.keys(st.files).filter(function (f) { return /^\/etc\/sudoers\.d\//.test(f); }).map(function (f) { return "\n" + f + ": " + (sudoOk(st.files[f]) ? "parsed OK" : "syntax error"); }).join("")); r = opts(a, { "-f": 1 }); return { out: "", edit: { file: r.o["-f"] || "/etc/sudoers" } };
      case "vi": case "vim": case "nano": case "vedit": if (!a[0]) return E(c + ": 파일 이름이 필요해요"); return { out: "", edit: { file: normPath(a[a.length - 1]) } };
      case "restart": case "true": case ":": return O("");
      case "clear": return O("");
    }
    if (/^mkfs\.\w+$/.test(c)) { var fa = a.filter(function (x, i) { return x[0] !== "-" && !/^-[nLF]$/.test(a[i - 1] || ""); }); var lb = a.indexOf("-L") >= 0 ? a[a.indexOf("-L") + 1] : a.indexOf("-n") >= 0 ? a[a.indexOf("-n") + 1] : null; var rr = mkfs(st, c.slice(5), fa[fa.length - 1]); if (!rr.err && lb) st.fs[canonDev(st, fa[fa.length - 1])].label = lb; return rr; }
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
    var home = r.o["-d"] || "/home/" + n;
    st.users[n] = { uid: uid, gid: pg, groups: gl, shell: r.o["-s"] || "/bin/bash", pw: "", home: home, max: 99999, lock: false, comment: r.o["-c"] || "" };
    if (r.o["-e"] != null) st.users[n].expire = r.o["-e"];
    if (!r.o["-M"]) st.paths[normPath(home)] = { d: 1, o: n, g: pg, m: "700" };
    return O("");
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
    if (r.o["-s"]) U.shell = r.o["-s"];
    if (r.o["-u"]) U.uid = +r.o["-u"];
    if (r.o["-g"]) { if (!st.groups[r.o["-g"]]) return E("usermod: group '" + r.o["-g"] + "' does not exist"); U.gid = r.o["-g"]; }
    if (r.o["-c"] != null) U.comment = r.o["-c"];
    if (r.o["-d"]) U.home = r.o["-d"];
    if (r.o["-L"]) U.lock = true;
    if (r.o["-U"]) U.lock = false;
    if (r.o["-e"] != null) U.expire = r.o["-e"];
    return O("");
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
    var p = normPath(r.rest[0] || (st.users[st.who] || {}).home || "/root");
    if (!exists(st, p)) return E("ls: cannot access '" + p + "': No such file or directory");
    function row(q) { var M = meta(st, q); var nm = q.split("/").pop() || "/"; if (r.o["-Z"] && !r.o["-l"]) return "unconfined_u:object_r:" + (M.ctx || fctxFor(st, q)) + ":s0 " + nm; return (M.d ? "d" : "-") + modeStr(M.m) + (M.acl && Object.keys(M.acl).length ? "+" : ".") + " 1 " + M.o + " " + M.g + (r.o["-Z"] ? " unconfined_u:object_r:" + (M.ctx || fctxFor(st, q)) + ":s0" : "") + " 4096 Dec 15 10:00 " + nm; }
    if (isDir(st, p) && !r.o["-d"]) { var kids = Object.keys(st.paths).concat(Object.keys(st.files)).filter(function (q, i, arr) { return arr.indexOf(q) === i && dirOf(q) === p && q !== p; }).sort(); return O(r.o["-l"] || r.o["-Z"] ? kids.map(row).join("\n") : kids.map(function (q) { return q.split("/").pop(); }).join("  ")); }
    return O(r.o["-l"] || r.o["-Z"] || r.o["-d"] ? row(p) : p);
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
  function sed(st, a) {
    var r = opts(a, { "-i": 0, "-e": 1 }); var expr = r.o["-e"] || r.rest.shift(), f = normPath(r.rest[0]);
    if (!st.files[f]) return E("sed: can't read " + f + ": No such file or directory");
    var m = /^s(.)(.*?)\1(.*?)\1(g?)$/.exec(expr || ""), md = /^\/(.*)\/d$/.exec(expr || "");
    var out;
    if (m) { var re; try { re = new RegExp(m[2], m[4] ? "g" : ""); } catch (e) { return E("sed: -e expression #1: 잘못된 정규식"); } out = st.files[f].map(function (l) { return l.replace(re, m[3].replace(/\\\//g, "/")); }); }
    else if (md) { var re2 = new RegExp(md[1]); out = st.files[f].filter(function (l) { return !re2.test(l); }); }
    else return E("sed: -e expression #1: unknown command");
    if (r.o["-i"]) { writeFile(st, f, out); return O(""); }
    return O(out.join("\n"));
  }
  function find(st, a) {
    var base = [], i = 0;
    while (i < a.length && a[i][0] !== "-") base.push(normPath(a[i++]));
    if (!base.length) base = ["/"];
    var tests = [], exec = null, bad = "";
    for (; i < a.length; i++) {
      var t = a[i], v = a[i + 1];
      if (t === "-exec") { var j = a.indexOf(";", i); if (j < 0) j = a.indexOf("+", i); if (j < 0) { bad = "find: missing argument to `-exec'"; break; } exec = a.slice(i + 1, j); i = j; continue; }
      if (/^-(user|group|name|iname|size|perm|type|mtime|mmin|uid)$/.test(t)) {
        if (v == null) { bad = "find: missing argument to `" + t + "'"; break; }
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
    file = normPath(file);
    var comp = /z/.test(flags) ? "gzip" : /j/.test(flags) ? "bzip2" : /J/.test(flags) ? "xz" : "none";
    if (/c/.test(flags)) {
      if (!rest.length) return E("tar: Cowardly refusing to create an empty archive");
      for (var k = 0; k < rest.length; k++) if (!exists(st, rest[k])) return E("tar: " + rest[k] + ": Cannot stat: No such file or directory");
      st.files[file] = ["(tar " + comp + ")"]; st.paths[file] = { d: 0, o: st.who, g: st.who === "root" ? "root" : st.who, m: "644", tar: { comp: comp, src: rest.map(normPath) } };
      return O(/v/.test(flags) ? rest.join("\n") : "");
    }
    var T = st.paths[file] && st.paths[file].tar;
    if (!T) return E("tar: " + file + ": Cannot open: No such file or directory");
    if (comp !== "none" && comp !== T.comp) return E("tar: 압축 형식이 달라요 (This does not look like a tar archive)");
    if (/t/.test(flags)) return O(T.src.map(function (s2) { return s2.slice(1) + "/"; }).join("\n"));
    if (/x/.test(flags)) {
      var to = normPath(dir || (st.users[st.who] || {}).home || "/root");
      if (!isDir(st, to)) return E("tar: " + to + ": Cannot open: No such file or directory");
      T.src.forEach(function (s3) { var t2 = normPath(to + "/" + s3.slice(1)); st.paths[t2] = { d: 1, o: "root", g: "root", m: "755", from: s3 }; });
      st.extracted = st.extracted || {}; st.extracted[to] = T.src.slice();
      return O("");
    }
    return E("tar: c, x, t 중 하나가 필요해요");
  }

  function lsblk(st) {
    var out = ["NAME            SIZE TYPE MOUNTPOINTS"];
    Object.keys(st.disks).forEach(function (d) {
      out.push((d + "               ").slice(0, 14) + fmt(st.disks[d].size).padStart(6) + " disk");
      st.disks[d].parts.forEach(function (p) {
        var dv = "/dev/" + d + p.n, mp = mountOf(st, dv) || (st.swaps[dv] ? "[SWAP]" : "");
        out.push(("└─" + d + p.n + "             ").slice(0, 14) + fmt(p.size).padStart(6) + " part " + mp);
        Object.keys(st.lv).forEach(function (l) { var vg = l.split("/")[2]; if (st.pv[dv] === vg) { var m2 = mountOf(st, l) || (st.swaps[l] ? "[SWAP]" : ""); out.push(("  └─" + vg + "-" + l.split("/")[3] + "           ").slice(0, 14) + fmt(st.lv[l].size).padStart(6) + " lvm  " + m2); } });
      });
      Object.keys(st.lv).forEach(function (l) { var vg = l.split("/")[2]; if (st.pv["/dev/" + d] === vg) out.push(("└─" + vg + "-" + l.split("/")[3] + "           ").slice(0, 14) + fmt(st.lv[l].size).padStart(6) + " lvm  " + (mountOf(st, l) || "")); });
    });
    return out.join("\n");
  }
  /* fdisk/gdisk: 문제에서 정한 크기(pend)로 파티션 하나 (대화형 입력은 연습 터미널에서 줄여요) */
  function part(st, dev, size) {
    var m = /^\/dev\/([a-z]+)$/.exec(dev || "");
    if (!m || !st.disks[m[1]]) return E("fdisk: cannot open " + (dev || "") + ": No such file or directory");
    var D = st.disks[m[1]], q = st.pend[m[1]] || [];
    var sz = size || (q.length ? q.shift() : Math.min(1024, diskFree(st, m[1])));
    if (sz > diskFree(st, m[1])) return E("Value out of range. (디스크 남은 공간 " + fmt(diskFree(st, m[1])) + ")");
    var n = D.parts.length ? D.parts[D.parts.length - 1].n + 1 : 1;
    D.parts.push({ n: n, size: sz });
    return O("(n → 크기 +" + fmt(sz) + " → w)\nCreated a new partition " + n + " of size " + fmt(sz) + ".\nThe partition table has been altered.");
  }
  function parted(st, a) {
    var r = a.filter(function (x) { return x !== "-s" && x !== "--script"; });
    if (r[1] === "mklabel" || r[1] === "print" || !r[1]) return O("");
    if (r[1] === "mkpart") {
      var nums = r.slice(2).filter(function (x) { return /^\d/.test(x); });
      if (nums.length < 2) return E("parted: 시작과 끝 위치가 필요해요");
      var s = mib(nums[0].replace(/MiB$|MB$/, "M").replace(/GiB$|GB$/, "G")), e = mib(nums[1].replace(/MiB$|MB$/, "M").replace(/GiB$|GB$/, "G"));
      if (/%$/.test(nums[1])) e = st.disks[(r[0] || "").replace("/dev/", "")] ? st.disks[r[0].replace("/dev/", "")].size : NaN;
      if (!(e > s)) return E("parted: 끝 위치가 시작보다 커야 해요");
      var m = /^\/dev\/([a-z]+)$/.exec(r[0] || ""); if (m && st.pend[m[1]] && st.pend[m[1]].length) st.pend[m[1]].shift();
      return part(st, r[0], e - s);
    }
    return O("");
  }
  function mkfs(st, type, dev) {
    type = String(type || "").replace(/^mkfs\./, "");
    var d = canonDev(st, dev);
    if (!dev) return E("mkfs: 장치가 필요해요");
    if (devSize(st, d) < 0) return E("mkfs." + type + ": " + dev + ": No such file or directory");
    if (st.pv[d] != null) return E("mkfs." + type + ": " + dev + " 는 LVM 물리 볼륨이에요");
    if (mountOf(st, d)) return E(dev + " is mounted; will not make a filesystem here!");
    if (!/^(xfs|ext4|ext3|ext2|vfat|swap)$/.test(type)) return E("mkfs: 모르는 파일 시스템 " + type);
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
    var obj = a[0] || "", verb = a[1] || "";
    if (/^g/.test(obj) && /^h/.test(verb)) { if (a[2]) { st.host = a[2]; return O(""); } return O(st.host); }
    if (!/^c/.test(obj)) return E("Error: 연습 터미널은 nmcli connection 과 general hostname 만 알아요");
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
      pk.forEach(function (p) { st.pkgs[p] = 1; var sv = Object.keys(SVC_PKG).filter(function (s) { return SVC_PKG[s] === p; })[0]; if (sv && !st.svc[sv]) st.svc[sv] = { en: 0, act: 0 }; });
      return O("Installed:\n  " + pk.join(" ") + "\nComplete!");
    }
    if (v === "list" || v === "info" || v === "search") return O(r.rest.slice(1).join(" ") + "  (예시)");
    if (v === "remove") { r.rest.slice(1).forEach(function (p) { st.pkgs[p] = 0; }); return O("Complete!"); }
    return E("dnf: 연습 터미널이 모르는 하위 명령 " + v);
  }
  function unitName(u) { return String(u || "").replace(/\.service$/, ""); }
  function systemctl(st, a) {
    var r = opts(a, { "--now": 0, "--user": 0, "-l": 0, "--no-pager": 0 }), v = r.rest[0], us = r.rest.slice(1).map(unitName);
    var userMode = !!r.o["--user"];
    if (v === "daemon-reload") { st.reloaded = (st.tick || 0); return O(""); }
    if (v === "set-default") { if (!/^(multi-user|graphical|rescue|emergency)\.target$/.test(r.rest[1] || "")) return E("Failed to set default target: Unit " + r.rest[1] + " not found."); st.target = r.rest[1]; return O("Created symlink /etc/systemd/system/default.target → /usr/lib/systemd/system/" + r.rest[1] + "."); }
    if (v === "get-default") return O(st.target);
    if (v === "isolate") return O("");
    if (!us.length) return E("Too few arguments.");
    if (userMode) {
      var U = st.podman.units[st.who] || {}; var out2 = [];
      for (var j = 0; j < us.length; j++) { var un = us[j]; if (!U[un]) return E("Failed to " + v + " " + un + ".service: Unit " + un + ".service not found."); if (v === "enable") { U[un].en = 1; if (r.o["--now"]) U[un].act = 1; } else if (v === "start") U[un].act = 1; else if (v === "status" || v === "is-enabled") out2.push(un + ": " + (U[un].en ? "enabled" : "disabled") + ", " + (U[un].act ? "active" : "inactive")); }
      return O(out2.join("\n"));
    }
    var out = [];
    for (var i = 0; i < us.length; i++) {
      var u = us[i], S = st.svc[u];
      if (!S) return E((v === "status" ? "Unit " : "Failed to " + v + " " ) + u + ".service" + (v === "status" ? " could not be found." : ": Unit " + u + ".service not found."));
      if (v === "enable") { S.en = 1; if (r.o["--now"]) startSvc(st, u); }
      else if (v === "disable") { S.en = 0; if (r.o["--now"]) S.act = 0; }
      else if (v === "start" || v === "restart" || v === "reload" || v === "try-restart") { var e = startSvc(st, u); if (e) return E("Job for " + u + ".service failed because the control process exited with error code.\nSee \"systemctl status " + u + ".service\" and \"journalctl -xeu " + u + ".service\" for details."); }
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
    var Z = r.o["--permanent"] ? st.fw.perm : st.fw.rt;
    if (r.o["--list-all"]) return O("public (active)\n  services: " + Z.services.join(" ") + "\n  ports: " + Z.ports.join(" "));
    if (r.o["--list-services"]) return O(Z.services.join(" "));
    if (r.o["--list-ports"]) return O(Z.ports.join(" "));
    var did = false, bad = "";
    a.forEach(function (x) {
      var m = /^--(add|remove)-(service|port)=(.+)$/.exec(x); if (!m) return;
      did = true;
      if (m[2] === "port" && !/^\d+(-\d+)?\/(tcp|udp)$/.test(m[3])) { bad = "Error: INVALID_PORT: " + m[3]; return; }
      if (m[2] === "service" && !/^(http|https|ssh|nfs|mountd|rpc-bind|ftp|dns|samba|ntp|cockpit|dhcpv6-client|mysql|smtp|imap)$/.test(m[3])) { bad = "Error: INVALID_SERVICE: " + m[3]; return; }
      var list = m[2] === "port" ? Z.ports : Z.services;
      if (m[1] === "add") { if (list.indexOf(m[3]) < 0) list.push(m[3]); } else { var ix = list.indexOf(m[3]); if (ix >= 0) list.splice(ix, 1); }
    });
    if (bad) return E(bad);
    if (a.some(function (x) { return /^--zone=/.test(x) && !/^--zone=public$/.test(x); })) return E("Error: INVALID_ZONE (연습 터미널은 public 만 써요)");
    return did ? O("success") : E("firewall-cmd: 연습 터미널이 모르는 옵션이에요");
  }
  function semanage(st, a) {
    var obj = a[0], r = opts(a.slice(1), { "-a": 0, "-m": 0, "-d": 0, "-l": 0, "-t": 1, "-p": 1, "-n": 0 });
    if (obj === "port") {
      if (r.o["-l"]) return O(["http_port_t                    tcp      " + Object.keys(st.sel.ports).filter(function (k) { return st.sel.ports[k] === "http_port_t"; }).map(function (k) { return k.split("/")[0]; }).join(", ")].join("\n"));
      var port = r.rest[0], proto = r.o["-p"];
      if (!r.o["-t"] || !proto || !/^\d+$/.test(port || "")) return E("ValueError: 포트, -p 프로토콜, -t 타입이 필요해요");
      if (r.o["-a"] && st.sel.ports[port + "/" + proto]) return E("ValueError: Port " + proto + "/" + port + " already defined (이미 있으면 -m 으로 바꿔요)");
      if (r.o["-d"]) { delete st.sel.ports[port + "/" + proto]; return O(""); }
      st.sel.ports[port + "/" + proto] = r.o["-t"]; return O("");
    }
    if (obj === "fcontext") {
      if (r.o["-l"]) return O(st.sel.fctx.map(function (x) { return x.re + "  all files  system_u:object_r:" + x.t + ":s0"; }).join("\n"));
      var re = r.rest[0]; if (!r.o["-t"] || !re) return E("ValueError: -t 타입과 경로 식이 필요해요");
      st.sel.fctx = st.sel.fctx.filter(function (x) { return x.re !== re; }); if (!r.o["-d"]) st.sel.fctx.push({ re: re, t: r.o["-t"] }); return O("");
    }
    if (obj === "boolean") { var b = r.rest[0]; if (!(b in st.sel.bool)) return E("ValueError: Boolean " + b + " is not defined"); st.sel.bool[b] = a.indexOf("--on") >= 0 || a.indexOf("-1") >= 0 ? 1 : 0; st.sel.boolP = st.sel.boolP || {}; st.sel.boolP[b] = st.sel.bool[b]; return O(""); }
    return E("semanage: port, fcontext, boolean 중 하나를 써요");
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
  function podman(st, a) {
    var who = st.who, P = st.podman, v = a[0];
    var mine = function (o) { o[who] = o[who] || {}; return o[who]; };
    if (v === "login") return O("Login Succeeded!");
    if (v === "pull") { mine(P.images)[a[a.length - 1]] = 1; return O("Writing manifest to image destination"); }
    if (v === "build") { var r = opts(a.slice(1), { "-t": 1, "-f": 1, "--tag": 1, "--file": 1 }); var t = r.o["-t"] || r.o["--tag"]; if (!t) return E("Error: 이름(-t)을 붙여 주세요"); var cf = normPath(r.o["-f"] || r.o["--file"] || (normPath(r.rest[0] || ".") + "/Containerfile")); var home = (st.users[who] || {}).home || "/root"; if (r.o["-f"] && cf[0] !== "/") cf = home + "/" + cf; if (!r.o["-f"] && (r.rest[0] || ".") === ".") cf = home + "/Containerfile"; if (!st.files[cf]) return E("Error: no Containerfile or Dockerfile specified or found in context directory"); mine(P.images)["localhost/" + t.replace(/^localhost\//, "")] = 1; return O("COMMIT " + t + "\nSuccessfully tagged localhost/" + t); }
    if (v === "images") return O("REPOSITORY  TAG\n" + Object.keys(mine(P.images)).map(function (i) { return i + "  latest"; }).join("\n"));
    if (v === "run") {
      var r2 = opts(a.slice(1), { "-d": 0, "--name": 1, "-p": 1, "-v": 1, "-e": 1, "-it": 0, "--rm": 0 });
      var img = r2.rest[0]; if (!img) return E("Error: 이미지 이름이 필요해요"); var key = Object.keys(mine(P.images)).filter(function (i) { return i === img || i === "localhost/" + img || i.split("/").pop() === img.split("/").pop(); })[0];
      if (!key) return E("Error: " + img + ": image not known");
      var vols = a.filter(function (x, i) { return a[i - 1] === "-v" || a[i - 1] === "--volume"; });
      for (var k = 0; k < vols.length; k++) { var src = normPath(vols[k].split(":")[0]); if (!isDir(st, src)) return E("Error: statfs " + src + ": no such file or directory"); }
      var name = r2.o["--name"] || "ctr" + Object.keys(mine(P.ctr)).length;
      mine(P.ctr)[name] = { img: key, vols: vols, port: r2.o["-p"] || "", up: 1 };
      return O(hex(name.length * 77, 12));
    }
    if (v === "ps") return O("CONTAINER ID  IMAGE  NAMES\n" + Object.keys(mine(P.ctr)).map(function (n) { return hex(n.length * 77, 12) + "  " + mine(P.ctr)[n].img + "  " + n; }).join("\n"));
    if (v === "stop" || v === "rm") { if (v === "rm") delete mine(P.ctr)[a[a.length - 1]]; return O(a[a.length - 1]); }
    if (v === "generate" && a[1] === "systemd") { var r3 = opts(a.slice(2), { "--name": 1, "--files": 0, "--new": 0 }); var cn = r3.o["--name"] || r3.rest[0]; if (!mine(P.ctr)[cn]) return E("Error: " + cn + " does not refer to a container"); if (!r3.o["--files"]) return O("# container-" + cn + ".service\n[Unit]\n..."); mine(P.units)["container-" + cn] = { en: 0, act: 0 }; return O("/home/" + who + "/container-" + cn + ".service (~/.config/systemd/user/ 로 옮겨 쓰세요)"); }
    return E("podman: 연습 터미널이 모르는 하위 명령 " + v);
  }
  function sudoOk(lines) { return (lines || []).every(function (l) { l = l.trim(); return !l || l[0] === "#" || /^%?[\w.-]+\s+[\w,!]+\s*=\s*(\([\w:, ]+\)\s*)?(NOPASSWD:\s*)?(ALL|\/\S+.*)$/.test(l) || /^Defaults/.test(l); }); }

  /* ───── 한 줄 실행 (파이프, 리디렉션, ;, &&) ───── */
  function run(st, line) {
    line = String(line || "").trim();
    if (!line) return O("");
    /* 편집기 안 */
    if (st.ed) return edLine(st, line);
    var t = lex(line);
    if (!t) return E("bash: 따옴표가 닫히지 않았어요");
    /* ; 와 && 로 나눠서 차례로 */
    var groups = [[]];
    t.forEach(function (x) { if (x === ";;" || x === "&&") groups.push([]); else groups[groups.length - 1].push(x); });
    var outs = [];
    for (var g = 0; g < groups.length; g++) {
      if (!groups[g].length) continue;
      var res = pipeline(st, groups[g]);
      if (res.out) outs.push(res.out);
      if (res.err) return { out: outs.join("\n"), err: true };
      if (res.edit) { st.ed = { file: res.edit.file, buf: [] }; return { out: outs.join("\n"), edit: res.edit }; }
      if (res.info) return { out: outs.join("\n"), info: true };
    }
    return O(outs.join("\n"));
  }
  function pipeline(st, toks) {
    var red = null, ix = toks.indexOf(">"), ix2 = toks.indexOf(">>");
    var at = ix >= 0 ? ix : ix2;
    if (at >= 0) { red = { file: normPath(toks[at + 1]), app: toks[at] === ">>" }; if (!toks[at + 1]) return E("bash: syntax error near unexpected token `newline'"); toks = toks.slice(0, at).concat(toks.slice(at + 2)); }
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
      var e = writeFile(st, red.file, lines, red.app);
      if (e) return E("bash: " + red.file + ": " + e);
      return O("");
    }
    return res;
  }
  /* 편집기: 줄을 쓰면 파일에 더해요. 같은 키(key=)·같은 마운트 지점·같은 지시어(Listen) 줄은 고쳐 써요. :wq 로 저장, :q! 로 버림 */
  function edKey(file, l) {
    var f = l.trim().split(/\s+/);
    if (/\.repo$/.test(file)) { var m = /^([\w.]+)\s*=/.exec(l.trim()); return m ? "k:" + m[1] : null; }
    if (file === "/etc/fstab") return f[1] ? "m:" + f[1] : null;
    if (/^crontab:/.test(file)) return f.length >= 6 ? "c:" + f.slice(5).join(" ") : null;
    if (/httpd\.conf$/.test(file)) return /^(Listen|DocumentRoot|ServerName)$/.test(f[0]) ? "d:" + f[0] : null;
    if (/^\/etc\/auto\./.test(file)) return "a:" + f[0];
    if (/chrony\.conf$/.test(file)) return null;
    var m2 = /^([\w.]+)\s*=/.exec(l.trim()); if (m2 && !/sudoers/.test(file)) return "k:" + m2[1];
    return null;
  }
  function edLine(st, line) {
    var E2 = st.ed, file = E2.file;
    if (/^:(wq!?|x)$|^ZZ$/.test(line)) {
      var base = /^crontab:/.test(file) ? (st.cron[file.slice(8)] || []).slice() : (st.files[file] || []).slice();
      var sec = null;
      E2.buf.forEach(function (l) {
        var mm = /^\[(.+)\]$/.exec(l.trim());
        if (mm) { sec = mm[1]; if (base.indexOf(l.trim()) < 0) base.push(l.trim()); return; }
        var k = edKey(file, l), done = false;
        if (k) {
          var cur = null;
          for (var i = 0; i < base.length; i++) {
            var sm = /^\[(.+)\]$/.exec(base[i].trim()); if (sm) { cur = sm[1]; continue; }
            if (/\.repo$/.test(file) && sec && cur !== sec) continue;
            if (edKey(file, base[i]) === k) { base[i] = l; done = true; break; }
          }
        }
        if (!done) {
          if (/\.repo$/.test(file) && sec) { var end = base.length, inS = false; for (var j = 0; j < base.length; j++) { var s2 = /^\[(.+)\]$/.exec(base[j].trim()); if (s2) { if (inS) { end = j; break; } inS = s2[1] === sec; } } base.splice(end, 0, l); }
          else base.push(l);
        }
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
    return "[" + st.who + "@" + st.host.split(".")[0] + " ~]" + (st.who === "root" ? "#" : "$");
  }

  /* 채점 도우미 */
  var Q = {
    fstab: fstab, ini: ini, repos: repos, reposOk: reposOk, canonDev: canonDev, devSize: devSize, mountOf: mountOf, uuidOf: uuidOf, mib: mib, fmt: fmt,
    isDir: isDir, exists: exists, meta: function (st, p) { return st.paths[normPath(p)] || null; }, fctxFor: fctxFor, cronOk: cronOk, sudoOk: sudoOk, under: under, normPath: normPath, vgFree: vgFree, lex: lex
  };
  var SIM = { fresh: fresh, run: run, prompt: prompt, clone: clone, Q: Q };
  if (typeof module !== "undefined" && module.exports) module.exports = SIM;
  else root.SIM = SIM;
})(this);
