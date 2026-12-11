/* 자동 검증: node tools/verify.js
   - 모든 문항의 정답과 alt 가 정답 처리되는지
   - 조립형: 정답 조각이 은행에 모두 있는지, 은행 조각으로 정답을 만들 수 있는지
   - 객관식/빈칸: 오답 선택지가 오답 처리되는지 (같은 뜻이 오답으로 섞이지 않았는지)
   - 함정 위치가 올바른지, 레슨 데이터가 빠짐없는지
   - 동등 표기/오답 표기 사례 */
var path = require("path");
var RJ = require(path.join(__dirname, "../js/judge.js"));
var QZ = require(path.join(__dirname, "../js/quiz.js"));
var D = require(path.join(__dirname, "../js/data.js"));

var fail = 0, pass = 0, warn = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log("실패: " + msg); } }
function wn(msg) { warn++; console.log("주의: " + msg); }

var items = [];
var lessonNums = {};
D.LESSONS.forEach(function (l) {
  lessonNums[l.n] = 1;
  ok(/^[0-9a-f]{32}$/.test(l.block), "레슨 " + l.n + " 노션 블록 ID 형식");
  ok(l.intro && l.cond && l.t && l.c, "레슨 " + l.n + " 소개/조건/제목");
  ok(l.terms.length >= 4, "레슨 " + l.n + " 짝맞추기용 용어 4개 이상 (" + l.terms.length + ")");
  l.s.forEach(function (it) { items.push(it); });
});
for (var n = 1; n <= 20; n++) ok(lessonNums[n], "노션 문제 " + n + " 수록");
D.UNITS.forEach(function (u) { u.ls.forEach(function (n) { ok(lessonNums[n], "유닛 " + u.t + " 의 레슨 " + n + " 존재"); }); });

var typeCount = { typed: 0, assemble: 0, mc: 0, blank: 0 };
items.forEach(function (it) {
  var tag = "[" + it.id + "] " + it.a;
  ok(it.q && it.w && it.tip, tag + " : 지시문/힌트/설명");
  ok(RJ.judge(it.a, it), tag + " : 정답이 정답 처리");
  ok(RJ.judge("  " + it.a.split(" ").join("   ") + " ", it), tag + " : 공백이 많아도 정답 처리");
  it.alt.forEach(function (a) { ok(RJ.judge(a, it), tag + " : alt 정답 처리 → " + a); });
  ok(!RJ.judge("", it), tag + " : 빈 입력은 오답");

  var a = QZ.toks(it);
  it.t.forEach(function (t) {
    ok(t.length === 3 && typeof t[1] === "number" && t[1] >= 0 && t[1] < a.length, tag + " : 함정 위치 범위 " + JSON.stringify(t[0]));
    ok(a[t[1]] !== t[0], tag + " : 함정 조각이 그 자리의 정답과 다름 " + t[0]);
  });
  if (it.t.length < 2) wn(tag + " : 함정이 2개 미만");

  /* 조립형 */
  var bank = QZ.bank(it), rest = bank.slice();
  var allIn = a.every(function (w) { var k = rest.indexOf(w); if (k < 0) return false; rest.splice(k, 1); return true; });
  ok(allIn, tag + " : 조립형 은행에 정답 조각이 모두 있음");
  ok(RJ.judge(a.join(" "), it), tag + " : 은행 조각을 정답 순서로 놓으면 정답");

  /* 객관식 */
  QZ.mcOptions(it).forEach(function (o) {
    ok(RJ.judge(o.text, it) === o.ok, tag + " : 객관식 선택지 판정 일치 → " + o.text);
  });
  /* 빈칸 */
  var b = QZ.blank(it);
  if (b) b.choices.forEach(function (c) {
    var t = b.tokens.slice(); t[b.idx] = c.text;
    ok(RJ.judge(t.join(" "), it) === c.ok, tag + " : 빈칸 선택지 판정 일치 → " + c.text);
  });
  if (b) ok(b.choices.length >= 3, tag + " : 빈칸 선택지 3개 이상 (" + b.choices.length + ")");
  QZ.types(it).forEach(function (t) { typeCount[t]++; });
  ok(QZ.types(it).length >= 2, tag + " : 문제 유형 2개 이상");
});

