/* js/assets.js 의 SVG 층을 assets/svg/<id>.svg 파일로 내보냄 (그림 작가용 원본·구도 참고).
   실행: node tools/export-assets.js */
var fs = require("fs"), path = require("path");
var AS = require("../js/assets.js"), out = path.join(__dirname, "..", "assets", "svg");
fs.mkdirSync(out, { recursive: true });
var n = 0;
Object.keys(AS.A).forEach(function (id) {
  var e = AS.A[id]; if (!e.svg) return;
  fs.writeFileSync(path.join(out, id + ".svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="480" height="480">' + e.svg + "</svg>\n");
  n++;
});
console.log("내보낸 SVG " + n + "개 → assets/svg/");
