/* 하드 모드 전용 문제 은행 (v19). 기본 레슨 명령을 다시 묻지 않고, 하드에서만 쓰는 새 문제예요.
   유형: scenario 🎯 실전 시나리오 · config 📝 설정 파일 직접 쓰기 · trouble 🚨 장애 해결 · speed ⚡ 기억 속도전
   문제마다 make(r) 이 값(디스크, 크기, 이름, UID, 포트, 시간…)을 무작위로 뽑아서 문제 문구·모범 답안·채점 기준에 같이 넣어요.
   scenario·trouble·speed 는 hard-sim.js 의 가짜 시스템 상태로 채점하고, config 는 필드별로 채점해요.
   hard-sim.js 다음에 불러와야 해요. */
(function (root) {
  "use strict";
  var SIM = root.SIM || (typeof require !== "undefined" ? require("./hard-sim.js") : null);
  var Q = SIM.Q;

  /* ───── 무작위 ───── */
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    function next() { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var r = {
      next: next,
      int: function (a, b) { return a + Math.floor(next() * (b - a + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      pickN: function (arr, n) { var c = arr.slice(), out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(next() * c.length), 1)[0]); return out; },
      shuffle: function (arr) { return r.pickN(arr, arr.length); }
    };
    return r;
  }
  var POOL = {
    disk: ["vdb", "vdc", "sdb", "sdc"],
    vg: ["datavg", "appvg", "vgdata", "storevg", "labvg", "webvg"],
    lv: ["data", "app", "logs", "share", "archive", "media"],
    dir: ["/data", "/srv/app", "/mnt/logs", "/mnt/share", "/archive", "/mnt/media"],
    user: ["kim", "lee", "park", "choi", "jung", "yoon", "alex", "maria", "tom", "sora", "minji", "jisoo"],
    group: ["admins", "devops", "sales", "webteam", "dba", "ops", "audit"],
    port: [8080, 8081, 8888, 8909, 9090, 82, 8001, 8099],
    pw: ["redhat", "flectrag", "atenorth", "trootent", "ablerate", "Pa55w0rd"],
    host: ["node1", "node2", "web01", "db01", "lab7"],
    dom: ["lab.example.com", "domain7.example.com", "example.net"],
    ntp: ["ntp.example.com", "classroom.example.com", "time.lab.example.com", "materials.example.com"],
    tz: ["Asia/Seoul", "Europe/London", "America/Chicago", "Asia/Tokyo"],
    img: ["pdf", "webapp", "ascii2pdf", "monitor", "report"]
  };
  function disk(st, d, size, pend) { st.disks[d] = { size: size, parts: [] }; if (pend) st.pend[d] = pend.slice(); }
  function lvPath(vg, lv) { return "/dev/" + vg + "/" + lv; }
  function svcOn(st, u) { return !!(st.svc[u] && st.svc[u].en && st.svc[u].act); }
  function fstabHas(st, dir, dev, type) { return Q.fstab(st).some(function (f) { return f.dir === dir && f.cdev === dev && (!type || f.type === type); }); }
  function persistMount(st, dir, dev, type) { return st.mounts[dir] === dev && fstabHas(st, dir, dev, type) && st.fs[dev] && st.fs[dev].type === type; }
  function fwHas(st, kind, v) { var k = kind === "port" ? "ports" : "services"; return st.fw.perm[k].indexOf(v) >= 0 && st.fw.rt[k].indexOf(v) >= 0; }
  function editedAfterStart(st, svc, files) { var t = st.started[svc] || -1; return files.every(function (f) { return !st.mtime || !st.mtime[f] || st.mtime[f] <= t; }); }
  function fileLines(st, f) { return (st.files[f] || []).map(function (l) { return l.trim().split(/\s+/).join(" "); }); }
  function stdPw(st, u, pw) { return st.users[u] && st.users[u].pw === pw; }
  function cronHas(st, u, time, cmd) { return (st.cron[u] || []).some(function (l) { var f = l.trim().split(/\s+/); return f.slice(0, 5).join(" ") === time && f.slice(5).join(" ") === cmd; }); }
  var DOW = { 0: "일", 1: "월", 2: "화", 3: "수", 4: "목", 5: "금", 6: "토" };

  /* ───── 문제 목록 ───── */
  var BANK = [];
  function P(n, type, id, title, make) { BANK.push({ n: n, type: type, id: "h" + n + "-" + id, title: title, make: make }); }

  /* ═════ 1 네트워크 ═════ */
  P(1, "scenario", "net-static", "고정 IP 서버 만들기", function (r) {
    var h = r.pick(POOL.host) + "." + r.pick(POOL.dom), o = r.int(20, 220), ip = "172.25.250." + o, gw = "172.25.250.254", dns = r.pick(["172.25.250.254", "8.8.8.8", "168.126.63.1"]);
    return { cond: ["호스트 이름을 " + h + " 로 영구 설정", "연결 ens160 을 수동(manual) IPv4 " + ip + "/24 로", "게이트웨이 " + gw + ", DNS " + dns, "설정을 바로 적용할 것"],
      goals: [{ t: "호스트 이름", ok: function (st) { return st.host === h; } }, { t: "IP·방식", ok: function (st) { var u = st.nm.ens160.cfg || st.nm.ens160.up; return u["ipv4.method"] === "manual" && u["ipv4.addresses"] === ip + "/24"; } },
        { t: "게이트웨이·DNS", ok: function (st) { var u = st.nm.ens160.cfg || st.nm.ens160.up; return u["ipv4.gateway"] === gw && u["ipv4.dns"] === dns; } },
        { t: "적용", ok: function (st) { var u = st.nm.ens160.up; return u["ipv4.method"] === "manual" && u["ipv4.addresses"] === ip + "/24" && u["ipv4.gateway"] === gw && u["ipv4.dns"] === dns; } }],
      model: ["hostnamectl set-hostname " + h, "nmcli con mod ens160 ipv4.addresses " + ip + "/24 ipv4.gateway " + gw + " ipv4.dns " + dns + " ipv4.method manual", "nmcli con up ens160"],
      alts: [["nmcli con mod ens160 ipv4.method manual ipv4.addresses " + ip + "/24", "nmcli con mod ens160 ipv4.gateway " + gw, "nmcli con mod ens160 ipv4.dns " + dns, "nmcli con up ens160", "nmcli general hostname " + h]],
      hint: "이름은 hostnamectl, 주소는 nmcli connection modify 로 바꾸고 connection up 으로 적용해요." };
  });
  P(1, "config", "hosts", "/etc/hosts 에 서버 등록", function (r) {
    var h = r.pick(POOL.host), d = r.pick(POOL.dom), ip = "172.25.250." + r.int(10, 200);
    return { file: "/etc/hosts", cond: [ip + " 를 " + h + "." + d + " 와 짧은 이름 " + h + " 로 찾을 수 있게 한 줄을 쓰세요"], pre: ["127.0.0.1   localhost localhost.localdomain"],
      expect: [[ip, h + "." + d, h]], model: [ip + "  " + h + "." + d + "  " + h], hint: "/etc/hosts 는 'IP 긴이름 짧은이름' 순서예요." };
  });
  P(1, "trouble", "net-down", "재부팅하면 IP 가 사라져요", function (r) {
    var ip = "172.25.250." + r.int(20, 200), gw = "172.25.250." + r.pick([1, 254, 250]);
    return { cond: ["서버를 다시 켜면 주소가 DHCP 로 바뀌고 게이트웨이도 비어 있다는 신고예요. 고정 주소는 " + ip + "/24, 게이트웨이 " + gw + " 이어야 해요."],
      setup: function (st) { st.nm.ens160.up = { "ipv4.method": "auto", "ipv4.addresses": ip + "/24", "ipv4.gateway": "", "ipv4.dns": "172.25.250.254", "connection.autoconnect": "yes" }; },
      diag: ["nmcli con show ens160", "ip route"],
      goals: [{ t: "방식이 manual", ok: function (st) { return st.nm.ens160.up["ipv4.method"] === "manual" && st.nm.ens160.up["ipv4.addresses"] === ip + "/24"; } }, { t: "게이트웨이", ok: function (st) { return st.nm.ens160.up["ipv4.gateway"] === gw; } }],
      model: ["nmcli con mod ens160 ipv4.method manual ipv4.gateway " + gw, "nmcli con up ens160"],
      hint: "nmcli con show 에서 ipv4.method 와 ipv4.gateway 를 보세요. 고친 뒤엔 connection up 으로 적용해요." };
  });
  P(1, "speed", "net-speed", "네트워크 3줄 속도전", function (r) {
    var h = r.pick(POOL.host) + "." + r.pick(POOL.dom), dns = r.pick(["172.25.250.254", "8.8.8.8"]);
    return { time: 45, cond: ["호스트 이름 " + h + ", ens160 의 DNS 를 " + dns + " 로 바꾸고 바로 적용"],
      goals: [{ t: "호스트 이름", ok: function (st) { return st.host === h; } }, { t: "DNS 설정", ok: function (st) { return (st.nm.ens160.cfg || st.nm.ens160.up)["ipv4.dns"] === dns; } }, { t: "적용", ok: function (st) { return st.nm.ens160.up["ipv4.dns"] === dns; } }],
      model: ["hostnamectl set-hostname " + h, "nmcli con mod ens160 ipv4.dns " + dns, "nmcli con up ens160"], hint: "set-hostname, con mod … ipv4.dns, con up" };
  });

  /* ═════ 2 저장소 ═════ */
  P(2, "config", "repo-file", "저장소 파일 통째로 쓰기", function (r) {
    var host = r.pick(["content.example.com", "classroom.lab.example.com", "repo.example.net"]), id = r.pick(["BaseOS", "base", "rhel9-base"]);
    var url = "http://" + host + "/rhel9.0/x86_64/dvd/BaseOS";
    return { file: "/etc/yum.repos.d/base.repo", cond: ["저장소 ID " + id + ", 주소 " + url + " 인 저장소를 켜고 서명 검사는 끄세요 (name 줄 포함 5줄)"], pre: [],
      expect: [["[" + id + "]"], [/^name=.+/], ["baseurl=" + url], ["enabled=1"], ["gpgcheck=0"]],
      model: ["[" + id + "]", "name=" + id, "baseurl=" + url, "enabled=1", "gpgcheck=0"], norm: function (l) { return l.replace(/\s*=\s*/, "="); }, hint: "[ID] 다음 줄에 name=, baseurl=, enabled=1, gpgcheck=0" };
  });
  P(2, "scenario", "repo-install", "저장소 두 개 등록하고 설치까지", function (r) {
    var host = r.pick(["content.example.com", "classroom.lab.example.com"]), pkg = r.pick(["httpd", "autofs"]), base = "http://" + host + "/rhel9/x86_64/dvd/";
    return { cond: ["BaseOS: " + base + "BaseOS", "AppStream: " + base + "AppStream", "두 저장소를 쓰도록 등록하고 " + pkg + " 를 설치", "설치한 서비스를 지금 켜고 부팅 때도 켜지게"],
      setup: function (st) { st.files["/etc/yum.repos.d/redhat.repo"] = []; },
      goals: [{ t: "BaseOS", ok: function (st) { return Q.reposOk(st, "BaseOS"); } }, { t: "AppStream", ok: function (st) { return Q.reposOk(st, "AppStream"); } }, { t: pkg + " 설치", ok: function (st) { return st.pkgs[pkg] === 1; } }, { t: "서비스 켬", ok: function (st) { return svcOn(st, pkg); } }],
      model: ["dnf config-manager --add-repo " + base + "BaseOS", "dnf config-manager --add-repo " + base + "AppStream", "dnf install -y " + pkg, "systemctl enable --now " + pkg],
      alts: [["vi /etc/yum.repos.d/lab.repo", "[BaseOS]", "name=BaseOS", "baseurl=" + base + "BaseOS", "enabled=1", "gpgcheck=0", "[AppStream]", "name=AppStream", "baseurl=" + base + "AppStream", "enabled=1", "gpgcheck=0", ":wq", "dnf install -y " + pkg, "systemctl start " + pkg, "systemctl enable " + pkg]],
      hint: "dnf config-manager --add-repo 를 두 번, 그다음 설치하고 enable --now." };
  });
  P(2, "trouble", "repo-broken", "dnf install 이 실패해요", function (r) {
    var host = r.pick(["content.example.com", "classroom.lab.example.com"]), base = "http://" + host + "/rhel9/x86_64/dvd/", pk = r.pick(["tree", "zsh", "lsof", "tmux", "rsync"]);
    return { cond: ["dnf install 이 'There are no enabled repositories' 로 실패해요. /etc/yum.repos.d/lab.repo 를 확인하세요. 원인을 고친 뒤 " + pk + " 패키지를 설치하세요."],
      setup: function (st) { st.files["/etc/yum.repos.d/lab.repo"] = ["[BaseOS]", "name=BaseOS", "baseurl=" + base + "BaseOS", "enabled=0", "gpgcheck=0", "[AppStream]", "name=AppStream", "baseurl=" + base + "Appstream", "enabled=1", "gpgcheck=0"]; st.paths["/etc/yum.repos.d/lab.repo"] = { d: 0, o: "root", g: "root", m: "644" }; },
      diag: ["cat /etc/yum.repos.d/lab.repo"],
      goals: [{ t: "BaseOS 가 꺼져 있음", ok: function (st) { var x = Q.repos(st).BaseOS; return x && x.enabled !== "0"; } }, { t: "AppStream 주소 오타", ok: function (st) { var x = Q.repos(st).AppStream; return x && /\/AppStream\/?$/.test(x.baseurl || ""); } }, { t: pk + " 설치", ok: function (st) { return st.pkgs[pk] === 1; }, final: true }],
      model: ["sed -i 's/enabled=0/enabled=1/' /etc/yum.repos.d/lab.repo", "sed -i 's/Appstream/AppStream/' /etc/yum.repos.d/lab.repo", "dnf install -y " + pk],
      alts: [["vi /etc/yum.repos.d/lab.repo", "[BaseOS]", "enabled=1", "[AppStream]", "baseurl=" + base + "AppStream", ":wq", "dnf install -y " + pk]],
      hint: "enabled 값과 baseurl 의 대소문자를 보세요. 리눅스 주소는 대소문자를 가려요." };
  });
  P(2, "speed", "repo-speed", "저장소 등록 속도전", function (r) {
    var base = "http://" + r.pick(["content.example.com", "repo.lab.example.com"]) + "/rhel9/x86_64/dvd/";
    return { time: 40, cond: [base + "BaseOS 와 " + base + "AppStream 을 등록하고 vim-enhanced 설치"],
      setup: function (st) {},
      goals: [{ t: "BaseOS", ok: function (st) { return JSON.stringify(Q.repos(st)).indexOf("BaseOS\"") >= 0; } }, { t: "AppStream", ok: function (st) { return Q.reposOk(st); } }, { t: "설치", ok: function (st) { return st.pkgs["vim-enhanced"] === 1; } }],
      model: ["dnf config-manager --add-repo " + base + "BaseOS", "dnf config-manager --add-repo " + base + "AppStream", "dnf install -y vim-enhanced"], hint: "config-manager --add-repo 두 번" };
  });

  /* ═════ 3 사용자 ═════ */
  P(3, "speed", "user-speed", "계정 4줄 속도전", function (r) {
    var u = r.pick(POOL.user), uid = r.int(1500, 4999), g = r.pick(POOL.group), pw = r.pick(POOL.pw), days = r.pick([30, 60, 90]);
    return { time: 45, cond: ["사용자 " + u + " 을 만들고 UID " + uid + ", 보조 그룹 " + g + ", 비밀번호 " + pw + ", " + days + "일마다 비밀번호 변경"],
      setup: function (st) { st.groups[g] = { gid: 3000 }; },
      goals: [{ t: "UID·그룹", ok: function (st) { var U = st.users[u]; return U && U.uid === uid && U.groups.indexOf(g) >= 0; } }, { t: "비밀번호", ok: function (st) { return stdPw(st, u, pw); } }, { t: days + "일", ok: function (st) { return st.users[u] && st.users[u].max === days; } }],
      model: ["useradd -u " + uid + " -G " + g + " " + u, "echo " + pw + " | passwd --stdin " + u, "chage -M " + days + " " + u],
      alts: [["useradd -G " + g + " -u " + uid + " " + u, "echo " + u + ":" + pw + " | chpasswd", "passwd -x " + days + " " + u]], hint: "useradd -u -G, passwd --stdin, chage -M" };
  });
  P(3, "scenario", "user-svc", "서비스 계정 만들기", function (r) {
    var u = r.pick(["appsvc", "backup", "monitor", "reporter"]), uid = r.int(800, 990), home = "/srv/" + u;
    return { cond: ["시스템 계정 " + u + " (UID " + uid + ")", "로그인 셸은 /sbin/nologin", "홈 폴더는 " + home, "설명(comment)은 'App Service'"],
      goals: [{ t: "UID", ok: function (st) { return st.users[u] && st.users[u].uid === uid; } }, { t: "셸", ok: function (st) { return st.users[u] && st.users[u].shell === "/sbin/nologin"; } }, { t: "홈", ok: function (st) { return st.users[u] && st.users[u].home === home && Q.isDir(st, home); } }, { t: "설명", ok: function (st) { return st.users[u] && st.users[u].comment === "App Service"; } }],
      model: ["useradd -u " + uid + " -s /sbin/nologin -d " + home + " -c 'App Service' " + u],
      alts: [["useradd -c \"App Service\" -d " + home + " -u " + uid + " " + u, "usermod -s /sbin/nologin " + u]], hint: "useradd 의 -u, -s, -d, -c 를 한 줄에" };
  });
  P(3, "trouble", "user-login", "사용자가 로그인을 못 해요", function (r) {
    var u = r.pick(POOL.user);
    return { cond: [u + " 가 로그인할 수 없다고 해요. 계정 설정을 확인하고 고치세요 (비밀번호는 그대로 둬요)."],
      setup: function (st) { st.users[u] = { uid: 2100, gid: u, groups: [], shell: "/sbin/nologin", pw: "x", home: "/home/" + u, max: 99999, lock: true }; st.groups[u] = { gid: 2100 }; },
      diag: ["getent passwd " + u, "passwd -S " + u],
      goals: [{ t: "셸이 nologin", ok: function (st) { return st.users[u].shell === "/bin/bash"; } }, { t: "계정 잠김", ok: function (st) { return !st.users[u].lock && st.users[u].pw === "x"; } }],
      model: ["usermod -s /bin/bash " + u, "usermod -U " + u], alts: [["passwd -u " + u, "usermod -s /bin/bash " + u]], hint: "getent passwd 의 마지막 칸(셸)과 passwd -S 의 LK(잠김)를 보세요." };
  });
  P(3, "config", "login-defs", "/etc/login.defs 비밀번호 정책", function (r) {
    var mx = r.pick([60, 90, 120]), mn = r.pick([1, 2, 7]), wn = r.pick([7, 10, 14]);
    return { file: "/etc/login.defs", cond: ["새 사용자 기본값: 비밀번호 최대 " + mx + "일, 최소 " + mn + "일, 만료 " + wn + "일 전 경고 (3줄)"], pre: ["# Password aging controls:"],
      expect: [["PASS_MAX_DAYS", String(mx)], ["PASS_MIN_DAYS", String(mn)], ["PASS_WARN_AGE", String(wn)]],
      model: ["PASS_MAX_DAYS   " + mx, "PASS_MIN_DAYS   " + mn, "PASS_WARN_AGE   " + wn], hint: "PASS_MAX_DAYS, PASS_MIN_DAYS, PASS_WARN_AGE" };
  });

  /* ═════ 4 그룹 ═════ */
  P(4, "scenario", "team", "팀 계정 한 번에", function (r) {
    var g = r.pick(POOL.group), gid = r.int(3000, 3999), us = r.pickN(POOL.user, 3), pw = r.pick(POOL.pw);
    return { cond: ["그룹 " + g + " (GID " + gid + ")", us[0] + ", " + us[1] + " 은 " + g + " 를 보조 그룹으로", us[2] + " 은 대화형 셸 없음, " + g + " 아님", "세 사람 비밀번호 모두 " + pw],
      goals: [{ t: "그룹", ok: function (st) { return st.groups[g] && st.groups[g].gid === gid; } }, { t: us[0] + " 그룹", ok: function (st) { return st.users[us[0]] && st.users[us[0]].groups.indexOf(g) >= 0; } }, { t: us[1] + " 그룹", ok: function (st) { return st.users[us[1]] && st.users[us[1]].groups.indexOf(g) >= 0; } },
        { t: us[2] + " 셸", ok: function (st) { var U = st.users[us[2]]; return U && U.shell === "/sbin/nologin" && U.groups.indexOf(g) < 0; } }, ].concat(us.map(function (u) { return { t: u + " 비밀번호", ok: function (st) { return stdPw(st, u, pw); } }; })),   /* 사람마다 ✓ (v70) */
      model: ["groupadd -g " + gid + " " + g, "useradd -G " + g + " " + us[0], "useradd -G " + g + " " + us[1], "useradd -s /sbin/nologin " + us[2], "echo " + pw + " | passwd --stdin " + us[0], "echo " + pw + " | passwd --stdin " + us[1], "echo " + pw + " | passwd --stdin " + us[2]],
      alts: [["groupadd -g " + gid + " " + g, "useradd " + us[0], "useradd " + us[1], "useradd -s /sbin/nologin " + us[2], "usermod -aG " + g + " " + us[0], "gpasswd -a " + us[1] + " " + g, "echo " + us[0] + ":" + pw + " | chpasswd", "echo " + us[1] + ":" + pw + " | chpasswd", "echo " + us[2] + ":" + pw + " | chpasswd"]],
      hint: "groupadd -g 먼저, useradd -G 와 -s /sbin/nologin, 비밀번호는 passwd --stdin" };
  });
  P(4, "trouble", "lost-group", "그룹 권한이 갑자기 사라졌어요", function (r) {
    var u = r.pick(POOL.user), gs = r.pickN(POOL.group, 2);
    return { cond: [u + " 가 어제 usermod 를 한 뒤로 " + gs[0] + " 폴더에 못 들어간대요. " + u + " 는 " + gs[0] + " 와 " + gs[1] + " 둘 다 보조 그룹이어야 하고, 계정 만료일도 없어야 해요."],
      setup: function (st) { st.groups[gs[0]] = { gid: 3101 }; st.groups[gs[1]] = { gid: 3102 }; st.users[u] = { uid: 2201, gid: u, groups: [gs[1]], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999, lock: false, expire: "2026-01-01" }; st.groups[u] = { gid: 2201 }; },
      diag: ["id " + u, "chage -l " + u],
      goals: [{ t: gs[0] + " 빠짐", ok: function (st) { var G = st.users[u].groups; return G.indexOf(gs[0]) >= 0 && G.indexOf(gs[1]) >= 0; } }, { t: "계정 만료", ok: function (st) { return st.users[u].expire === "-1" || st.users[u].expire === "" ; } }],
      model: ["usermod -aG " + gs[0] + " " + u, "chage -E -1 " + u], alts: [["gpasswd -a " + u + " " + gs[0], "usermod -e '' " + u]], hint: "usermod -G 를 -a 없이 쓰면 다른 보조 그룹이 지워져요. 만료일은 chage -l 로 봐요." };
  });
  P(4, "speed", "group-speed", "그룹 추가 속도전", function (r) {
    var g = r.pick(POOL.group), us = r.pickN(POOL.user, 2);
    return { time: 35, cond: ["그룹 " + g + " 를 만들고, 이미 있는 " + us[0] + ", " + us[1] + " 을 원래 그룹은 그대로 둔 채 " + g + " 에 추가"],
      setup: function (st) { us.forEach(function (u, i) { st.users[u] = { uid: 2300 + i, gid: u, groups: ["wheel"], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2300 + i }; }); },
      goals: [{ t: "그룹", ok: function (st) { return !!st.groups[g]; } }, { t: us[0], ok: function (st) { return st.users[us[0]].groups.join() === "wheel," + g; } }, { t: us[1], ok: function (st) { return st.users[us[1]].groups.join() === "wheel," + g; } }],
      model: ["groupadd " + g, "usermod -aG " + g + " " + us[0], "usermod -aG " + g + " " + us[1]], hint: "-a 를 빼먹으면 wheel 이 사라져요" };
  });
  P(4, "scenario", "user-expire", "계약직 계정", function (r) {
    var u = r.pick(POOL.user), d = "2027-0" + r.int(1, 9) + "-" + r.pick(["01", "15", "28"]), g = r.pick(POOL.group);
    return { cond: ["계약직 " + u + " 계정: 기본 그룹은 이미 있는 " + g, "계정 만료일 " + d, "첫 로그인 때 비밀번호를 바꾸게 할 것"],
      setup: function (st) { st.groups[g] = { gid: 3200 }; },
      goals: [{ t: "기본 그룹", ok: function (st) { return st.users[u] && st.users[u].gid === g; } }, { t: "만료일", ok: function (st) { return st.users[u] && st.users[u].expire === d; } }, { t: "첫 로그인 변경", ok: function (st) { return st.users[u] && st.users[u].mustChange; } }],
      model: ["useradd -g " + g + " -e " + d + " " + u, "chage -d 0 " + u], alts: [["useradd -g " + g + " " + u, "chage -E " + d + " " + u, "passwd -e " + u]], hint: "기본 그룹은 소문자 -g, 만료일은 -e 또는 chage -E, 강제 변경은 chage -d 0" };
  });

  /* ═════ 5 폴더 권한 ═════ */
  P(5, "scenario", "shared-dir", "팀 공유 폴더", function (r) {
    var g = r.pick(POOL.group), d = "/" + r.pick(["shared", "team", "common", "projects"]) + "/" + g;
    return { cond: [d + " 폴더를 만들 것", "그룹 소유자 " + g + ", 주인 root", g + " 만 읽기·쓰기·들어가기, 다른 사람은 아무것도 못 함", "안에 만든 파일은 자동으로 그룹이 " + g],
      setup: function (st) { st.groups[g] = { gid: 3300 }; },
      goals: [{ t: "폴더", ok: function (st) { return Q.isDir(st, d); } }, { t: "그룹", ok: function (st) { var M = Q.meta(st, d); return M && M.g === g && M.o === "root"; } }, { t: "권한 770", ok: function (st) { var M = Q.meta(st, d); return M && M.g === g && /^2?770$/.test(M.m) && M.m.slice(-3) === "770"; } }, { t: "SetGID", ok: function (st) { var M = Q.meta(st, d); return M && M.g === g && M.m.length === 4 && /^[2367]/.test(M.m); } }],
      model: ["mkdir -p " + d, "chgrp " + g + " " + d, "chmod 2770 " + d], alts: [["mkdir -p " + d, "chown root:" + g + " " + d, "chmod 770 " + d, "chmod g+s " + d], ["mkdir -p -m 2770 " + d, "chown :" + g + " " + d]], hint: "그룹은 chgrp, 권한은 2770 (2 = SetGID)" };
  });
  P(5, "scenario", "acl", "한 사람만 더 쓰게 (ACL)", function (r) {
    var u = r.pick(POOL.user), u2 = r.pick(POOL.user.filter(function (x) { return x !== u; })), f = "/var/tmp/" + r.pick(["report.txt", "notes.cfg", "fstab.copy"]);
    return { cond: [f + " 은 root 소유, 그룹 root", u + " 는 읽기·쓰기 가능", u2 + " 는 읽기·쓰기·실행 모두 불가", "다른 사람은 읽기만"],
      setup: function (st) { [u, u2].forEach(function (x, i) { st.users[x] = { uid: 2400 + i, gid: x, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + x, max: 99999 }; st.groups[x] = { gid: 2400 + i }; }); st.paths["/var/tmp"] = { d: 1, o: "root", g: "root", m: "1777" }; st.paths[f] = { d: 0, o: "root", g: "root", m: "644" }; st.files[f] = ["…"]; },
      goals: [{ t: u + " rw", ok: function (st) { var M = Q.meta(st, f); return M && M.acl && M.acl["user:" + u] === "rw-" && M.m.slice(-1) === "4"; } }, { t: u2 + " ---", ok: function (st) { var M = Q.meta(st, f); return M && M.acl && M.acl["user:" + u2] === "---" && M.m.slice(-1) === "4"; } }],   /* "다른 사람은 읽기만"은 처음부터 맞으므로 따로 세지 않고 함께 지킴 (v71) */
      model: ["setfacl -m u:" + u + ":rw " + f, "setfacl -m u:" + u2 + ":- " + f], alts: [["setfacl -m u:" + u + ":rw-," + "u:" + u2 + ":--- " + f]], hint: "setfacl -m u:이름:권한 파일. 아무 권한 없음은 - 또는 ---" };
  });
  P(5, "trouble", "dir-write", "팀원이 파일을 못 만들어요", function (r) {
    var g = r.pick(POOL.group), d = "/srv/" + g;
    return { cond: [g + " 팀원이 " + d + " 에 파일을 만들 수 없고, 만들어진 파일 그룹도 제각각이래요."],
      setup: function (st) { st.groups[g] = { gid: 3400 }; st.groups.users = { gid: 100 }; st.paths[d] = { d: 1, o: "root", g: "users", m: "750" }; },
      diag: ["ls -ld " + d],
      goals: [{ t: "그룹 소유자", ok: function (st) { return Q.meta(st, d).g === g; } }, { t: "쓰기 + SetGID", ok: function (st) { var m = Q.meta(st, d).m; return m.length === 4 && /^[2367]/.test(m) && (parseInt(m.slice(-2, -1), 8) & 3) === 3; } }],
      model: ["chgrp " + g + " " + d, "chmod 2770 " + d], alts: [["chown :" + g + " " + d, "chmod g+ws " + d]], hint: "ls -ld 로 그룹과 g 권한을 보세요. 그룹 상속은 SetGID(g+s)" };
  });
  P(5, "speed", "perm-speed", "권한 속도전", function (r) {
    var u = r.pick(POOL.user), d = "/" + r.pick(["drop", "inbox", "upload"]);
    return { time: 35, cond: [d + " 폴더: 주인 " + u + ", 누구나 쓰기 가능하지만 남의 파일은 못 지우게 (권한 1777)"],
      setup: function (st) { st.users[u] = { uid: 2500, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2500 }; },
      goals: [{ t: "폴더", ok: function (st) { return Q.isDir(st, d); } }, { t: "주인", ok: function (st) { return Q.meta(st, d) && Q.meta(st, d).o === u; } }, { t: "1777", ok: function (st) { return Q.meta(st, d) && Q.meta(st, d).m === "1777"; } }],
      model: ["mkdir " + d, "chown " + u + " " + d, "chmod 1777 " + d], alts: [["mkdir " + d, "chmod 777 " + d, "chmod +t " + d, "chown " + u + ": " + d]], hint: "스티키 비트는 1 (또는 +t)" };
  });

  /* ═════ 6 예약 작업 ═════ */
  P(6, "config", "cron-line", "crontab 한 줄 쓰기", function (r) {
    var u = r.pick(POOL.user), m = r.int(0, 59), hh = r.int(0, 23), dw = r.pick([[1, 5], [0, 0], [6, 6], [1, 1]]), cmd = r.pick(["/usr/bin/echo hello", "/usr/local/bin/backup.sh", "/usr/bin/df -h"]);
    var dws = dw[0] === dw[1] ? String(dw[0]) : dw[0] + "-" + dw[1], desc = dw[0] === dw[1] ? "매주 " + DOW[dw[0]] + "요일" : "평일(월~금)";
    return { file: "crontab -e -u " + u, cond: [desc + " " + hh + "시 " + m + "분에 " + cmd + " 실행"], pre: [],
      expect: [[String(m), String(hh), "*", "*", dw[0] === dw[1] ? [dws, ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][dw[0]], dw[0] === 0 ? "7" : dws] : [dws, "mon-fri", "1,2,3,4,5"], { rest: cmd }]],
      model: [m + " " + hh + " * * " + dws + " " + cmd], hint: "분 시 일 월 요일 명령 (요일: 0=일, 1=월 … 6=토)" };
  });
  P(6, "scenario", "cron-user", "다른 사용자 예약 작업", function (r) {
    var u = r.pick(POOL.user), every = r.pick([5, 10, 15, 30]), cmd = "/usr/bin/logger " + r.pick(["EX200 in progress", "hello-cron", "check"]);
    return { cond: [u + " 계정으로 " + every + "분마다 " + cmd.replace("/usr/bin/", "") + " 실행 (/usr/bin/logger 사용)", "crond 가 지금 켜져 있고 부팅 때도 켜질 것"],
      setup: function (st) { st.users[u] = { uid: 2600, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2600 }; st.svc.crond = { en: 0, act: 0 }; },
      goals: [{ t: "예약", ok: function (st) { return cronHas(st, u, "*/" + every + " * * * *", cmd); } }, { t: "crond", ok: function (st) { return svcOn(st, "crond"); } }],
      model: ["crontab -e -u " + u, "*/" + every + " * * * * " + cmd, ":wq", "systemctl enable --now crond"],
      alts: [["systemctl start crond", "systemctl enable crond", "su - " + u, "crontab -e", "*/" + every + " * * * * " + cmd, ":wq", "exit"]], hint: "crontab -e -u 사용자, */N 은 N분마다" };
  });
  P(6, "trouble", "cron-dead", "예약 작업이 안 돌아요", function (r) {
    var u = r.pick(POOL.user), hh = r.int(1, 22), m = r.int(0, 59);
    return { cond: [u + " 의 '매일 " + hh + ":" + (m < 10 ? "0" : "") + m + " /usr/local/bin/sync.sh' 가 실행되지 않아요."],
      setup: function (st) { st.users[u] = { uid: 2610, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2610 }; st.svc.crond = { en: 0, act: 0 }; st.cron[u] = [m + " " + (hh + 12 > 23 ? hh - 1 : hh + 12) + " * * * /usr/local/bin/sync.sh"]; },
      diag: ["systemctl status crond", "crontab -l -u " + u],
      goals: [{ t: "crond 꺼짐", ok: function (st) { return svcOn(st, "crond"); } }, { t: "시간이 다름", ok: function (st) { return (st.cron[u] || []).length === 1 && cronHas(st, u, m + " " + hh + " * * *", "/usr/local/bin/sync.sh"); } }],
      model: ["systemctl enable --now crond", "crontab -e -u " + u, m + " " + hh + " * * * /usr/local/bin/sync.sh", ":wq"], hint: "crond 상태와 crontab -l 의 '시' 칸을 보세요. 같은 명령 줄을 다시 쓰면 고쳐져요." };
  });
  P(6, "speed", "cron-speed", "cron 시간 칸 속도전", function (r) {
    var u = r.pick(POOL.user);
    return { time: 50, cond: [u + " 의 crontab 에 세 줄", "1) 매시 정각 /bin/date", "2) 매월 1일 3시 30분 /bin/backup", "3) 평일 9시 /bin/report"],
      setup: function (st) { st.users[u] = { uid: 2620, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2620 }; },
      goals: [{ t: "1", ok: function (st) { return cronHas(st, u, "0 * * * *", "/bin/date"); } }, { t: "2", ok: function (st) { return cronHas(st, u, "30 3 1 * *", "/bin/backup"); } }, { t: "3", ok: function (st) { return cronHas(st, u, "0 9 * * 1-5", "/bin/report"); } }],
      model: ["crontab -e -u " + u, "0 * * * * /bin/date", "30 3 1 * * /bin/backup", "0 9 * * 1-5 /bin/report", ":wq"], hint: "분 시 일 월 요일" };
  });

  /* ═════ 7 시간 ═════ */
  P(7, "config", "chrony", "chrony.conf 시간 서버", function (r) {
    var s = r.pick(POOL.ntp);
    return { file: "/etc/chrony.conf", cond: ["기본 pool 줄은 지우고(# 처리) " + s + " 를 빠르게 첫 동기화(iburst)하는 시간 서버로 (2줄)"], pre: ["pool 2.rhel.pool.ntp.org iburst", "driftfile /var/lib/chrony/drift"],
      expect: [["#pool", "2.rhel.pool.ntp.org", "iburst"], ["server", s, "iburst"]], norm: function (l) { return l.replace(/^#\s*/, "#"); },
      model: ["#pool 2.rhel.pool.ntp.org iburst", "server " + s + " iburst"], hint: "주석은 맨 앞 #, 서버 줄은 server 이름 iburst" };
  });
  P(7, "scenario", "ntp-sync", "시간 서버와 동기화", function (r) {
    var s = r.pick(POOL.ntp), tz = r.pick(POOL.tz);
    return { cond: ["시간대 " + tz, "시간 서버 " + s + " 와 동기화 (설정 파일에 server 줄)", "chronyd 가 새 설정으로 돌고 부팅 때도 켜질 것"],
      setup: function (st) { st.svc.chronyd = { en: 0, act: 1 }; },
      goals: [{ t: "시간대", ok: function (st) { return st.tz === tz; } }, { t: "server 줄", ok: function (st) { return fileLines(st, "/etc/chrony.conf").some(function (l) { return new RegExp("^server " + s.replace(/\./g, "\\.") + "( |$)").test(l); }); } },
        { t: "새 설정으로 재시작", re: true, ok: function (st) { return svcOn(st, "chronyd") && editedAfterStart(st, "chronyd", ["/etc/chrony.conf"]); } }],
      model: ["timedatectl set-timezone " + tz, "echo 'server " + s + " iburst' >> /etc/chrony.conf", "systemctl restart chronyd", "systemctl enable chronyd"],
      alts: [["vi /etc/chrony.conf", "server " + s + " iburst", ":wq", "systemctl enable chronyd", "systemctl restart chronyd", "timedatectl set-timezone " + tz]], hint: "설정을 바꾼 뒤엔 restart. enable 은 따로" };
  });
  P(7, "trouble", "ntp-off", "시간이 계속 어긋나요", function (r) {
    var s = r.pick(POOL.ntp);
    return { cond: ["chronyc sources 에 서버가 '^?' 로 나오고 시간이 맞지 않아요. 회사 시간 서버는 " + s + " 예요."],
      setup: function (st) { st.svc.chronyd = { en: 0, act: 0 }; st.files["/etc/chrony.conf"] = ["server " + s.replace(/\.com$/, ".con") + " iburst", "driftfile /var/lib/chrony/drift"]; },
      diag: ["systemctl status chronyd", "cat /etc/chrony.conf"],
      goals: [{ t: "서버 이름 오타", ok: function (st) { var L = fileLines(st, "/etc/chrony.conf"); return L.some(function (l) { return l.split(" ")[1] === s; }) && !L.some(function (l) { return /\.con( |$)/.test(l); }); } }, { t: "chronyd 꺼짐", re: true, ok: function (st) { return svcOn(st, "chronyd") && editedAfterStart(st, "chronyd", ["/etc/chrony.conf"]); } }],
      model: ["sed -i 's/^server .*/server " + s + " iburst/' /etc/chrony.conf", "systemctl enable --now chronyd"], alts: [["sed -i 's/example.con/example.com/' /etc/chrony.conf", "systemctl enable chronyd", "systemctl restart chronyd"]], hint: "설정 파일의 서버 이름 끝과 chronyd 상태를 보세요." };
  });
  P(7, "speed", "time-speed", "시간 설정 속도전", function (r) {
    var tz = r.pick(POOL.tz);
    return { time: 30, cond: ["시간대 " + tz + ", NTP 동기화 켜기, chronyd 켜고 부팅 때도"], setup: function (st) { st.ntp = false; st.svc.chronyd = { en: 0, act: 0 }; },
      goals: [{ t: "시간대", ok: function (st) { return st.tz === tz; } }, { t: "NTP", ok: function (st) { return st.ntp; } }, { t: "chronyd", ok: function (st) { return svcOn(st, "chronyd"); } }],
      model: ["timedatectl set-timezone " + tz, "timedatectl set-ntp true", "systemctl enable --now chronyd"], hint: "timedatectl set-timezone, set-ntp" };
  });

  /* ═════ 8 압축 ═════ */
  var COMP = [["gzip", "z", ".tar.gz"], ["bzip2", "j", ".tar.bz2"], ["xz", "J", ".tar.xz"]];
  P(8, "scenario", "tar-make", "보관 파일 만들기", function (r) {
    var c = r.pick(COMP), src = r.pick(["/etc", "/usr/local", "/var/log", "/home"]), out = "/root/" + r.pick(["backup", "archive", "etc-save", "snap"]) + c[2];
    return { cond: [src + " 전체를 " + c[0] + " 로 압축", "결과 파일은 " + out],
      setup: function (st) { if (!Q.exists(st, src)) st.paths[src] = { d: 1, o: "root", g: "root", m: "755" }; },
      goals: [{ t: "파일", ok: function (st) { var M = Q.meta(st, out); return M && M.tar && M.tar.src.indexOf(src) >= 0; } }, { t: c[0] + " 압축", ok: function (st) { var M = Q.meta(st, out); return M && M.tar && M.tar.comp === c[0]; } }],
      model: ["tar -c" + c[1] + "f " + out + " " + src], alts: [["tar cv" + c[1] + "f " + out + " " + src], ["tar --create --" + c[0] + " --file " + out + " " + src]], hint: "c 만들기 + " + c[1] + " (" + c[0] + ") + f 파일" };
  });
  P(8, "scenario", "tar-extract", "보관 파일 풀기", function (r) {
    var c = r.pick(COMP), to = "/" + r.pick(["restore", "tmp/rest", "srv/old"]), arc = "/root/site" + c[2];
    return { cond: [arc + " 를 " + to + " 폴더 안에 풀 것 (폴더가 없으면 만들기)"],
      setup: function (st) { st.files[arc] = ["(tar)"]; st.paths[arc] = { d: 0, o: "root", g: "root", m: "644", tar: { comp: c[0], src: ["/var/www/html"] } }; },
      goals: [{ t: "풀림", ok: function (st) { return st.extracted && (st.extracted[to] || []).indexOf("/var/www/html") >= 0; } }],
      model: ["mkdir -p " + to, "tar -x" + c[1] + "f " + arc + " -C " + to], alts: [["mkdir -p " + to, "tar xf " + arc + " -C " + to]], hint: "x 풀기, -C 로 풀 위치" };
  });
  P(8, "speed", "tar-speed", "압축 셋 속도전", function (r) {
    var src = r.pick(["/etc/sysconfig", "/usr/local", "/opt"]);
    return { time: 45, cond: [src + " 를 /root/s.tar.gz, /root/s.tar.bz2, /root/s.tar.xz 세 가지로 압축"], setup: function (st) { st.paths["/opt"] = { d: 1, o: "root", g: "root", m: "755" }; st.paths["/etc/sysconfig"] = { d: 1, o: "root", g: "root", m: "755" }; },
      goals: COMP.map(function (c) { return { t: c[0], ok: function (st) { var M = Q.meta(st, "/root/s" + c[2]); return M && M.tar && M.tar.comp === c[0] && M.tar.src.indexOf(src) >= 0; } }; }),
      model: COMP.map(function (c) { return "tar c" + c[1] + "f /root/s" + c[2] + " " + src; }), hint: "z gzip · j bzip2 · J xz" };
  });
  P(8, "trouble", "tar-wrong", "백업 파일이 이상해요", function (r) {
    var c = r.pick(COMP), src = r.pick(["/etc", "/usr/local", "/opt", "/srv"]), f = "/root/" + r.pick(["conf", "nightly", "save", "keep"]) + c[2], m = r.pick(["600", "640", "400"]);
    return { cond: [f + " 는 " + c[0] + " 압축이어야 하고 " + src + " 를 담아야 하는데, 열어 보니 압축도 안 됐고 내용도 /tmp 예요. 같은 이름으로 다시 만드세요. 권한은 " + m + " 이어야 해요."],
      setup: function (st) { if (!Q.exists(st, src)) st.paths[src] = { d: 1, o: "root", g: "root", m: "755" }; st.files[f] = ["(tar)"]; st.paths[f] = { d: 0, o: "root", g: "root", m: "644", tar: { comp: "none", src: ["/tmp"] } }; },
      diag: ["tar tf " + f, "ls -l " + f],
      goals: [{ t: "압축·내용", ok: function (st) { var T = Q.meta(st, f).tar; return T && T.comp === c[0] && T.src.join() === src; } }, { t: "권한 " + m, ok: function (st) { return Q.meta(st, f).m === m; } }],
      model: ["tar c" + c[1] + "f " + f + " " + src, "chmod " + m + " " + f], hint: "tar tf 로 내용을 보고 c" + c[1] + "f 로 다시 만들어요." };
  });

  /* ═════ 9 찾기 ═════ */
  function seedFiles(st, owner, n) {
    var list = [];
    st.users[owner] = st.users[owner] || { uid: 2700, gid: owner, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + owner, max: 99999 }; st.groups[owner] = st.groups[owner] || { gid: 2700 };
    ["/var/tmp", "/opt", "/etc/skel", "/usr/share/doc"].forEach(function (d) { st.paths[d] = st.paths[d] || { d: 1, o: "root", g: "root", m: "755" }; });
    var spots = ["/var/tmp/." + owner + "rc", "/opt/" + owner + ".log", "/etc/skel/" + owner + ".cfg", "/usr/share/doc/" + owner + "-notes", "/home/" + owner + "/todo"];
    spots.slice(0, n).forEach(function (p, i) { st.paths[p] = { d: 0, o: owner, g: owner, m: i % 2 ? "640" : "600", kb: 20 + i * 400 }; st.files[p] = ["…"]; list.push(p); });
    st.paths["/opt/root-only.log"] = { d: 0, o: "root", g: "root", m: "644", kb: 3000 }; st.files["/opt/root-only.log"] = ["…"];
    return list;
  }
  P(9, "scenario", "find-copy", "주인으로 찾아서 복사", function (r) {
    var u = r.pick(POOL.user), dst = "/root/" + u + "-files", list;
    return { cond: [u + " 가 주인인 파일을 모두 찾아 " + dst + " 폴더에 복사", "주인·권한 같은 속성은 그대로 유지"],
      setup: function (st) { list = seedFiles(st, u, 4); st.paths["/home/" + u] = { d: 1, o: u, g: u, m: "700" }; },
      goals: [{ t: "모두 복사", ok: function (st) { return list.every(function (p) { return Q.meta(st, dst + "/" + p.split("/").pop()); }); } }, { t: "속성 유지", ok: function (st) { return list.every(function (p) { var M = Q.meta(st, dst + "/" + p.split("/").pop()); return M && M.o === u && M.keep; }); } }],
      model: ["mkdir " + dst, "find / -user " + u + " -type f -exec cp -a {} " + dst + " \\;"], alts: [["mkdir -p " + dst, "find / -type f -user " + u + " -exec cp -p {} " + dst + "/ \\;"]], hint: "find / -user 이름 -exec cp -a {} 폴더 \\;" };
  });
  P(9, "scenario", "find-size", "큰 파일 목록 저장", function (r) {
    var u = r.pick(POOL.user), sz = r.pick([500, 1000]), out = "/root/bigfiles";
    return { cond: ["/opt 아래에서 크기가 " + sz + "k 보다 큰 파일 경로만 " + out + " 에 저장"],
      setup: function (st) { seedFiles(st, u, 4); },
      goals: [{ t: "목록", ok: function (st) { var want = Object.keys(st.paths).filter(function (p) { return Q.under(p, "/opt") && !st.paths[p].d && (st.paths[p].kb || 4) > sz; }).sort(); var got = (st.files[out] || []).slice().sort(); return want.length > 0 && got.join() === want.join(); } }],
      model: ["find /opt -type f -size +" + sz + "k > " + out], alts: [["find /opt -size +" + sz + "k -type f > " + out]], hint: "-size +Nk, 결과는 > 로 파일에" };
  });
  P(9, "speed", "find-speed", "find 조건 속도전", function (r) {
    var u = r.pick(POOL.user);
    return { time: 45, cond: ["1) " + u + " 의 파일 목록을 /root/a 에", "2) /usr/share/doc 아래 이름이 " + u + "* 인 것을 /root/b 에", "3) /opt 아래 권한 640 인 파일을 /root/c 에"],
      setup: function (st) { seedFiles(st, u, 5); },
      goals: [{ t: "1", ok: function (st) { return (st.files["/root/a"] || []).length >= 5; } }, { t: "2", ok: function (st) { return (st.files["/root/b"] || []).join() === "/usr/share/doc/" + u + "-notes"; } }, { t: "3", ok: function (st) { return (st.files["/root/c"] || []).join() === "/opt/" + u + ".log"; } }],
      model: ["find / -user " + u + " > /root/a", "find /usr/share/doc -name '" + u + "*' > /root/b", "find /opt -perm 640 > /root/c"], hint: "-user, -name '패턴', -perm" };
  });
  P(9, "scenario", "find-suid", "특수 권한 파일 점검", function (r) {
    var out = "/root/" + r.pick(["suid.list", "special", "audit.txt"]), dir = r.pick(["/usr/bin", "/usr/sbin", "/usr/local/bin"]), bit = r.pick([["SetUID", "4000"], ["SetGID", "2000"]]);
    var names = ["passwd", "su", "sudo", "ls", "cat", "mount", "write", "locate"], want = [];
    return { cond: [dir + " 에서 " + bit[0] + "(" + bit[1] + ") 비트가 있는 파일만 찾아 " + out + " 에 저장"],
      setup: function (st) { want = []; st.paths[dir] = { d: 1, o: "root", g: "root", m: "755" }; names.forEach(function (f, i) { var m = i % 3 === 0 ? "4755" : i % 3 === 1 ? "2755" : "755"; st.paths[dir + "/" + f] = { d: 0, o: "root", g: "root", m: m }; if (m[0] === bit[1][0]) want.push(dir + "/" + f); }); want.sort(); },
      goals: [{ t: "목록", ok: function (st) { return want.length > 0 && (st.files[out] || []).slice().sort().join() === want.join(); } }],
      model: ["find " + dir + " -perm -" + bit[1] + " > " + out], alts: [["find " + dir + " -type f -perm /" + bit[1] + " > " + out]], hint: "-perm -" + bit[1] + " 은 '이 비트가 켜진 것'" };
  });

  /* ═════ 10 문자열 ═════ */
  function seedText(st, f, lines) { st.paths[dirOf(f)] = st.paths[dirOf(f)] || { d: 1, o: "root", g: "root", m: "755" }; st.files[f] = lines; st.paths[f] = { d: 0, o: "root", g: "root", m: "644" }; }
  function dirOf(p) { return p.slice(0, p.lastIndexOf("/")) || "/"; }
  var WORDS = ["alpha", "string", "kingdom", "angle", "mango", "banana", "tango", "orange", "ring", "song", "night", "lingo", "sing", "dragon", "penguin", "zone"];
  P(10, "scenario", "grep-save", "글자가 든 줄 저장", function (r) {
    var pat = r.pick(["ng", "an", "on", "in"]), f = "/usr/share/dict/" + r.pick(["words", "lexicon"]), out = "/root/" + r.pick(["list", "found", "match"]);
    var lines = r.shuffle(WORDS);
    return { cond: [f + " 에서 '" + pat + "' 가 들어간 줄을 원래 순서대로 " + out + " 에 저장"],
      setup: function (st) { seedText(st, f, lines); },
      goals: [{ t: "내용·순서", ok: function (st) { return (st.files[out] || []).join() === lines.filter(function (l) { return l.indexOf(pat) >= 0; }).join(); } }],
      model: ["grep " + pat + " " + f + " > " + out], alts: [["cat " + f + " | grep '" + pat + "' > " + out]], hint: "grep 패턴 파일 > 결과" };
  });
  P(10, "scenario", "grep-clean", "주석·빈 줄 빼고 저장", function (r) {
    var f = "/etc/" + r.pick(["ssh/sshd_config", "chrony.conf", "login.defs"]), out = "/root/" + r.pick(["clean.conf", "active.txt"]);
    var lines = ["# comment", "Port 22", "", "#PermitRootLogin no", "PasswordAuthentication yes", "", "UsePAM yes"];
    return { cond: [f + " 에서 #으로 시작하는 줄과 빈 줄을 뺀 나머지를 " + out + " 에 저장"],
      setup: function (st) { seedText(st, f, lines); },
      goals: [{ t: "내용", ok: function (st) { return (st.files[out] || []).join("|") === "Port 22|PasswordAuthentication yes|UsePAM yes"; } }],
      model: ["grep -v '^#' " + f + " | grep -v '^$' > " + out], alts: [["grep -Ev '^#|^$' " + f + " > " + out], ["grep -v -e '^#' " + f + " | grep . > " + out]], hint: "grep -v '^#' 다음에 grep -v '^$'" };
  });
  P(10, "speed", "grep-speed", "grep 옵션 속도전", function (r) {
    var f = "/root/" + r.pick(["log.txt", "app.log", "boot.txt"]), w = r.pick(["error", "fail", "denied", "warn"]), W = w.toUpperCase(), C = w[0].toUpperCase() + w.slice(1);
    var lines = r.shuffle(["ok start", W + " disk", C + " net", "ok done", w + " late", w + " again", "ok end"]);
    return { time: 40, cond: ["1) " + f + " 에서 " + w + " 를 대소문자 무시하고 /root/e1 에", "2) " + w + " (소문자) 가 없는 줄을 /root/e2 에", "3) " + w + " (소문자) 줄 개수를 /root/e3 에"],
      setup: function (st) { seedText(st, f, lines); },
      goals: [{ t: "1", ok: function (st) { return (st.files["/root/e1"] || []).join() === lines.filter(function (l) { return l.toLowerCase().indexOf(w) >= 0; }).join(); } }, { t: "2", ok: function (st) { return (st.files["/root/e2"] || []).join() === lines.filter(function (l) { return l.indexOf(w) < 0; }).join(); } }, { t: "3", ok: function (st) { return (st.files["/root/e3"] || []).join() === "2"; } }],
      model: ["grep -i " + w + " " + f + " > /root/e1", "grep -v " + w + " " + f + " > /root/e2", "grep -c " + w + " " + f + " > /root/e3"], hint: "-i 무시, -v 반대, -c 개수" };
  });
  P(10, "scenario", "grep-user", "셸별 사용자 목록", function (r) {
    var sh = r.pick(["/bin/bash", "/sbin/nologin"]), out = "/root/" + (sh === "/bin/bash" ? "bash" : "nologin") + "-users";
    return { cond: ["/etc/passwd 에서 로그인 셸이 " + sh + " 인 줄만 " + out + " 에 저장"],
      setup: function (st) { seedText(st, "/etc/passwd", ["root:x:0:0:root:/root:/bin/bash", "bin:x:1:1:bin:/bin:/sbin/nologin", "kim:x:1001:1001::/home/kim:/bin/bash", "apache:x:48:48::/usr/share/httpd:/sbin/nologin", "lee:x:1002:1002::/home/lee:/bin/bash"]); },
      goals: [{ t: "내용", ok: function (st) { return (st.files[out] || []).length === (sh === "/bin/bash" ? 3 : 2) && (st.files[out] || []).every(function (l) { return l.slice(-sh.length) === sh; }); } }],
      model: ["grep '" + sh + "$' /etc/passwd > " + out], alts: [["grep " + sh + " /etc/passwd > " + out]], hint: "줄 끝은 $" };
  });

  /* ═════ 11 웹 서버 ═════ */
  P(11, "trouble", "web-boot", "재부팅 뒤 웹이 안 떠요", function (r) {
    var who = r.pick(["영업팀", "고객센터", "개발팀", "야간 당직자"]), masked = r.next() < 0.5;
    var fix = masked ? ["systemctl unmask httpd", "systemctl enable --now httpd"] : ["systemctl enable --now httpd"];
    return { cond: [who + " 에서 웹 서비스가 재부팅 뒤에 안 뜬다고 신고했어요. 다른 PC 에서도 접속돼야 해요."],
      setup: function (st) { st.pkgs.httpd = 1; st.svc.httpd = masked ? { en: 0, act: 0, masked: 1 } : { en: 0, act: 0 }; },
      diag: ["systemctl status httpd", "firewall-cmd --list-services"],
      goals: [{ t: masked ? "httpd 가 mask 됨" : "httpd 꺼짐·부팅 꺼짐", ok: function (st) { return svcOn(st, "httpd") && !st.svc.httpd.masked; } }, { t: "방화벽 http", ok: function (st) { return fwHas(st, "service", "http"); } }],
      model: fix.concat(["firewall-cmd --permanent --add-service=http", "firewall-cmd --reload"]),
      alts: [["firewall-cmd --add-service=http", "firewall-cmd --add-service=http --permanent"].concat(masked ? ["systemctl unmask httpd"] : []).concat(["systemctl start httpd", "systemctl enable httpd"])], hint: "status 의 disabled·masked 를 보세요. 방화벽에 http 추가 + reload" };
  });
  P(11, "scenario", "web-port", "웹 서버를 다른 포트로", function (r) {
    var p = r.pick([8080, 8888, 8909, 82, 8001]);
    return { cond: ["httpd 가 " + p + "번 포트에서만 듣게 (httpd.conf 의 Listen)", "SELinux 는 Enforcing 그대로", "방화벽에서 " + p + "/tcp 를 영구 허용", "지금 켜고 부팅 때도 켜질 것"],
      setup: function (st) { st.pkgs.httpd = 1; st.svc.httpd = { en: 0, act: 0 }; },
      goals: [{ t: "Listen", ok: function (st) { var L = fileLines(st, "/etc/httpd/conf/httpd.conf").filter(function (l) { return /^Listen /.test(l); }); return L.length === 1 && L[0] === "Listen " + p; } }, { t: "SELinux 포트", ok: function (st) { return st.sel.ports[p + "/tcp"] === "http_port_t"; } }, { t: "방화벽", ok: function (st) { return fwHas(st, "port", p + "/tcp"); } }, { t: "httpd", ok: function (st) { return svcOn(st, "httpd"); } }],
      model: ["sed -i 's/^Listen 80$/Listen " + p + "/' /etc/httpd/conf/httpd.conf", "semanage port -a -t http_port_t -p tcp " + p, "firewall-cmd --permanent --add-port=" + p + "/tcp", "firewall-cmd --reload", "systemctl enable --now httpd"],
      alts: [["vi /etc/httpd/conf/httpd.conf", "Listen " + p, ":wq", "firewall-cmd --add-port=" + p + "/tcp --permanent", "firewall-cmd --reload", "semanage port -a -t http_port_t -p tcp " + p, "systemctl enable httpd", "systemctl start httpd"]],
      hint: "포트를 바꾸면 SELinux(semanage port)와 방화벽(--add-port) 둘 다" };
  });
  P(11, "trouble", "web-403", "새 웹 폴더가 403 이에요", function (r) {
    var d = "/" + r.pick(["web", "site", "www2"]), p = r.pick([8909, 8888, 8001]);
    return { cond: ["DocumentRoot 를 " + d + " 로, 포트를 " + p + " 로 바꾼 뒤 httpd 가 안 켜지고, 켜져도 403 이 나와요. 설정은 맞아요."],
      setup: function (st) { st.pkgs.httpd = 1; st.svc.httpd = { en: 1, act: 0, failed: 1 }; st.files["/etc/httpd/conf/httpd.conf"] = ["ServerRoot \"/etc/httpd\"", "Listen " + p, "DocumentRoot \"" + d + "\""]; st.paths[d] = { d: 1, o: "root", g: "root", m: "755", ctx: "default_t" }; st.paths[d + "/index.html"] = { d: 0, o: "root", g: "root", m: "644", ctx: "default_t" }; st.files[d + "/index.html"] = ["hi"]; st.journal.httpd = "AH00072: make_sock: could not bind to address [::]:" + p; st.fw.perm.ports.push(p + "/tcp"); st.fw.rt.ports.push(p + "/tcp"); },
      diag: ["systemctl status httpd", "ls -Zd " + d + " " + d + "/index.html"],
      goals: [{ t: "SELinux 포트", ok: function (st) { return st.sel.ports[p + "/tcp"] === "http_port_t" && svcOn(st, "httpd"); } }, { t: "파일 SELinux 타입", ok: function (st) { return [d, d + "/index.html"].every(function (x) { return Q.meta(st, x).ctx === "httpd_sys_content_t"; }) && st.sel.fctx.some(function (f) { return f.t === "httpd_sys_content_t"; }); } }],
      model: ["semanage port -a -t http_port_t -p tcp " + p, "systemctl restart httpd", "semanage fcontext -a -t httpd_sys_content_t '" + d + "(/.*)?'", "restorecon -Rv " + d],
      hint: "journalctl 의 bind 오류는 SELinux 포트. 403 은 ls -Z 로 파일 타입. chcon 말고 fcontext + restorecon 으로 영구히" };
  });
  P(11, "speed", "selinux-speed", "SELinux 속도전", function (r) {
    var b = r.pick(["httpd_enable_homedirs", "httpd_can_network_connect", "use_nfs_home_dirs"]), p = r.pick([8081, 8099, 9090]);
    return { time: 40, cond: ["불리언 " + b + " 를 재부팅 후에도 켜지게, 포트 " + p + "/tcp 를 http_port_t 로, SELinux 를 지금 Enforcing 으로"],
      setup: function (st) { st.sel.mode = "Permissive"; },
      goals: [{ t: "불리언", ok: function (st) { return st.sel.boolP && st.sel.boolP[b] === 1; } }, { t: "포트", ok: function (st) { return st.sel.ports[p + "/tcp"] === "http_port_t"; } }, { t: "Enforcing", ok: function (st) { return st.sel.mode === "Enforcing"; } }],
      model: ["setsebool -P " + b + " on", "semanage port -a -t http_port_t -p tcp " + p, "setenforce 1"], hint: "setsebool -P, semanage port -a, setenforce 1" };
  });
  P(11, "config", "httpd-conf", "httpd.conf 직접 쓰기", function (r) {
    var p = r.pick([8080, 8888, 82]), d = "/" + r.pick(["web", "site", "srv/www"]);
    return { file: "/etc/httpd/conf/httpd.conf", cond: [p + "번 포트에서 듣고, 문서 폴더는 " + d + " (2줄)"], pre: ["ServerRoot \"/etc/httpd\""],
      expect: [["Listen", [String(p), "0.0.0.0:" + p, "*:" + p]], ["DocumentRoot", ["\"" + d + "\"", d]]],
      model: ["Listen " + p, "DocumentRoot \"" + d + "\""], hint: "Listen 포트, DocumentRoot \"폴더\"" };
  });

  /* ═════ 12 자동 마운트 ═════ */
  P(12, "config", "automap", "autofs 마스터·맵 두 줄", function (r) {
    var u = r.pick(POOL.user), srv = r.pick(["materials.example.com", "nfs.lab.example.com", "classroom.example.com"]);
    return { file: "/etc/auto.master.d/home.autofs + /etc/auto.home", cond: ["/rhome 아래를 autofs 가 /etc/auto.home 맵으로 관리 (1줄)", u + " 를 " + srv + ":/rhome/" + u + " 에서 읽기·쓰기로 (1줄)"], pre: [],
      expect: [["/rhome", "/etc/auto.home"], [u, ["-rw", "-rw,sync", "-sync,rw", "-fstype=nfs,rw", "-rw,soft", "-rw,vers=4"], srv + ":/rhome/" + u]],
      model: ["/rhome  /etc/auto.home", u + "  -rw,sync  " + srv + ":/rhome/" + u], hint: "마스터: 기준폴더 맵파일 / 맵: 키 -옵션 서버:경로" };
  });
  P(12, "scenario", "autofs-setup", "자동 마운트 설정", function (r) {
    var u = r.pick(POOL.user), srv = r.pick(["materials.example.com", "nfs.lab.example.com"]);
    return { cond: [u + " 가 /rhome/" + u + " 에 들어가면 " + srv + ":/rhome/" + u + " 가 자동 마운트", "읽기·쓰기 가능", "autofs 가 지금 켜져 있고 부팅 때도"],
      setup: function (st) { st.pkgs.autofs = 0; delete st.svc.autofs; st.files["/etc/yum.repos.d/lab.repo"] = ["[BaseOS]", "baseurl=http://content.example.com/rhel9/BaseOS", "[AppStream]", "baseurl=http://content.example.com/rhel9/AppStream"]; },
      goals: [{ t: "설치", ok: function (st) { return st.pkgs.autofs === 1; } }, { t: "마스터", ok: function (st) { return fileLines(st, "/etc/auto.master").concat(fileLines(st, "/etc/auto.master.d/rhome.autofs")).some(function (l) { var f = l.split(" "); return f[0] === "/rhome" && f[1] && Q.exists(st, f[1]); }); } },
        { t: "맵", ok: function (st) { return Object.keys(st.files).some(function (fn) { return /^\/etc\/auto\./.test(fn) && fileLines(st, fn).some(function (l) { var f = l.split(" "); return f[0] === u && /(^|[-,])rw(,|$)/.test(f[1] || "") && f[2] === srv + ":/rhome/" + u; }); }); } },
        { t: "autofs", re: true, ok: function (st) { return svcOn(st, "autofs") && editedAfterStart(st, "autofs", ["/etc/auto.master", "/etc/auto.rhome"]); } }],
      model: ["dnf install -y autofs", "echo '/rhome /etc/auto.rhome' >> /etc/auto.master", "echo '" + u + " -rw,sync " + srv + ":/rhome/" + u + "' > /etc/auto.rhome", "systemctl enable --now autofs"],
      alts: [["dnf install -y autofs", "vi /etc/auto.rhome", u + " -rw " + srv + ":/rhome/" + u, ":wq", "vi /etc/auto.master", "/rhome /etc/auto.rhome", ":wq", "systemctl enable autofs", "systemctl restart autofs"]], hint: "auto.master 에 '/rhome 맵파일', 맵에 '이름 -rw 서버:경로'" };
  });
  P(12, "trouble", "autofs-fail", "자동 마운트가 안 돼요", function (r) {
    var u = r.pick(POOL.user), srv = "materials.example.com";
    return { cond: [u + " 가 /rhome/" + u + " 에 들어가도 아무것도 안 보여요. 서버는 " + srv + ":/rhome/" + u + " 예요."],
      setup: function (st) { st.pkgs.autofs = 1; st.svc.autofs = { en: 0, act: 0 }; st.files["/etc/auto.master"].push("/rhome /etc/auto.rhome"); st.files["/etc/auto.rhome"] = [u + " -rw " + srv + ":/home/" + u]; st.paths["/etc/auto.rhome"] = { d: 0, o: "root", g: "root", m: "644" }; },
      diag: ["systemctl status autofs", "cat /etc/auto.rhome"],
      goals: [{ t: "맵 경로", ok: function (st) { return fileLines(st, "/etc/auto.rhome").some(function (l) { return l.split(" ")[2] === srv + ":/rhome/" + u; }) && !fileLines(st, "/etc/auto.rhome").some(function (l) { return /:\/home\//.test(l); }); } }, { t: "autofs 꺼짐", re: true, ok: function (st) { return svcOn(st, "autofs") && editedAfterStart(st, "autofs", ["/etc/auto.rhome"]); } }],
      model: ["sed -i 's#:/home/" + u + "#:/rhome/" + u + "#' /etc/auto.rhome", "systemctl enable --now autofs"], alts: [["vi /etc/auto.rhome", u + " -rw " + srv + ":/rhome/" + u, ":wq", "systemctl enable autofs", "systemctl start autofs"]], hint: "맵 파일의 서버 경로와 autofs 상태" };
  });
  /* 마스터(auto.master, auto.master.d/*.autofs)에서 dir 을 맡은 줄 → { from: 그 파일, map: 맵 파일 } */
  function autoMap(st, dir) {
    var hit = null;
    Object.keys(st.files).filter(function (f) { return f === "/etc/auto.master" || /^\/etc\/auto\.master\.d\/[^\/]+\.autofs$/.test(f); }).forEach(function (f) {
      fileLines(st, f).forEach(function (l) { var w = l.split(" "); if (w[0].replace(/(.)\/$/, "$1") === dir && /^(file:)?\/etc\//.test(w[1] || "")) hit = { from: f, map: w[1].replace(/^file:/, "") }; });
    });
    return hit;
  }
  function wildLine(st, fn, srv) { return fileLines(st, fn).some(function (l) { var f = l.split(" "); return f[0] === "*" && f[f.length - 1] === srv + ":/exports/&" && (f.length === 2 || (f.length === 3 && f[1][0] === "-" && !/\bro\b/.test(f[1]))); }); }
  P(12, "speed", "autofs-wild", "와일드카드 맵 속도전", function (r) {
    var srv = r.pick(["nfs.lab.example.com", "materials.example.com"]);
    return { time: 45, cond: ["/shares 아래 모든 이름(*)을 " + srv + ":/exports/& 로 자동 마운트하고 autofs 재시작"],
      setup: function (st) { st.pkgs.autofs = 1; st.svc.autofs = { en: 1, act: 1 }; },
      /* 재시작은 마스터가 가리키는 맵에 * 줄까지 쓴 다음에만 셈 (전에는 처음부터 맞은 것으로 세서 맵 줄의 ✓ 가 안 보였음, v71) */
      goals: [{ t: "마스터", ok: function (st) { return !!autoMap(st, "/shares"); } }, { t: "맵", ok: function (st) { return Object.keys(st.files).some(function (fn) { return wildLine(st, fn, srv); }); } },
        { t: "재시작", re: true, ok: function (st) { var m = autoMap(st, "/shares"); return !!m && wildLine(st, m.map, srv) && svcOn(st, "autofs") && editedAfterStart(st, "autofs", [m.from, m.map]); } }],
      model: ["echo '/shares /etc/auto.shares' >> /etc/auto.master", "echo '* -rw " + srv + ":/exports/&' > /etc/auto.shares", "systemctl restart autofs"], hint: "* 와 & 짝" };
  });

  /* ═════ 13 sudo ═════ */
  P(13, "config", "sudo-group", "sudoers.d 한 줄", function (r) {
    var g = r.pick(POOL.group), np = r.next() < 0.5;
    return { file: "visudo -f /etc/sudoers.d/" + g, cond: ["그룹 " + g + " 이 모든 명령을 " + (np ? "비밀번호 없이" : "자기 비밀번호로") + " sudo 로 (1줄)"], pre: [],
      expect: [["%" + g, "ALL=(ALL)", np ? ["NOPASSWD:ALL"] : ["ALL"]]], norm: function (l) { return l.replace(/\s*=\s*/, "=").replace(/=\(ALL\s*:\s*ALL\)/, "=(ALL)").replace(/(\)\s*\w+:)\s+/, "$1"); },
      model: ["%" + g + "  ALL=(ALL)  " + (np ? "NOPASSWD: ALL" : "ALL")], hint: "%그룹 ALL=(ALL) " + (np ? "NOPASSWD: ALL" : "ALL") };
  });
  P(13, "config", "sudo-cmd", "명령 하나만 허용", function (r) {
    var u = r.pick(POOL.user), cmd = r.pick(["/usr/bin/systemctl restart httpd", "/usr/sbin/useradd", "/usr/bin/passwd"]);
    return { file: "visudo -f /etc/sudoers.d/" + u, cond: [u + " 는 root 권한으로 '" + cmd + "' 만 실행할 수 있게 (1줄)"], pre: [],
      expect: [[u, ["ALL=(root)", "ALL=(ALL)", "ALL"], { rest: cmd }]], norm: function (l) { return l.replace(/\s*=\s*/, "="); },
      model: [u + "  ALL=(root)  " + cmd], hint: "사용자 ALL=(root) 전체경로명령" };
  });
  P(13, "scenario", "sudo-admins", "관리자 그룹 만들기", function (r) {
    var g = r.pick(POOL.group), us = r.pickN(POOL.user, 2);
    return { cond: ["그룹 " + g + " 를 만들고 " + us.join(", ") + " 을 보조 그룹으로 (계정은 이미 있음)", g + " 는 비밀번호 없이 모든 sudo 명령", "설정은 /etc/sudoers.d/ 아래 파일로"],
      setup: function (st) { us.forEach(function (u, i) { st.users[u] = { uid: 2800 + i, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2800 + i }; }); },
      goals: [{ t: "그룹", ok: function (st) { return !!st.groups[g]; } }, { t: us[0], ok: function (st) { return st.users[us[0]].groups.indexOf(g) >= 0; } }, { t: us[1], ok: function (st) { return st.users[us[1]].groups.indexOf(g) >= 0; } },
        { t: "sudoers.d", ok: function (st) { return Object.keys(st.files).some(function (f) { return /^\/etc\/sudoers\.d\//.test(f) && Q.sudoOk(st.files[f]) && fileLines(st, f).some(function (l) { return new RegExp("^%" + g + " ALL ?= ?\\(ALL(:ALL)?\\) NOPASSWD: ?ALL$").test(l); }); }); } }],
      model: ["groupadd " + g, "usermod -aG " + g + " " + us[0], "usermod -aG " + g + " " + us[1], "echo '%" + g + " ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/" + g],
      alts: [["groupadd " + g, "gpasswd -a " + us[0] + " " + g, "gpasswd -a " + us[1] + " " + g, "visudo -f /etc/sudoers.d/" + g, "%" + g + " ALL=(ALL) NOPASSWD: ALL", ":wq"]], hint: "%그룹 ALL=(ALL) NOPASSWD: ALL" };
  });
  P(13, "speed", "sudo-speed", "sudo 점검 속도전", function (r) {
    var g = r.pick(POOL.group);
    return { time: 35, cond: [g + " 에 비밀번호 없는 sudo 를 /etc/sudoers.d/" + g + " 로 주고, 파일 권한 440, 문법 검사"],
      setup: function (st) { st.groups[g] = { gid: 3500 }; },
      goals: [{ t: "줄", ok: function (st) { return fileLines(st, "/etc/sudoers.d/" + g).some(function (l) { return l.indexOf("%" + g) === 0 && /NOPASSWD/.test(l); }); } }, { t: "440", ok: function (st) { return Q.meta(st, "/etc/sudoers.d/" + g) && Q.meta(st, "/etc/sudoers.d/" + g).m === "440"; } }, { t: "검사", ok: function (st) { return /visudo -c/.test(st.hist || ""); } }],
      model: ["echo '%" + g + " ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/" + g, "chmod 440 /etc/sudoers.d/" + g, "visudo -c"], hint: "echo … > 파일, chmod 440, visudo -c" };
  });

  /* ═════ 14 컨테이너 ═════ */
  function ctUser(st, u) { st.users[u] = { uid: 2900, gid: u, groups: [], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999 }; st.groups[u] = { gid: 2900 }; st.paths["/home/" + u] = { d: 1, o: u, g: u, m: "700" }; }
  P(14, "scenario", "ct-build", "이미지 만들기", function (r) {
    var u = r.pick(["contsvc", "builder", "podi", "runner"]), img = r.pick(["webapp", "monitor", "report", "txt2pdf"]), url = "http://" + r.pick(["content.example.com/containers", "materials.example.com/build", "repo.lab.example.com/files"]) + "/Containerfile";
    function made(st) { return !!(st.podman.images[u] || {})["localhost/" + img]; }
    return { cond: [u + " 사용자로 작업", url + " 을 받아서", "이름이 " + img + " 인 이미지를 만들 것"],
      setup: function (st) { ctUser(st, u); st.web = url; },   /* 이 주소만 받아짐 (v73) */
      goals: [{ t: u + " 로 작업", ok: function (st) { return st.who === u || made(st); } }, { t: "파일 받기", ok: function (st) { return !!Object.keys(st.got || {}).length || made(st); } }, { t: "이미지", ok: made }],
      model: ["ssh " + u + "@localhost", "wget " + url, "podman build -t " + img + " ."], alts: [["su - " + u, "curl -O " + url, "podman build -t " + img + " -f Containerfile"]], hint: "root 가 아니라 그 사용자로. podman build -t 이름 ." };
  });
  P(14, "scenario", "ct-service", "컨테이너를 서비스로", function (r) {
    var u = r.pick(["contsvc", "runner", "podi"]), img = r.pick(["webapp", "monitor", "report"]), name = r.pick(["web1", "watch1", "monitor1"]), src = "/home/" + u + "/" + r.pick(["in", "data"]);
    return { cond: [u + " 사용자로, 이미 있는 이미지 " + img + " 로 컨테이너 " + name + " 실행", "호스트 " + src + " 를 새로 만들어 컨테이너 /opt/in 에 연결 (SELinux 라벨 :Z)", "사용자 systemd 서비스로 만들어 부팅 때 자동 시작 (로그인 안 해도)"],
      setup: function (st) { ctUser(st, u); st.podman.images[u] = {}; st.podman.images[u]["localhost/" + img] = 1; },
      goals: [{ t: "컨테이너", ok: function (st) { return !!(st.podman.ctr[u] || {})[name]; } }, { t: "폴더 연결", ok: function (st) { var C = (st.podman.ctr[u] || {})[name]; return C && C.vols.some(function (v) { var q = v.split(":"); return q[0] === src && q[1] === "/opt/in" && (q[2] || "").split(",").indexOf("Z") >= 0; }); } }, { t: "서비스", ok: function (st) { var U = (st.podman.units[u] || {})["container-" + name]; return U && U.en && U.act; } }, { t: "linger", ok: function (st) { return st.podman.linger[u]; } }],
      model: ["ssh " + u + "@localhost", "mkdir " + src, "podman run -d --name " + name + " -v " + src + ":/opt/in:Z " + img, "mkdir -p ~/.config/systemd/user", "cd ~/.config/systemd/user", "podman generate systemd --name " + name + " --files --new", "systemctl --user daemon-reload", "systemctl --user enable --now container-" + name, "loginctl enable-linger"],
      hint: "-v 원본:대상:Z, ~/.config/systemd/user 에서 generate systemd --files --new, systemctl --user enable --now, loginctl enable-linger" };
  });
  P(14, "trouble", "ct-boot", "재부팅하면 컨테이너가 안 떠요", function (r) {
    var u = r.pick(["contsvc", "runner", "podi"]), name = r.pick(["web1", "watch1", "report1"]);
    return { cond: [u + " 의 container-" + name + " 서비스가 재부팅 뒤 꺼져 있어요. 사용자가 로그인하지 않아도 떠야 해요."],
      setup: function (st) { ctUser(st, u); st.who = u; st.podman.ctr[u] = {}; st.podman.ctr[u][name] = { img: "localhost/x", vols: [], up: 0 }; st.podman.units[u] = {}; st.podman.units[u]["container-" + name] = { en: 0, act: 0 }; },
      diag: ["systemctl --user status container-" + name, "loginctl show-user " + u],
      goals: [{ t: "서비스 enable", ok: function (st) { var U = st.podman.units[u]["container-" + name]; return U.en && U.act; } }, { t: "linger 없음", ok: function (st) { return st.podman.linger[u]; } }],
      model: ["systemctl --user enable --now container-" + name, "loginctl enable-linger"], alts: [["loginctl enable-linger " + u, "systemctl --user enable container-" + name, "systemctl --user start container-" + name]], hint: "사용자 서비스는 --user, 로그인 없이 돌리려면 linger" };
  });
  P(14, "config", "containerfile", "Containerfile 쓰기", function (r) {
    var pk = r.pick(["httpd", "nginx", "python3"]), port = r.pick([80, 8080]);
    return { file: "Containerfile", cond: ["registry.access.redhat.com/ubi9 기반", pk + " 를 dnf 로 설치 (-y)", port + " 포트 공개", "시작 명령 [\"/usr/sbin/" + (pk === "python3" ? "python3" : pk) + "\"] (4줄)"], pre: [],
      expect: [["FROM", "registry.access.redhat.com/ubi9"], ["RUN", { rest: ["dnf -y install " + pk, "dnf install -y " + pk] }], ["EXPOSE", String(port)], ["CMD", { rest: "[\"/usr/sbin/" + (pk === "python3" ? "python3" : pk) + "\"]" }]],
      model: ["FROM registry.access.redhat.com/ubi9", "RUN dnf install -y " + pk, "EXPOSE " + port, "CMD [\"/usr/sbin/" + (pk === "python3" ? "python3" : pk) + "\"]"], hint: "FROM, RUN, EXPOSE, CMD" };
  });

  /* ═════ 15 부팅·복구 ═════ */
  P(15, "scenario", "rd-break", "root 비밀번호 복구", function (r) {
    var pw = r.pick(POOL.pw), u = r.pick(POOL.user);
    return { cond: ["부팅 메뉴에서 rd.break 로 들어왔어요 (switch_root:/#)", "root 비밀번호를 " + pw + " 로", "잠긴 관리자 계정 " + u + " 도 잠금 해제", "SELinux 라벨이 다시 붙게 하고, 빠져나와 재부팅"],
      setup: function (st) { st.rescue = 1; st.users[u] = { uid: 1000, gid: u, groups: ["wheel"], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999, lock: true }; st.groups[u] = { gid: 1000 }; },
      goals: [{ t: "읽기·쓰기 마운트", ok: function (st) { return st.sysrootRw; } }, { t: "비밀번호", ok: function (st) { return st.users.root.pw === pw; } }, { t: u + " 잠금 해제", ok: function (st) { return !st.users[u].lock; } }, { t: "autorelabel", ok: function (st) { return st.relabel; } }, { t: "재부팅", ok: function (st) { return st.rescue === 2; } }],
      model: ["mount -o remount,rw /sysroot", "chroot /sysroot", "echo " + pw + " | passwd --stdin root", "usermod -U " + u, "touch /.autorelabel", "exit", "exit"],
      alts: [["mount -o remount,rw /sysroot", "chroot /sysroot", "passwd -u " + u, "echo root:" + pw + " | chpasswd", "touch /.autorelabel", "exit", "exit"]], hint: "remount,rw → chroot → passwd → 잠금 해제 → touch /.autorelabel → exit 두 번" };
  });
  P(15, "speed", "rd-speed", "복구 순서 속도전", function (r) {
    var pw = r.pick(POOL.pw), u = r.pick(POOL.user);
    return { time: 55, cond: ["rd.break 화면에서 root 비밀번호를 " + pw + " 로, 잠긴 " + u + " 계정도 풀고, 라벨 재지정까지"],
      setup: function (st) { st.rescue = 1; st.users[u] = { uid: 1000, gid: u, groups: ["wheel"], shell: "/bin/bash", pw: "x", home: "/home/" + u, max: 99999, lock: true }; st.groups[u] = { gid: 1000 }; },
      goals: [{ t: "rw", ok: function (st) { return st.sysrootRw; } }, { t: "chroot", ok: function (st) { return st.chroot || st.relabel; } }, { t: "비밀번호", ok: function (st) { return st.users.root.pw === pw; } }, { t: "잠금 해제", ok: function (st) { return !st.users[u].lock; } }, { t: "relabel", ok: function (st) { return st.relabel; } }],
      model: ["mount -o remount,rw /sysroot", "chroot /sysroot", "echo " + pw + " | passwd --stdin root", "usermod -U " + u, "touch /.autorelabel"], hint: "5줄" };
  });
  P(15, "scenario", "boot-target", "부팅 대상 바꾸기", function (r) {
    var t = r.pick(["multi-user.target", "graphical.target"]);
    return { cond: ["다음 부팅부터 기본 대상을 " + t + " 로", "sshd 는 부팅 때 켜지게, 지금도 켜져 있게"],
      setup: function (st) { st.target = t === "multi-user.target" ? "graphical.target" : "multi-user.target"; st.svc.sshd = { en: 0, act: 0 }; },
      goals: [{ t: "기본 대상", ok: function (st) { return st.target === t; } }, { t: "sshd", ok: function (st) { return svcOn(st, "sshd"); } }],
      model: ["systemctl set-default " + t, "systemctl enable --now sshd"], hint: "systemctl set-default" };
  });
  P(15, "trouble", "rd-half", "복구하다 멈췄어요", function (r) {
    var pw = r.pick(POOL.pw);
    return { cond: ["누가 rd.break 로 들어와서 chroot 까지는 했는데 passwd 가 실패했대요. root 비밀번호는 " + pw + " 이어야 하고, 다음 부팅에 root 로 로그인되게 마무리하세요 (passwd -S root 로 상태를 보세요)."],
      setup: function (st) { st.rescue = 1; st.chroot = true; st.users.root.lock = true; },
      diag: ["passwd -S root"],
      goals: [{ t: "읽기 전용 마운트", ok: function (st) { return st.sysrootRw && st.users.root.pw === pw; } }, { t: "root 계정 잠김", ok: function (st) { return !st.users.root.lock; } }, { t: "라벨 재지정", ok: function (st) { return st.relabel; }, final: true }],
      model: ["mount -o remount,rw /", "echo " + pw + " | passwd --stdin root", "passwd -u root", "touch /.autorelabel"],
      alts: [["exit", "mount -o remount,rw /sysroot", "chroot /sysroot", "usermod -U root", "echo " + pw + " | passwd --stdin root", "touch /.autorelabel"]], hint: "chroot 안에서는 / 가 원래 /sysroot. 읽기 전용이면 remount,rw, 잠긴 계정은 passwd -u" };
  });

  /* ═════ 16 LVM 만들기 ═════ */
  function lvmVals(r) { var pe = r.pick([8, 16, 32]); return { d: r.pick(POOL.disk), vg: r.pick(POOL.vg), lv: r.pick(POOL.lv), dir: r.pick(POOL.dir), pe: pe, ext: r.pick([20, 30, 40, 50, 60]), fs: r.pick(["xfs", "ext4"]), part: 2048 }; }
  P(16, "scenario", "lvm-full", "디스크에서 마운트까지", function (r) {
    var v = lvmVals(r), dev = "/dev/" + v.d + "1", lp = lvPath(v.vg, v.lv);
    return { cond: ["/dev/" + v.d + " 에 " + (v.part / 1024) + "GiB 파티션을 만들 것", "VG " + v.vg + " (PE " + v.pe + "M) 생성", "LV " + v.lv + " 를 " + v.ext + " PE 로 만들 것", v.fs + " 로 만들고 " + v.dir + " 에 영구 마운트"],
      setup: function (st) { disk(st, v.d, 5120, [v.part]); },
      goals: [{ t: "파티션", ok: function (st) { return st.disks[v.d].parts.some(function (p) { return p.n === 1 && Math.abs(p.size - v.part) <= 8; }); } }, { t: "VG·PE", ok: function (st) { return st.vg[v.vg] && st.vg[v.vg].pe === v.pe && st.vg[v.vg].pvs.indexOf(dev) >= 0; } }, { t: "LV 크기", ok: function (st) { return st.lv[lp] && st.lv[lp].size === v.ext * v.pe; } }, { t: "파일 시스템", ok: function (st) { return st.fs[lp] && st.fs[lp].type === v.fs; } }, { t: "영구 마운트", ok: function (st) { return persistMount(st, v.dir, lp, v.fs); } }],
      model: ["fdisk /dev/" + v.d, "pvcreate " + dev, "vgcreate -s " + v.pe + "M " + v.vg + " " + dev, "lvcreate -l " + v.ext + " -n " + v.lv + " " + v.vg, "mkfs." + v.fs + " " + lp, "mkdir -p " + v.dir, "echo '" + lp + " " + v.dir + " " + v.fs + " defaults 0 0' >> /etc/fstab", "mount -a"],
      alts: [["parted -s /dev/" + v.d + " mklabel gpt mkpart primary 1MiB " + (v.part + 1) + "MiB", "vgcreate -s " + v.pe + "M " + v.vg + " " + dev, "lvcreate -n " + v.lv + " -l " + v.ext + " " + v.vg, "mkfs -t " + v.fs + " /dev/mapper/" + v.vg + "-" + v.lv, "mkdir " + v.dir, "vi /etc/fstab", "/dev/mapper/" + v.vg + "-" + v.lv + " " + v.dir + " " + v.fs + " defaults 0 0", ":wq", "mount -a"]],
      hint: "fdisk → pvcreate → vgcreate -s → lvcreate -l → mkfs → mkdir → fstab → mount -a" };
  });
  P(16, "config", "fstab-uuid", "fstab 한 줄 통째로", function (r) {
    var v = lvmVals(r), u = Q.uuidOf("/dev/" + v.d + "1");
    return { file: "/etc/fstab", cond: ["UUID " + u + " 인 " + v.fs + " 장치를 " + v.dir + " 에, 기본 옵션으로, 부팅 때 자동 마운트"], pre: ["/dev/mapper/rhel-root  /     xfs  defaults 0 0"],
      expect: [["UUID=" + u, v.dir, v.fs, "defaults", "0", "0"]], model: ["UUID=" + u + "  " + v.dir + "  " + v.fs + "  defaults  0 0"], hint: "장치 마운트지점 형식 옵션 덤프 검사 (6칸)" };
  });
  P(16, "trouble", "lvm-noboot", "재부팅하면 볼륨이 안 붙어요", function (r) {
    var v = lvmVals(r), lp = lvPath(v.vg, v.lv);
    return { cond: [lp + " 를 " + v.dir + " 에 영구 마운트했다는데, mount -a 가 실패하고 재부팅 뒤에도 안 붙어요."],
      setup: function (st) { disk(st, v.d, 5120); st.disks[v.d].parts.push({ n: 1, size: 2048 }); st.pv["/dev/" + v.d + "1"] = v.vg; st.vg[v.vg] = { pe: 4, pvs: ["/dev/" + v.d + "1"] }; st.lv[lp] = { size: 800 }; st.fs[lp] = { type: v.fs, size: 800 }; st.files["/etc/fstab"].push(lp + "  " + v.dir + "  " + (v.fs === "xfs" ? "ext4" : "xfs") + "  defaults 0 0"); },
      diag: ["mount -a", "blkid " + lp],
      goals: [{ t: "fstab 형식", ok: function (st) { return fstabHas(st, v.dir, lp, v.fs) && !Q.fstab(st).some(function (f) { return f.dir === v.dir && f.type !== v.fs; }); } }, { t: "마운트 지점 없음", ok: function (st) { return Q.isDir(st, v.dir); } }, { t: "마운트", final: true, ok: function (st) { return persistMount(st, v.dir, lp, v.fs); } }],
      model: ["sed -i '/" + v.dir.replace(/\//g, "\\/") + "/s/ " + (v.fs === "xfs" ? "ext4" : "xfs") + " / " + v.fs + " /' /etc/fstab", "mkdir -p " + v.dir, "mount -a"],   /* 그 줄만 고침: 전체를 바꾸면 / 와 /boot 줄까지 바뀜 (v72) */
      alts: [["vi /etc/fstab", lp + " " + v.dir + " " + v.fs + " defaults 0 0", ":wq", "mkdir " + v.dir, "mount -a"]], hint: "mount -a 오류 두 가지: 형식 칸, 마운트 지점 폴더. fstab 은 그 줄만 고치세요. / 와 /boot 줄이 바뀌면 부팅이 안 돼요." };
  });
  P(16, "speed", "lvm-speed", "LVM 세 줄 속도전", function (r) {
    var v = lvmVals(r), dev = "/dev/" + v.d;
    return { time: 40, cond: [dev + " 전체를 PV 로, VG " + v.vg + " (PE " + v.pe + "M), LV " + v.lv + " 를 " + v.ext + " PE 로"],
      setup: function (st) { disk(st, v.d, 4096); },
      goals: [{ t: "PV", ok: function (st) { return st.pv[dev] != null; } }, { t: "VG", ok: function (st) { return st.vg[v.vg] && st.vg[v.vg].pe === v.pe; } }, { t: "LV", ok: function (st) { return st.lv[lvPath(v.vg, v.lv)] && st.lv[lvPath(v.vg, v.lv)].size === v.ext * v.pe; } }],
      model: ["pvcreate " + dev, "vgcreate -s " + v.pe + "M " + v.vg + " " + dev, "lvcreate -l " + v.ext + " -n " + v.lv + " " + v.vg], hint: "pvcreate, vgcreate -s, lvcreate -l -n" };
  });

  /* ═════ 17 볼륨 늘리기 ═════ */
  function lvmReady(st, v, size, mounted) {
    disk(st, v.d, 4096); st.disks[v.d].parts.push({ n: 1, size: 1024 });
    var pv = "/dev/" + v.d + "1", lp = lvPath(v.vg, v.lv);
    st.pv[pv] = v.vg; st.vg[v.vg] = { pe: 4, pvs: [pv] }; st.lv[lp] = { size: size }; st.fs[lp] = { type: v.fs, size: size };
    st.paths[v.dir] = { d: 1, o: "root", g: "root", m: "755" };
    if (mounted) { st.mounts[v.dir] = lp; st.files["/etc/fstab"].push(lp + " " + v.dir + " " + v.fs + " defaults 0 0"); }
    return lp;
  }
  P(17, "scenario", "lv-grow", "볼륨과 파일 시스템 늘리기", function (r) {
    var v = lvmVals(r), from = r.pick([200, 300, 400]), to = from + r.pick([200, 300, 400]), lp;
    return { cond: ["마운트된 " + v.dir + " (" + v.fs + ") 의 LV " + v.vg + "/" + v.lv + " 를 " + to + "MiB 로 (앞뒤 20MiB 까지 인정)", "파일 시스템도 같이 늘어나야 해요"],
      setup: function (st) { lp = lvmReady(st, v, from, true); },
      goals: [{ t: "LV 크기", ok: function (st) { var s = st.lv[lvPath(v.vg, v.lv)].size; return s >= to - 20 && s <= to + 20; } }, { t: "파일 시스템", ok: function (st) { var L = lvPath(v.vg, v.lv); return st.lv[L].size > from && st.fs[L].size === st.lv[L].size; } }],
      model: ["lvextend -r -L " + to + "M " + lvPath(v.vg, v.lv)],
      alts: [["lvextend -L +" + (to - from) + "M /dev/mapper/" + v.vg + "-" + v.lv, v.fs === "xfs" ? "xfs_growfs " + v.dir : "resize2fs " + lvPath(v.vg, v.lv)]], hint: "lvextend -r 로 한 번에, 아니면 xfs_growfs / resize2fs" };
  });
  P(17, "trouble", "vg-full", "늘릴 공간이 없대요", function (r) {
    var v = lvmVals(r), nd = r.pick(["vdd", "sdd"]), lp;
    return { cond: [v.dir + " 를 +1G 늘리려는데 'Insufficient free space' 래요. 새 디스크 /dev/" + nd + " 를 쓸 수 있어요. 늘린 뒤 df 에도 보여야 해요."],
      setup: function (st) { lp = lvmReady(st, v, 1020, true); disk(st, nd, 2048); },
      diag: ["vgs", "lsblk"],
      goals: [{ t: "VG 공간 부족", ok: function (st) { return st.vg[v.vg].pvs.length >= 2; } }, { t: "LV·파일 시스템", ok: function (st) { var L = lvPath(v.vg, v.lv); return st.lv[L].size >= 1020 + 1024 && st.fs[L].size === st.lv[L].size; } }],
      model: ["pvcreate /dev/" + nd, "vgextend " + v.vg + " /dev/" + nd, "lvextend -r -L +1G " + lvPath(v.vg, v.lv)], alts: [["vgextend " + v.vg + " /dev/" + nd, "lvextend -L +1024M " + lvPath(v.vg, v.lv), v.fs === "xfs" ? "xfs_growfs " + v.dir : "resize2fs " + lvPath(v.vg, v.lv)]], hint: "vgs 의 VFree 를 보세요. pvcreate → vgextend → lvextend -r" };
  });
  P(17, "speed", "grow-speed", "늘리기 속도전", function (r) {
    var v = lvmVals(r), n = r.pick([10, 20, 25]);
    return { time: 30, cond: [lvPath(v.vg, v.lv) + " 를 " + n + " PE 더 늘리고 (" + v.fs + ", " + v.dir + " 에 마운트됨) 파일 시스템도 같이"],
      setup: function (st) { lvmReady(st, v, 200, true); },
      goals: [{ t: "LV", ok: function (st) { return st.lv[lvPath(v.vg, v.lv)].size === 200 + n * 4; } }, { t: "FS", ok: function (st) { return st.fs[lvPath(v.vg, v.lv)].size === 200 + n * 4; } }],
      model: ["lvextend -r -l +" + n + " " + lvPath(v.vg, v.lv)], hint: "-l +N 은 PE 개수" };
  });
  P(17, "scenario", "lv-fs-only", "늘렸는데 df 는 그대로", function (r) {
    var v = lvmVals(r);
    return { cond: [v.vg + "/" + v.lv + " 는 이미 늘어났는데 " + v.dir + " 의 df 크기가 그대로예요. LV 는 건드리지 말고 파일 시스템만 맞추세요."],
      setup: function (st) { lvmReady(st, v, 600, true); st.fs[lvPath(v.vg, v.lv)].size = 400; },
      goals: [{ t: "FS = LV", ok: function (st) { var L = lvPath(v.vg, v.lv); return st.fs[L].size === 600 && st.lv[L].size === 600; } }],
      model: [v.fs === "xfs" ? "xfs_growfs " + v.dir : "resize2fs " + lvPath(v.vg, v.lv)], hint: v.fs === "xfs" ? "xfs 는 마운트 지점에 xfs_growfs" : "ext4 는 장치에 resize2fs" };
  });

  /* ═════ 18 다른 파일 시스템 ═════ */
  P(18, "scenario", "vfat-lv", "vfat 볼륨", function (r) {
    var v = lvmVals(r), pe = r.pick([8, 16]), ext = r.pick([40, 60]), lp = lvPath(v.vg, v.lv), dev = "/dev/" + v.d;
    return { cond: ["VG " + v.vg + " (PE " + pe + "M) 를 " + dev + " 로 만들 것", "LV " + v.lv + " " + ext + " extents", "vfat 으로 포맷, " + v.dir + " 에 영구 마운트"],
      setup: function (st) { disk(st, v.d, 4096); },
      goals: [{ t: "VG", ok: function (st) { return st.vg[v.vg] && st.vg[v.vg].pe === pe; } }, { t: "LV", ok: function (st) { return st.lv[lp] && st.lv[lp].size === ext * pe; } }, { t: "vfat 마운트", ok: function (st) { return persistMount(st, v.dir, lp, "vfat"); } }],
      model: ["pvcreate " + dev, "vgcreate -s " + pe + "M " + v.vg + " " + dev, "lvcreate -l " + ext + " -n " + v.lv + " " + v.vg, "mkfs.vfat " + lp, "mkdir -p " + v.dir, "echo '" + lp + " " + v.dir + " vfat defaults 0 0' >> /etc/fstab", "mount -a"],
      alts: [["vgcreate -s " + pe + "M " + v.vg + " " + dev, "lvcreate -n " + v.lv + " -l " + ext + " " + v.vg, "mkfs -t vfat /dev/mapper/" + v.vg + "-" + v.lv, "mkdir " + v.dir, "vi /etc/fstab", "/dev/mapper/" + v.vg + "-" + v.lv + " " + v.dir + " vfat defaults 0 0", ":wq", "mount -a"]], hint: "mkfs.vfat, fstab 형식 칸도 vfat" };
  });
  P(18, "config", "fstab-vfat", "vfat fstab 줄", function (r) {
    var v = lvmVals(r);
    return { file: "/etc/fstab", cond: ["/dev/" + v.vg + "/" + v.lv + " (vfat) 를 " + v.dir + " 에 부팅 때 마운트, 기본 옵션"], pre: [],
      expect: [[["/dev/" + v.vg + "/" + v.lv, "/dev/mapper/" + v.vg + "-" + v.lv], v.dir, "vfat", "defaults", "0", "0"]], model: ["/dev/" + v.vg + "/" + v.lv + "  " + v.dir + "  vfat  defaults  0 0"], hint: "6칸" };
  });
  P(18, "scenario", "label-mount", "라벨로 마운트", function (r) {
    var d = r.pick(POOL.disk), lab = r.pick(["DATA", "BACKUP", "LOGS"]), dir = r.pick(POOL.dir);
    return { cond: ["/dev/" + d + "1 (이미 있는 파티션) 을 xfs 로, 라벨 " + lab, dir + " 에 LABEL=" + lab + " 로 영구 마운트"],
      setup: function (st) { disk(st, d, 4096); st.disks[d].parts.push({ n: 1, size: 1024 }); },
      goals: [{ t: "라벨", ok: function (st) { var f = st.fs["/dev/" + d + "1"]; return f && f.type === "xfs" && f.label === lab; } }, { t: "fstab LABEL", ok: function (st) { return Q.fstab(st).some(function (f) { return f.dev === "LABEL=" + lab && f.dir === dir && f.type === "xfs"; }) && st.mounts[dir] === "/dev/" + d + "1"; } }],
      model: ["mkfs.xfs -L " + lab + " /dev/" + d + "1", "mkdir -p " + dir, "echo 'LABEL=" + lab + " " + dir + " xfs defaults 0 0' >> /etc/fstab", "mount -a"], hint: "mkfs.xfs -L 라벨, fstab 첫 칸 LABEL=" };
  });
  P(18, "speed", "fs-speed", "mkfs 속도전", function (r) {
    var d = r.pick(POOL.disk);
    return { time: 30, cond: ["/dev/" + d + "1 은 xfs, /dev/" + d + "2 는 ext4, /dev/" + d + "3 은 vfat 으로"],
      setup: function (st) { disk(st, d, 4096); [1, 2, 3].forEach(function (n) { st.disks[d].parts.push({ n: n, size: 512 }); }); },
      goals: [["xfs", 1], ["ext4", 2], ["vfat", 3]].map(function (x) { return { t: x[0], ok: function (st) { return st.fs["/dev/" + d + x[1]] && st.fs["/dev/" + d + x[1]].type === x[0]; } }; }),
      model: ["mkfs.xfs /dev/" + d + "1", "mkfs.ext4 /dev/" + d + "2", "mkfs.vfat /dev/" + d + "3"], hint: "mkfs.형식 장치" };
  });

  /* ═════ 19 스왑 ═════ */
  P(19, "scenario", "swap-part", "스왑 파티션 추가", function (r) {
    var d = r.pick(POOL.disk), s = r.pick([512, 768, 1024]), dev = "/dev/" + d + "1";
    return { cond: ["/dev/" + d + " 에 " + s + "MiB 파티션을 만들어 스왑으로", "지금 켜고 부팅 때도 켜지게", "기존 스왑은 그대로"],
      setup: function (st) { disk(st, d, 4096, [s]); },
      goals: [{ t: "스왑 형식", ok: function (st) { return st.fs[dev] && st.fs[dev].type === "swap" && st.fs[dev].size === s; } }, { t: "켜짐", ok: function (st) { return !!st.swaps[dev] && !!st.swaps["/dev/rhel/swap"]; } }, { t: "fstab", ok: function (st) { return Q.fstab(st).some(function (f) { return f.cdev === dev && f.type === "swap"; }); } }],
      model: ["fdisk /dev/" + d, "mkswap " + dev, "echo 'UUID=" + Q.uuidOf(dev) + " none swap defaults 0 0' >> /etc/fstab", "swapon -a"],
      alts: [["parted -s /dev/" + d + " mklabel gpt mkpart primary linux-swap 1MiB " + (s + 1) + "MiB", "mkswap " + dev, "swapon " + dev, "vi /etc/fstab", dev + " swap swap defaults 0 0", ":wq"]], hint: "fdisk → mkswap → fstab (형식 swap) → swapon -a" };
  });
  P(19, "config", "fstab-swap", "스왑 fstab 줄", function (r) {
    var d = r.pick(POOL.disk), u = Q.uuidOf("/dev/" + d + "2");
    return { file: "/etc/fstab", cond: ["UUID " + u + " 인 스왑을 부팅 때 켜지게 (마운트 지점은 none 또는 swap)"], pre: [],
      expect: [["UUID=" + u, ["none", "swap"], "swap", ["defaults", "sw"], "0", "0"]], model: ["UUID=" + u + "  none  swap  defaults  0 0"], hint: "스왑은 마운트 지점 none, 형식 swap" };
  });
  P(19, "trouble", "swap-off", "스왑이 하나만 켜져요", function (r) {
    var d = r.pick(POOL.disk), dev = "/dev/" + d + "1";
    return { cond: [dev + " 를 스왑으로 추가했다는데 swapon --show 에 안 보여요. 재부팅해도 켜져야 해요."],
      setup: function (st) { disk(st, d, 4096); st.disks[d].parts.push({ n: 1, size: 512 }); st.files["/etc/fstab"].push(dev + "  none  swp  defaults 0 0"); },
      diag: ["swapon --show", "blkid " + dev, "tail /etc/fstab"],
      goals: [{ t: "mkswap 안 함", ok: function (st) { return st.fs[dev] && st.fs[dev].type === "swap" && !!st.swaps[dev]; } }, { t: "fstab 형식 오타", ok: function (st) { return Q.fstab(st).some(function (f) { return f.cdev === dev && f.type === "swap"; }) && !Q.fstab(st).some(function (f) { return f.type === "swp"; }); } }],
      model: ["mkswap " + dev, "sed -i 's/ swp / swap /' /etc/fstab", "swapon -a"], alts: [["mkswap " + dev, "swapon " + dev, "sed -i 's/swp/swap/' /etc/fstab"]], hint: "blkid 에 TYPE=swap 이 없으면 mkswap 부터. fstab 형식 칸 철자도" };
  });
  P(19, "scenario", "swap-lv", "스왑을 LV 로", function (r) {
    var vg = r.pick(POOL.vg), s = r.pick([256, 512]), d = r.pick(POOL.disk), lp = lvPath(vg, "swap2");
    return { cond: ["/dev/" + d + " 로 VG " + vg + " 를 만들고 LV swap2 " + s + "MiB 를 스왑으로", "지금 켜고 부팅 때도"],
      setup: function (st) { disk(st, d, 2048); },
      goals: [{ t: "LV", ok: function (st) { return st.lv[lp] && st.lv[lp].size === s; } }, { t: "켜짐", ok: function (st) { return !!st.swaps[lp]; } }, { t: "fstab", ok: function (st) { return Q.fstab(st).some(function (f) { return f.cdev === lp && f.type === "swap"; }); } }],
      model: ["vgcreate " + vg + " /dev/" + d, "lvcreate -L " + s + "M -n swap2 " + vg, "mkswap " + lp, "echo '/dev/mapper/" + vg + "-swap2 none swap defaults 0 0' >> /etc/fstab", "swapon -a"], hint: "lvcreate -L, mkswap, fstab, swapon -a" };
  });

  /* ═════ 20 성능 ═════ */
  P(20, "speed", "tuned-speed", "성능 설정 속도전", function (r) {
    var prof = r.pick(["throughput-performance", "balanced", "latency-performance", "network-throughput"]), pid = String(r.int(2000, 9000)), ni = r.pick([5, 10, 15]);
    return { time: 40, cond: ["tuned 를 켜고 부팅 때도", "프로파일을 " + prof + " 로", "PID " + pid + " 의 nice 값을 " + ni + " 로"],
      setup: function (st) { st.svc.tuned = { en: 0, act: 0 }; st.tuned = { active: "powersave", rec: "virtual-guest" }; st.procs = {}; st.procs[pid] = { cmd: "/usr/bin/dd if=/dev/zero of=/dev/null", ni: 0 }; },
      goals: [{ t: "tuned", ok: function (st) { return svcOn(st, "tuned"); } }, { t: "프로파일", ok: function (st) { return st.tuned.active === prof; } }, { t: "nice", ok: function (st) { return st.procs[pid].ni === ni; } }],
      model: ["systemctl enable --now tuned", "tuned-adm profile " + prof, "renice -n " + ni + " -p " + pid], hint: "enable --now, tuned-adm profile, renice -n 값 -p PID" };
  });
  P(20, "trouble", "tuned-off", "프로파일이 적용 안 돼요", function (r) {
    var rec = r.pick(["throughput-performance", "balanced", "latency-performance"]);
    return { cond: ["tuned-adm profile 이 'Cannot talk to TuneD daemon' 으로 실패해요. 이 서버의 권장 프로파일(tuned-adm recommend)로 맞추고 재부팅 뒤에도 유지돼야 해요."],
      setup: function (st) { st.svc.tuned = { en: 0, act: 0 }; st.tuned = { active: "powersave", rec: rec }; },
      diag: ["tuned-adm active", "systemctl status tuned"],
      goals: [{ t: "tuned 꺼짐", ok: function (st) { return svcOn(st, "tuned"); } }, { t: "프로파일", ok: function (st) { return st.tuned.active === rec; } }],
      model: ["systemctl enable --now tuned", "tuned-adm profile " + rec], hint: "데몬이 꺼져 있으면 프로파일을 못 바꿔요. tuned-adm recommend" };
  });
  P(20, "scenario", "renice", "CPU 많이 쓰는 프로세스", function (r) {
    var pid = String(r.int(3000, 9000)), ni = r.pick([5, 10, 15, 19]);
    return { cond: ["'stress' 프로세스의 우선순위(nice)를 " + ni + " 로 낮출 것 (PID 는 직접 찾기)", "새로 /usr/local/bin/batch.sh 를 nice " + ni + " 로 실행"],
      setup: function (st) { st.procs = {}; st.procs[pid] = { cmd: "stress --cpu 2", ni: 0 }; st.procs["1"] = { cmd: "/usr/lib/systemd/systemd", ni: 0 }; },
      goals: [{ t: "renice", ok: function (st) { return st.procs[pid].ni === ni; } }, { t: "nice 실행", ok: function (st) { return Object.keys(st.procs).some(function (p) { return st.procs[p].cmd === "/usr/local/bin/batch.sh" && st.procs[p].ni === ni; }); } }],
      model: ["renice -n " + ni + " -p " + pid, "nice -n " + ni + " /usr/local/bin/batch.sh"], alts: [["renice " + ni + " " + pid, "nice -n " + ni + " /usr/local/bin/batch.sh"]], hint: "ps 나 pgrep 으로 PID, renice -n 값 -p PID", needPid: pid };
  });
  P(20, "config", "tuned-unit", "systemd 서비스 유닛 쓰기", function (r) {
    var nm = r.pick(["backup", "report", "sync"]);
    return { file: "/etc/systemd/system/" + nm + ".service", cond: ["[Service] 에 ExecStart=/usr/local/bin/" + nm + ".sh, Type=oneshot", "[Install] 에 WantedBy=multi-user.target (4줄)"], pre: ["[Unit]", "Description=" + nm],
      expect: [["[Service]"], ["Type=oneshot"], ["ExecStart=/usr/local/bin/" + nm + ".sh"], ["[Install]"], ["WantedBy=multi-user.target"]], norm: function (l) { return l.replace(/\s*=\s*/, "="); },
      model: ["[Service]", "Type=oneshot", "ExecStart=/usr/local/bin/" + nm + ".sh", "[Install]", "WantedBy=multi-user.target"], hint: "[Service] Type=, ExecStart= / [Install] WantedBy=" };
  });
  P(20, "scenario", "timer", "systemd 타이머로 예약", function (r) {
    var nm = r.pick(["backup", "report"]), cal = r.pick(["daily", "weekly", "hourly"]);
    return { cond: ["/etc/systemd/system/" + nm + ".timer 를 만들어 OnCalendar=" + cal + " 로", "[Install] WantedBy=timers.target", "타이머를 지금 켜고 부팅 때도"],
      setup: function (st) { st.paths["/etc/systemd"] = { d: 1, o: "root", g: "root", m: "755" }; st.paths["/etc/systemd/system"] = { d: 1, o: "root", g: "root", m: "755" }; st.files["/etc/systemd/system/" + nm + ".service"] = ["[Service]", "ExecStart=/usr/local/bin/" + nm + ".sh"]; },
      goals: [{ t: "타이머 파일", ok: function (st) { var L = fileLines(st, "/etc/systemd/system/" + nm + ".timer").map(function (l) { return l.replace(/ ?= ?/, "="); }); return L.indexOf("[Timer]") >= 0 && L.indexOf("OnCalendar=" + cal) >= 0 && L.indexOf("WantedBy=timers.target") >= 0; } }, { t: "켬", ok: function (st) { return svcOn(st, nm + ".timer"); } }],
      model: ["vi /etc/systemd/system/" + nm + ".timer", "[Timer]", "OnCalendar=" + cal, "[Install]", "WantedBy=timers.target", ":wq", "systemctl daemon-reload", "systemctl enable --now " + nm + ".timer"], hint: "[Timer] OnCalendar=, [Install] WantedBy=timers.target, daemon-reload 후 enable --now" , timer: nm };
  });

  /* ═════ 대마왕전 마지막 문제 (v70): 늘 이 시나리오, 값만 바뀜. 레슨 세트에는 안 나옴 ═════ */
  var KING = { n: 16, type: "scenario", id: "king-final", title: "꺼진 마을 서버 되살리기", king: true, make: function (r) {
    var d = r.pick(POOL.disk), dev = "/dev/" + d, vg = "castlevg", lv = "helmet", lp = lvPath(vg, lv), dir = "/srv/helmet", g = "guards", pe = r.pick([8, 16]), ext = r.pick([40, 50, 60, 70]), fs = r.pick(["xfs", "ext4"]);
    return { king: true, cond: [dev + " 전체를 PV 로 써서 VG " + vg + " (PE " + pe + "M) 를 만들 것", "LV " + lv + " 를 " + ext + " PE 로 만들고 " + fs + " 로 포맷", dir + " 에 마운트하고 재부팅 뒤에도 유지", "그룹 " + g + " 를 만들고 " + dir + " 의 그룹을 " + g + " 로, 권한은 2770", "웹 서버 httpd 를 지금 켜고 부팅 때도 켜지게"],
      setup: function (st) { disk(st, d, 5120); st.pkgs.httpd = 1; st.svc.httpd = { en: 0, act: 0 }; },
      goals: [{ t: "VG·PE", ok: function (st) { return st.vg[vg] && st.vg[vg].pe === pe && st.vg[vg].pvs.indexOf(dev) >= 0; } }, { t: "LV 크기", ok: function (st) { return st.lv[lp] && st.lv[lp].size === ext * pe; } }, { t: "파일 시스템", ok: function (st) { return st.fs[lp] && st.fs[lp].type === fs; } },
        { t: "영구 마운트", ok: function (st) { return persistMount(st, dir, lp, fs); } }, { t: "그룹", ok: function (st) { return !!st.groups[g]; } }, { t: "공유 폴더", ok: function (st) { var M = Q.meta(st, dir); return st.mounts[dir] === lp && M && M.g === g && String(M.m) === "2770"; } }, { t: "웹 서버", ok: function (st) { return svcOn(st, "httpd"); } }],
      model: ["pvcreate " + dev, "vgcreate -s " + pe + "M " + vg + " " + dev, "lvcreate -l " + ext + " -n " + lv + " " + vg, "mkfs." + fs + " " + lp, "mkdir -p " + dir, "echo '" + lp + " " + dir + " " + fs + " defaults 0 0' >> /etc/fstab", "mount -a", "groupadd " + g, "chgrp " + g + " " + dir, "chmod 2770 " + dir, "systemctl enable --now httpd"],
      alts: [["groupadd " + g, "vgcreate " + vg + " " + dev + " -s " + pe + "M", "lvcreate -n " + lv + " -l " + ext + " " + vg, "mkfs -t " + fs + " " + lp, "mkdir " + dir, "vi /etc/fstab", lp + " " + dir + " " + fs + " defaults 0 0", ":wq", "mount " + dir, "chown :" + g + " " + dir, "chmod 2770 " + dir, "systemctl enable httpd", "systemctl start httpd"]],
      hint: "디스크 → VG → LV → 파일 시스템 → fstab → 그룹과 권한 → 서비스 순서로" };
  } };
  function find(id) { return id === KING.id ? KING : BANK.filter(function (p) { return p.id === id; })[0] || null; }
  /* 속도전 제한 시간 (v70): 칠 글자 수를 함께 봄. 휴대폰(손가락)은 최소 두 배 */
  function speedTime(x, touch) {
    var n = x.model.join("").length, up = function (v) { return Math.ceil(v / 5) * 5; };
    return touch ? Math.max(x.time * 2, up(n * 0.6)) : Math.max(x.time, up(n * 0.25));
  }

  /* ───── 인스턴스 만들기 ───── */
  var TYPE = {
    scenario: { tag: "🎯 실전 시나리오", sub: "조건을 읽고, 처음부터 끝까지 혼자 해내세요", xp: 40 },
    config: { tag: "📝 설정 파일 직접 쓰기", sub: "들어갈 줄을 통째로 쓰세요", xp: 30 },
    trouble: { tag: "🚨 장애 해결", sub: "무엇이 잘못됐는지 찾아서 고치세요", xp: 40 },
    speed: { tag: "⚡ 기억 속도전", sub: "시간 안에, 보기 없이 전부 쓰세요", xp: 30 }
  };
  /* 영어 낱말·숫자 뒤의 조사: 읽는 소리의 받침에 맞춤 (helmet 을, kim 은, sdb1 을, PE 로, v71) */
  function batchim(w) {   /* 0 없음, 1 있음, 2 ㄹ */
    if (/\d[KMGT]$/.test(w)) return 0;
    var s = w.split(/[^A-Za-z0-9]+/).pop(), c = s.slice(-1);
    if (/\d/.test(c)) return "178".indexOf(c) >= 0 ? 2 : "036".indexOf(c) >= 0 ? 1 : 0;
    if (s.length === 1 || (/^[A-Z]+$/.test(s) && !/^(BACKUP|SWAP)$/.test(s))) return /[LR]/i.test(c) ? 2 : /[MN]/i.test(c) ? 1 : 0;
    s = s.toLowerCase();
    return /(l|ile|ble)$/.test(s) ? 2 : /(m|n|ng|ap|app|up|ep|ip|op|eb|et|at|it|ag|ack|^park)$/.test(s) ? 1 : 0;
  }
  var JO = { "을": ["를", "을"], "를": ["를", "을"], "은": ["는", "은"], "는": ["는", "은"], "이": ["가", "이"], "가": ["가", "이"], "와": ["와", "과"], "과": ["와", "과"], "로": ["로", "으로"], "으로": ["로", "으로"] };
  function josaFix(t) {
    return String(t || "").replace(/([A-Za-z0-9_\/.:%&*-]*[A-Za-z0-9])(['"]?)( ?)(으로|로|를|을|가|이|은|는|와|과)(?=[\s,.)·]|$)/g, function (all, w, q, sp, j) { var b = batchim(w); return w + q + sp + JO[j][b === 2 && /로$/.test(j) ? 0 : b ? 1 : 0]; });
  }
  function inst(p, seed) {
    var r = rng(seed), x = p.make(r);
    x.id = p.id; x.n = p.n; x.type = p.type; x.title = p.title; x.seed = seed;
    x.cond = x.cond.map(josaFix); x.hint = josaFix(x.hint);
    x.tag = TYPE[p.type].tag; x.sub = TYPE[p.type].sub;
    return x;
  }
  /* 가짜 시스템 상태 새로 만들기 (문제 setup 까지) */
  function start(x) {
    var st = SIM.fresh();
    if (x.timer) { st.svc[x.timer + ".timer"] = null; }
    if (x.setup) x.setup(st);
    if (x.timer) { var nm = x.timer + ".timer"; st.svc[nm] = undefined; delete st.svc[nm]; st.timerUnit = nm; }
    st.hist = "";
    return st;
  }
  /* 한 줄 실행 + 기록 (systemd 타이머 유닛 파일이 생기면 서비스로 등록) */
  function exec(x, st, line) {
    var hs0 = JSON.stringify(Q.hurtFstab(st)), all0 = goalsMet(x, st).every(Boolean), res = SIM.run(st, line);
    if (res.soft) res.out = String(res.out).replace(/^안내:.*$/gm, josaFix);   /* 폴더·파일 이름 뒤 조사 (v76) */
    if (!st.ed) st.hist += "\n" + line;
    if (st.timerUnit && st.files["/etc/systemd/system/" + st.timerUnit] && !st.svc[st.timerUnit.replace(/\.service$/, "")]) st.svc[st.timerUnit] = { en: 0, act: 0 };
    var hurt = st.ed ? [] : Q.hurtFstab(st);
    /* 새로 망가뜨렸을 때와, 다른 조건이 모두 맞은 순간에만 알림. cat 같은 조회마다 되풀이하지 않음 (v73) */
    if (hurt.length && (JSON.stringify(hurt) !== hs0 || (!all0 && goalsMet(x, st).every(Boolean)))) res.warn = "⚠ /etc/fstab 의 다른 줄(" + hurt.map(function (f) { return f.dir === "none" ? "스왑" : f.dir; }).join(", ") + ")도 바뀌었어요. 실제 서버라면 재부팅이 안 돼요. 아래 줄로 되돌려야 통과해요 (vi, sed 모두 돼요):\n" + hurt.map(function (f) { return f.raw.replace(/\s+/g, " "); }).join("\n");
    return res;
  }
  /* 조건 줄마다 어느 채점 항목이 맞아야 ✓ 인지 (v72). 없으면 줄이 하나일 땐 전부, 줄 수와 항목 수가 같으면 순서대로. 빈 줄([])은 설명이거나 지키기만 하면 되는 조건 */
  var LINES = {
    "h4-team": [[0], [1, 2], [3], [4, 5, 6]], "h5-acl": [[], [0], [1], []], "h6-cron-speed": [[], [0], [1], [2]], "h8-tar-make": [[1], [0]], "h12-autofs-setup": [[0, 1, 2], [2], [3]],
    "h13-sudo-admins": [[0, 1, 2], [3], [3]], "h14-ct-service": [[0], [1], [2, 3]], "h15-rd-break": [[], [0, 1], [2], [3, 4]], "h16-lvm-full": [[0], [1], [2], [3, 4]],
    "h19-swap-part": [[0], [1, 2], []], "h19-swap-lv": [[0], [1, 2]], "h20-timer": [[0], [0], [1]], "king-final": [[0], [1, 2], [3], [4, 5], [6]]
  };
  function lineMap(x) {
    if (x.type !== "scenario" && x.type !== "speed") return null;
    if (LINES[x.id]) return LINES[x.id];
    var all = x.goals.map(function (g, i) { return i; });
    return x.cond.length === 1 ? [all] : x.cond.length === all.length ? all.map(function (i) { return [i]; }) : null;
  }
  /* 조건 줄마다 { n: 맞은 항목, all: 모두 } */
  function lines(x, met) { var m = lineMap(x); return m && m.map(function (l) { return { n: l.filter(function (i) { return met[i]; }).length, all: l.length }; }); }
  /* 핵심 명령 묶음 (v72): 한 보스전 안에서 같은 묶음은 한 번만. 대마왕의 마지막 문제와 겹치는 묶음도 앞에서 뺌 */
  var KITS = {
    "h1-net-static": "nmcli", "h1-net-down": "nmcli", "h1-net-speed": "nmcli", "h1-hosts": "hosts", "h2-repo-file": "repofile", "h2-repo-broken": "repofile", "h2-repo-install": "addrepo", "h2-repo-speed": "addrepo",
    "h3-user-speed": "useradd", "h3-user-svc": "useradd", "h3-user-login": "login", "h3-login-defs": "defs", "h4-team": "group", "h4-lost-group": "group", "h4-group-speed": "group", "h4-user-expire": "expire",
    "h5-shared-dir": "perm", "h5-dir-write": "perm", "h5-perm-speed": "perm", "h5-acl": "acl", "h6-cron-line": "cron", "h6-cron-user": "cron", "h6-cron-speed": "cron", "h6-cron-dead": "cronfix",
    "h7-chrony": "chrony", "h7-ntp-sync": "chrony", "h7-ntp-off": "ntpfix", "h7-time-speed": "timedate", "h8-tar-make": "tarmake", "h8-tar-speed": "tarmake", "h8-tar-extract": "tarx", "h8-tar-wrong": "tarfix",
    "h9-find-copy": "findcp", "h9-find-size": "find", "h9-find-speed": "find", "h9-find-suid": "find", "h10-grep-save": "grep", "h10-grep-user": "grep", "h10-grep-clean": "grepv", "h10-grep-speed": "grep grepv",
    "h11-web-boot": "webon", "h11-web-port": "port webon", "h11-web-403": "fcontext", "h11-selinux-speed": "port", "h11-httpd-conf": "httpdconf", "h12-automap": "autofs", "h12-autofs-setup": "autofs", "h12-autofs-fail": "autofs", "h12-autofs-wild": "autofs",
    "h13-sudo-group": "sudo", "h13-sudo-cmd": "sudocmd", "h13-sudo-admins": "sudo", "h13-sudo-speed": "sudo", "h14-ct-build": "build", "h14-ct-service": "container", "h14-ct-boot": "container", "h14-containerfile": "containerfile",
    "h15-rd-break": "rescue", "h15-rd-speed": "rescue", "h15-rd-half": "rescue", "h15-boot-target": "target", "h16-lvm-full": "lvm fstab", "h16-fstab-uuid": "fstab", "h16-lvm-noboot": "fstabfix", "h16-lvm-speed": "lvm",
    "h17-lv-grow": "grow", "h17-vg-full": "grow lvm", "h17-grow-speed": "grow", "h17-lv-fs-only": "growfs", "h18-vfat-lv": "lvm fstab", "h18-fstab-vfat": "fstab", "h18-label-mount": "mkfs fstab", "h18-fs-speed": "mkfs",
    "h19-swap-part": "swap fstab", "h19-fstab-swap": "swap fstab", "h19-swap-off": "swap fstabfix", "h19-swap-lv": "swap lvm fstab", "h20-tuned-speed": "tuned nice", "h20-tuned-off": "tuned", "h20-renice": "nice", "h20-tuned-unit": "unit", "h20-timer": "timer",
    "king-final": "lvm fstab fstabfix mkfs perm webon groupadd"
  };
  /* v73: 위 표에 더해, 조건·모범 답안·다른 풀이에 실제로 나오는 명령에서 저절로 뽑음. 문제를 고치면 묶음도 따라 바뀜 */
  var CMDS = [["groupadd", /^groupadd\b/], ["webon", /^systemctl .*\b(enable|start)\b.*\bhttpd\b/], ["useradd", /^useradd\b/], ["perm", /^(chmod [0-7]{4}|chmod g\+|chgrp)\b/], ["lvm", /^(pvcreate|vgcreate|lvcreate|vgextend)\b/], ["mkfs", /^mkfs\b/], ["grow", /^lvextend\b/],
    ["fstab", />> ?\/etc\/fstab/], ["swap", /^mkswap\b/], ["port", /^semanage port\b/], ["fcontext", /^semanage fcontext\b/], ["sudo", />> ?\/etc\/sudoers|> ?\/etc\/sudoers\.d/], ["nmcli", /^nmcli\b/], ["acl", /^setfacl\b/],
    ["timedate", /^timedatectl\b/], ["tarx", /^tar -?x/], ["find", /^find\b/], ["addrepo", /^dnf config-manager\b/], ["tuned", /^tuned-adm\b/], ["nice", /^(re)?nice\b/], ["container", /^podman (run|generate)\b/], ["build", /^podman build\b/], ["autofs", /\/etc\/auto\./], ["rescue", /^chroot\b/]];
  var KC = {};
  function kits(id) {
    if (KC[id]) return KC[id];
    var o = {}, p = find(id); (KITS[id] || "").split(" ").forEach(function (k) { if (k) o[k] = 1; });
    if (p && p.type !== "config") for (var s = 1; s < 40; s++) { var x = inst(p, s * 101); [x.model].concat(x.alts || []).forEach(function (q) { q.forEach(function (l) { CMDS.forEach(function (c) { if (c[1].test(l)) o[c[0]] = 1; }); }); }); }
    return KC[id] = Object.keys(o);
  }
  /* 조회 명령: 틀려도 하트를 잃지 않고, 결과 아래 메모도 붙이지 않음 (app.js 와 같이 씀) */
  var READ = /^(cat|ls|ll|grep|head|tail|less|more|lsblk|blkid|df|findmnt|free|id|getent|ip|vgs|pvs|lvs|vgdisplay|lvdisplay|pvdisplay|getenforce|sestatus|getsebool|getfacl|stat|file|chronyc|ps|pgrep|top|journalctl|which|rpm|hostname|pwd|whoami|date|wc|sort|find|tar t|tar -t)\b|^systemctl( --user)? (status|is-|list|get-default|cat)|^(tuned-adm (active|recommend|list))|^nmcli (con|connection|c)( show|\s*$)|^swapon (--show|-s)|^passwd -S|^chage -l|^crontab (-u \S+ )?-l|^crontab -l|^firewall-cmd .*--(list|get|query|state)|^semanage \w+ -l|^podman (ps|images|logs|inspect)|^loginctl show|^mount -a$|^mount$|^timedatectl( status| list-timezones)?$|^hostnamectl( status)?$|^(parted|sfdisk) .*\b(print|-l)$|^parted -l|^[fg]disk -l|^dnf (repolist|list|info|search)|^visudo -c|^sed (?!(.*\s)?(-\w*i|--in-place))/;
  function reads(line) { return READ.test(String(line).trim().replace(/^sudo\s+/, "")); }
  /* 명령 뒤에 붙일 회색 메모 (v72). 기준은 하나: 상태가 바뀌었나. 조회 명령·오류·편집 중·새 조건을 맞춘 명령에는 안 붙음 */
  function note(x, st, line, r, g0, g1, changed) {
    if (st.ed || r.soft) return "";
    /* 시스템 줄을 망가뜨린 명령에는 경고만, 엉뚱한 폴더에 만든 유닛 파일은 이미 안내함 (v75) */
    if (r.warn && changed || /에 있는 파일만 찾아요/.test(r.out || "")) return "";
    var down = x.goals.filter(function (g, i) { return g0[i] && !g1[i]; }), l = String(line).trim().replace(/^sudo\s+/, "");
    if (down.length && /^podman (rm|stop)\b/.test(l)) return Object.keys(st.files).some(function (f) { return /\/\.config\/systemd\/user\/[^/]+\.service$/.test(f) && /podman run /.test(st.files[f].join("\n")); }) ? "컨테이너를 정리했어요 · 서비스를 켜면 새로 만들어져요" : "컨테이너를 정리했어요 · 다시 만들어야 해요";
    if (down.length) return down.some(function (g) { return g.re; }) ? "설정을 바꿔서 앞에서 맞춘 조건이 풀렸어요. 서비스를 다시 시작해야 새 설정이 적용돼요." : "앞에서 맞춘 조건이 풀렸어요" + (x.type === "trouble" ? "" : ": " + down.map(function (g) { return g.t; }).join(", "));
    if (r.err || g1.some(function (g, i) { return g && !g0[i]; }) || g1.every(Boolean)) return "";
    if (/^hostname\s+[^-]/.test(l)) return "지금만 바뀌었어요 · 재부팅하면 사라져요";
    if (!changed && /^systemctl( --user)? daemon-reload\b/.test(l)) return "유닛 파일을 다시 읽었어요";   /* 꼭 필요했던 경우에만 나중에 ✓ (v76) */
    if (changed || /^(partprobe|udevadm)\b/.test(l)) return "반영됨 · 다음 단계 필요";
    return reads(l) || /^(:q!?|clear|exit|logout)$|^cd\b/.test(l) ? "" : "변화 없음";
  }
  /* 앞에서 '반영됨'이던 명령이 지금 맞은 조건에 꼭 필요했나 (v73): 그 명령만 빼고 처음부터 다시 돌려 봐서, 새로 맞은 조건이 하나라도 안 맞으면 도운 것.
     blocks = [[명령 줄…]…] (vi 는 :wq 까지 한 묶음), k = 확인할 묶음, now = 방금 새로 맞은 조건 번호 */
  function helped(x, blocks, k, now) {
    var st = start(x);
    blocks.forEach(function (b, i) { if (i !== k) b.forEach(function (l) { exec(x, st, l); }); });
    var g = goalsMet(x, st); return now.some(function (i) { return !g[i]; });
  }
  function goalsMet(x, st) { return x.goals.map(function (g) { try { return !!g.ok(st); } catch (e) { return false; } }); }
  /* 상태가 바뀌었는지 비교할 글자 (기록·자동으로 만든 파일은 빼고, v71) */
  function sig(st) { return JSON.stringify(st, function (k, v) { return /^(hist|last|vf|tick|mtime|edited|reloaded|tmpHost|cwd|cwdOld)$/.test(k) || ((k === "/etc/passwd" || k === "/etc/group") && st.vf && st.vf[k]) ? undefined : v; }); }
  function solved(x, st) { return goalsMet(x, st).every(Boolean) && !Q.hurtFstab(st).length; }   /* 시스템의 fstab 줄이 망가졌으면 통과 못 함 (v72) */
  /* 모범 답안을 처음부터 돌려 보기 (verify 용) */
  function runAll(x, lines) {
    var st = start(x), errs = [];
    if (x.needPid) {}
    lines.forEach(function (l) { var res = exec(x, st, l); if (res.err) errs.push(l + " → " + res.out); });
    return { st: st, ok: solved(x, st), errs: errs, met: goalsMet(x, st) };
  }

  /* ───── 설정 파일 채점 (필드별, 공백 개수 무관) ───── */
  function fieldOk(spec, got) {
    if (spec instanceof RegExp) return spec.test(got || "");
    if (Array.isArray(spec)) return spec.indexOf(got) >= 0;
    return spec === got;
  }
  function judgeLine(x, spec, line) {
    var l = String(line || "").trim(); if (x.norm) l = x.norm(l);
    var f = l.split(/\s+/), res = [];
    for (var i = 0; i < spec.length; i++) {
      var s = spec[i];
      if (s && s.rest != null) { var rest = f.slice(i).join(" "); res.push(Array.isArray(s.rest) ? s.rest.indexOf(rest) >= 0 : s.rest === rest); return { fields: res, extra: false, toks: f.slice(0, i).concat(rest ? [rest] : []) }; }
      res.push(fieldOk(s, f[i]));
    }
    return { fields: res, extra: f.length > spec.length, toks: f };
  }
  /* 틀린 칸에서 어디가 틀렸는지 (v74): [맞은 앞, 틀린 낱말, 맞은 뒤]. 낱말 경계(공백 / = . : , ")까지 넓힘 */
  function wrongPart(got, want) {
    var g = String(got || ""), w = String(want || ""), a = 0, b = 0, B = /[\s\/=.:,"\[\]()]/;
    while (a < g.length && a < w.length && g[a] === w[a]) a++;
    while (b < g.length - a && b < w.length - a && g[g.length - 1 - b] === w[w.length - 1 - b]) b++;
    while (a > 0 && !B.test(g[a - 1])) a--;
    function cut(s) { return b < s.length && B.test(s[s.length - b - 1]); }   /* 뒤쪽 낱말이 양쪽에서 똑같이 시작하면 맞은 것 */
    while (b > 0 && !B.test(g[g.length - b]) && !(cut(g) && cut(w))) b--;
    if (a >= g.length - b) return ["", g, ""];
    if (!g.slice(a, g.length - b).trim()) while (a > 0 && !B.test(g[a - 1])) a--;   /* 빈칸만 틀렸으면 앞 낱말까지 */
    return [g.slice(0, a), g.slice(a, g.length - b), g.slice(g.length - b)];
  }
  /* 채점한 줄을 [{t, bad}] 로: 칸 수가 맞으면 칸마다, 안 맞으면 처음 틀린 칸부터 뒤를 통째로 견줘서 맞게 쓴 칸은 안 칠함 (v75) */
  function marks0(r) {
    var T = r.toks || [], W = r.wants || [], out = [];
    function put(t, bad) { if (t) out.push({ t: t, bad: bad }); }
    function diff(g, w) { var p = wrongPart(g, w); put(p[0]); put(p[1], true); put(p[2]); }
    if (T.length === r.fields.length) { T.forEach(function (t, i) { if (r.fields[i] !== false) put(t); else diff(t, W[i]); put(" "); }); return out; }
    var k = 0; while (k < T.length && r.fields[k]) k++;
    put(T.slice(0, k).join(" ") + (k ? " " : ""));
    var g = T.slice(k).join(" "), w = W.slice(k).join(" ");
    if (!g) return out;
    if (w && (w.slice(-g.length - 1) === " " + g || w.slice(0, g.length + 1) === g + " ")) put(g); else if (!w) put(g, true); else diff(g, w);
    return out;
  }
  /* 채점할 때 정리한 글자(marks0)의 색을 친 그대로의 줄(r.got)에 옮김: 빈칸까지 원래대로 (v76) */
  function marks(r) {
    var M = marks0(r), raw = String(r.got || ""), bare = function (s) { return s.replace(/\s+/g, ""); }, on = [], out = [], i, k = 0;
    if (!raw) return M;
    if (bare(raw) === bare(M.map(function (m) { return m.t; }).join(""))) {
      var f = []; M.forEach(function (m) { for (var j = 0; j < bare(m.t).length; j++) f.push(!!m.bad); });
      for (i = 0; i < raw.length; i++) on[i] = /\s/.test(raw[i]) ? null : f[k++];
      for (i = 0; i < raw.length; i++) if (on[i] === null) { var n = i; while (n < raw.length && on[n] === null) n++; on[i] = !!(on[i - 1] && on[n]); }
    } else {
      for (i = 0; i < M.length; i++) if (M[i].bad) { var w = M[i].t.trim(), at = raw.indexOf(w, k); if (!w || at < 0) return M; for (var q = at; q < at + w.length; q++) on[q] = true; k = at + w.length; }
    }
    for (i = 0; i < raw.length; i++) { var b = !!on[i], l = out[out.length - 1]; if (l && !!l.bad === b) l.t += raw[i]; else out.push(b ? { t: raw[i], bad: true } : { t: raw[i] }); }
    return out;
  }
  function judgeConfig(x, lines) {
    var user = lines.map(function (l) { return String(l).trim(); }).filter(function (l) { return l && !(l[0] === "#" && !x.expect.some(function (e) { return typeof e[0] === "string" && e[0][0] === "#"; })); });
    /* 줄 짝짓기 (v74): 딱 맞는 줄 먼저, 그다음 키(첫 칸, fstab 은 마운트 지점)가 같은 줄, 나머지는 가장 비슷한 줄끼리 */
    var used = {}, rows = [], pairs = [], ki = x.file === "/etc/fstab" ? 1 : 0;
    x.expect.forEach(function (spec, k) {
      user.forEach(function (u, i) {
        var j = judgeLine(x, spec, u), n = j.fields.filter(Boolean).length - (j.extra ? 0.5 : 0), full = j.fields.every(Boolean) && !j.extra;
        if (n > 0) pairs.push({ k: k, i: i, j: j, full: full, sc: (full ? 1000 : 0) + (spec.length > 1 && j.fields[ki] ? 100 : 0) + n });
      });
    });
    pairs.sort(function (a, b) { return b.sc - a.sc || a.k - b.k || a.i - b.i; }).forEach(function (q) {
      if (used[q.i] || rows[q.k]) return;
      used[q.i] = 1; rows[q.k] = { want: x.model[q.k], got: user[q.i], toks: q.j.toks, fields: q.j.fields, extra: q.j.extra, ok: q.full };
      if (!q.full) rows[q.k].wants = judgeLine(x, x.expect[q.k], x.model[q.k]).toks;
    });
    x.expect.forEach(function (spec, k) { if (!rows[k]) rows[k] = { want: x.model[k], got: "", fields: spec.map(function () { return false; }), ok: false }; });
    var extra = user.filter(function (u, i) { return !used[i]; });
    return { ok: rows.every(function (r) { return r.ok; }) && !extra.length, rows: rows, extra: extra };
  }

  /* ───── 세트 뽑기: 그 레슨 은행에서 무작위 3~5문제, 유형 섞어서 ───── */
  function forLesson(n) { return BANK.filter(function (p) { return p.n === n; }); }
  function pickSet(n, seed) {
    var r = rng(seed), all = forLesson(n), k = Math.min(all.length, r.int(3, 5));
    var byT = {}; all.forEach(function (p) { (byT[p.type] = byT[p.type] || []).push(p); });
    var out = [], types = r.shuffle(Object.keys(byT));
    types.forEach(function (t) { if (out.length < k) out.push(r.pick(byT[t])); });
    r.shuffle(all).forEach(function (p) { if (out.length < k && out.indexOf(p) < 0) out.push(p); });
    return r.shuffle(out).map(function (p, i) { return inst(p, (seed * 31 + i * 7919 + 17) >>> 0); });
  }
  function titleOf(id) { var p = find(id); return p ? p.title : id; }
  function skeleton(line) { return String(line).split(" ").map(function (w, i) { return i === 0 || /^-/.test(w) || /^[|>]+$/.test(w) || /^:/.test(w) ? w : w.replace(/[^\/=.:,@{}\\;|>'"\[\]()%*#-]/g, "_"); }).join(" "); }

  var HB = { BANK: BANK, KING: KING, find: find, speedTime: speedTime, TYPE: TYPE, rng: rng, inst: inst, start: start, exec: exec, goalsMet: goalsMet, helped: helped, hurt: Q.hurtFstab, lines: lines, lineMap: lineMap, kits: kits, KITS: KITS, reads: reads, note: note, sig: sig, josaFix: josaFix, solved: solved, runAll: runAll, judgeConfig: judgeConfig, wrongPart: wrongPart, marks: marks, judgeLine: judgeLine, forLesson: forLesson, pickSet: pickSet, titleOf: titleOf, skeleton: skeleton };
  if (typeof module !== "undefined" && module.exports) module.exports = HB;
  else root.HB = HB;
})(this);