/* 지시문이 같으면 답도 같아야 함 (섞어 풀기에서 헷갈리지 않게) */
var byQ = {};
items.forEach(function (it) { var k = byQ[it.q]; if (k) ok(RJ.judge(k.a, it) && RJ.judge(it.a, k), "지시문이 같은데 답이 다름: " + it.id + " / " + k.id); else byQ[it.q] = it; });

/* 동등 표기 / 오답 표기 사례 */
function byId(id) { return items.filter(function (x) { return x.id === id; })[0]; }
var CASES = [
  ["3-1", "useradd manalo -u 2334", true], ["3-1", "useradd --uid 2334 manalo", true], ["3-1", "useradd --uid=2334 manalo", true],
  ["3-1", "useradd -U 2334 manalo", false],
  ["4-2", "useradd natasha -G sysmgrs", true], ["4-2", "useradd -g sysmgrs natasha", false],
  ["4-4", "usermod -a -G sysmgrs harry", true], ["4-4", "usermod -G sysmgrs -a harry", true], ["4-4", "usermod -G sysmgrs harry", false],
  ["4-5", "useradd sarah -s /sbin/nologin", true], ["4-5", "useradd --shell /sbin/nologin sarah", true],
  ["5-3", "chown :sysadms /home/manager/", true], ["5-3", "chown sysadms /home/manager", false],
  ["5-5", "ls -dl /home/manager", true], ["5-5", "ls -l -d /home/manager", true], ["5-5", "ls -l /home/manager", false],
  ["6-1", "systemctl enable --now crond.service", true], ["6-1", "systemctl --now enable crond", true], ["6-1", "systemctl enable crond", false],
  ["6-2", "crontab -e -u harry", true], ["6-2", "crontab -u harry -l", false],
  ["7-1", "dnf install -y chrony", true], ["7-1", "dnf install chrony -y", true], ["7-1", "yum -y install chrony", true], ["7-1", "dnf install chrony", true],
  ["7-3", "vim /etc/chrony.conf", true],
  ["7-6", "chronyc -v sources", false],
  ["8-1", "tar -cvjf /root/backup.tar.bz2 /usr/local", true], ["8-1", "tar cjf /root/backup.tar.bz2 /usr/local", true],
  ["8-1", "tar -cjvf /root/backup.tar.bz2 /usr/local/", true], ["8-1", "tar -c -j -f /root/backup.tar.bz2 /usr/local", true],
  ["8-1", "tar -cvfj /root/backup.tar.bz2 /usr/local", false], ["8-1", "tar cvf /root/backup.tar.bz2 /usr/local", false],
  ["8-1", "tar czf /root/backup.tar.bz2 /usr/local", false],
  ["8-2", "tar tf /root/backup.tar.bz2", true], ["8-2", "tar -tvjf /root/backup.tar.bz2", true], ["8-2", "tar tzf /root/backup.tar.bz2", false],
  ["9-2", "find / -user natasha -exec cp -a {} /root/natashafiles \\;", true], ["9-2", "find / -user natasha -exec cp -a '{}' /root/natashafiles/ ';'", true],
  ["9-2", "find / -user natasha -exec cp -a {} /root/natashafiles/ ;", false], ["9-2", "find / -exec cp -a {} /root/natashafiles/ \\; -user natasha", false],
  ["10-1", "grep 'ng' /usr/share/xml/iso-codes/iso_639_3.xml >/root/list", true], ["10-1", "grep \"ng\" /usr/share/xml/iso-codes/iso_639_3.xml> /root/list", true],
  ["10-2", "wc -l </root/list", true],
  ["1-3", "nmcli con show", true], ["1-3", "nmcli c s", true], ["1-4", "nmcli con up ens160", true], ["1-4", "nmcli device up ens160", false],
  ["11-5", "semanage port -a -p tcp -t http_port_t 82", true], ["11-5", "semanage port -m -t http_port_t -p tcp 82", false],
  ["11-8", "restorecon -R /var/www/html", true], ["11-8", "restorecon -vR /var/www/html/", true], ["11-8", "restorecon /var/www/html", false],
  ["11-7", "ll -Z /var/www/html", true], ["11-7", "ls -lZ /var/www/html", true],
  ["11-9", "firewall-cmd --add-port=82/tcp --permanent", true],
  ["13-4", "su -l natasha", true], ["13-4", "su natasha", false],
  ["14-5", "podman build --tag pdf .", true], ["14-5", "podman build -t pdf", false],
  ["15-2", "mount -o rw,remount /sysroot", true],
  ["16-7", "lvcreate -n wshare -l 50 wgroup", true], ["16-7", "lvcreate -L 50 -n wshare wgroup", false],
  ["16-8", "mkfs -t ext4 /dev/wgroup/wshare", true], ["16-8", "mkfs.ext4 /dev/mapper/wgroup-wshare", true],
  ["17-2", "lvextend -L 230M -r /dev/wgroup1/wshare1", true], ["17-2", "lvextend --resizefs -L 230M /dev/wgroup1/wshare1", true],
  ["17-2", "lvextend -L 230M /dev/wgroup1/wshare1", false], ["17-2", "lvextend -r -L +230M /dev/wgroup1/wshare1", false],
  ["18-6", "mkfs.fat /dev/qagroup/qa", true], ["18-6", "mkfs -t vfat /dev/qagroup/qa", true],
  ["19-6", "swapon -av", true], ["19-6", "swapon -s", false],
  ["16-14", "df -Th /mnt/wshare", true], ["16-14", "df -h -T /mnt/wshare", true],
  /* 값을 붙여 쓴 짧은 옵션 */
  ["3-1", "useradd -u2334 manalo", true], ["3-1", "useradd -u2335 manalo", false],
  ["16-7", "lvcreate -l50 -n wshare wgroup", true], ["16-7", "lvcreate -l50 -nwshare wgroup", true], ["16-7", "lvcreate -L50 -n wshare wgroup", false],
  ["16-6", "vgcreate -s8M wgroup /dev/sdb1", true], ["18-3", "vgcreate -s16M qagroup /dev/sdd1", true], ["18-3", "vgcreate -s8M qagroup /dev/sdd1", false],
  ["6-2", "crontab -uharry -e", true], ["17-2", "lvextend -r -L230M /dev/wgroup1/wshare1", true], ["14-5", "podman build -tpdf .", true],
  /* URL 끝의 / */
  ["11-13", "curl http://localhost:82/", true], ["11-13", "curl localhost:82/", true], ["11-13", "curl http://localhost/", false],
  /* Apache 지시어는 대소문자 무시 (그 문항만) */
  ["11-4", "listen 82", true], ["11-4", "LISTEN 82", true], ["11-4", "listen 80", false], ["11-4", "listen=82", false],
  ["2-5", "GPGCHECK=0", false], ["13-2", "%SYSMGRS ALL=(ALL) NOPASSWD: ALL", false]
];
CASES.forEach(function (c) {
  var it = byId(c[0]);
  ok(!!it, "사례 문항 " + c[0] + " 존재");
  if (it) ok(RJ.judge(c[1], it) === c[2], "사례 [" + c[0] + "] '" + c[1] + "' → " + (c[2] ? "정답" : "오답") + " 이어야 함");
});

/* 오답 설명이 비지 않는지 */
items.forEach(function (it) {
  QZ.mcOptions(it).filter(function (o) { return !o.ok; }).forEach(function (o) {
    ok(RJ.explain(o.text, it).length > 0, "[" + it.id + "] 오답 설명 생성 → " + o.text);
  });
});

/* 추가 5건: 하트 +1, 문제 수, conf 라벨, 힌트 안내, 피드백 높이 */
ok(QZ.heartsAfterReview(0, 5) === 3 && QZ.heartsAfterReview(1, 5) === 4 && QZ.heartsAfterReview(3, 5) === 5 && QZ.heartsAfterReview(5, 5) === 5, "복습 끝 하트는 +3, 최대 5");
D.LESSONS.forEach(function (l) {
  var m = QZ.hasMatch(l.terms) ? 1 : 0;
  ok(QZ.lessonCount(l, true) === l.s.length, "[레슨 " + l.n + "] 직접 입력 모드 문제 수 = 문항 수 (짝 맞추기 제외)");
  ok(QZ.lessonCount(l, false) === l.s.length + m, "[레슨 " + l.n + "] 기본 모드 문제 수 = 문항 수 + 짝 맞추기");
});
items.forEach(function (it) {
  var n = QZ.typeName("mc", it), hp = QZ.typeHelp("typed", it);
  if (it.kind === "conf") ok(n.indexOf("명령") < 0 && hp.indexOf("명령") < 0, "[" + it.id + "] conf 문항 라벨에 '명령'이 없음 → " + n + " / " + hp);
  else ok(n === "알맞은 명령 고르기", "[" + it.id + "] 명령 문항 라벨");
});
ok(QZ.hintNote(0, 0) === "", "힌트 안 쓰면 안내 없음");
ok(/XP/.test(QZ.hintNote(2, 1)), "힌트로 맞힌 문항이 있으면 XP 감소 안내");
ok(!/XP 가 조금 줄었/.test(QZ.hintNote(2, 0)), "힌트 쓰고 틀리기만 했으면 XP 감소 안내 없음");
var APP = require("fs").readFileSync(__dirname + "/../js/app.js", "utf8"), CSS = require("fs").readFileSync(__dirname + "/../css/app.css", "utf8");
ok(!/하트가 (바로 )?가득 차/.test(APP), "'하트가 가득 차요' 문구가 남아 있지 않음");
ok(/QZ\.lessonCount\(l, S\.set\.typing\)/.test(APP), "레슨 소개가 실제 출제 수 함수를 씀");
ok(/QZ\.typeName\(Q\.type, Q\.item\)/.test(APP), "문제 라벨이 conf 를 구분함");
var fbm = /\.fb \{[^}]*max-height: (\d+)vh/.exec(CSS);
ok(fbm && +fbm[1] <= 40, "피드백 박스 최대 높이 40vh 이하");
ok(/details", \{ class: "more" \}/.test(APP), "오답 긴 설명은 접기(details)");

/* 마스코트: 표정 4가지가 서로 다르고, id 없이 그려짐(한 화면 여러 개 안전), 이미지 파일을 쓰지 않음 */
var MS = require(__dirname + "/../js/mascot.js"), seenSvg = {};
MS.moods.forEach(function (m) { var t = MS.svg(m); ok(/^<svg[\s\S]*<\/svg>$/.test(t) && !/\sid=|href=|<image/.test(t), "마스코트 " + m + " SVG 형식"); ok(!seenSvg[t], "마스코트 " + m + " 표정이 다른 표정과 다름"); seenSvg[t] = 1; });
ok(MS.moods.length >= 4, "마스코트 표정 4가지 이상");
var IDX = require("fs").readFileSync(__dirname + "/../index.html", "utf8");
var vers = (IDX.match(/\?v=(\d+)/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
ok(vers.length === 1 && vers[0] === "?v=4" && /mascot\.js\?v=4/.test(IDX) && /sfx\.js\?v=4/.test(IDX), "index.html 의 모든 css·js 가 ?v=4 로 같음");
ok(/REGEN = 10 \* 60 \* 1000/.test(APP) && !/30분/.test(APP), "하트는 10분마다 1개, '30분' 문구 없음");
ok(!/class: "mt term"/.test(APP) && /\.match \.col \{ display: contents; \}/.test(CSS), "짝 맞추기 버튼이 사전의 .term 스타일과 겹치지 않고, 두 열이 한 grid");
ok(!/하트가? 1개 (차|받|찼)/.test(APP), "복습 보상 문구가 +3 기준");

console.log("\n레슨 " + D.LESSONS.length + "개, 문항 " + items.length + "개");
console.log("유형별 출제 가능 문항 수: " + JSON.stringify(typeCount));
console.log("통과 " + pass + ", 실패 " + fail + ", 주의 " + warn);
process.exit(fail ? 1 : 0);
