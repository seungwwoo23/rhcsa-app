"""잉크 기준 가운데 측정 (v19)
스크린샷에서 버튼·칸 '앞면' 안의 내용(아이콘+글자) 잉크가 앞면 가운데에서 얼마나 어긋났는지 CSS px 로 잰다.

  python -P tools/ink-center.py <스크린샷.png|jpg> <대상.json> [뷰포트너비=390]

대상.json: [{"name": "...", "face": [x0, y0, x1, y1]}, ...]  (CSS px, 테두리·아래 그림자·3D 두께를 뺀 앞면)
  브라우저에서 앞면 좌표 뽑기 (콘솔):
    JSON.stringify([...document.querySelectorAll(SEL)].map(e => { var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      var bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth), br = parseFloat(cs.borderRightWidth), bb = parseFloat(cs.borderBottomWidth);
      return { name: e.textContent.trim(), face: [r.left + bl, r.top + bt, r.right - br, r.bottom - bb] }; }))
잉크 = 앞면 바탕색(앞면 왼쪽 가장자리 세로 가운데에서 뽑음)과 색 거리가 THRESH 넘는 픽셀. 앞면 가장자리 INSET px 은 둥근 모서리·테두리 번짐이라 뺀다.
결과: dx, dy = 잉크 중심 - 앞면 중심 (CSS px, + 는 오른쪽/아래). 목표 |dx|, |dy| <= 1.
"""
import json
import sys

from PIL import Image

THRESH = 70
INSET = 4


def measure(img, face, scale):
    x0, y0, x1, y1 = [round(v * scale) for v in face]
    ins = round(INSET * scale)
    px = img.load()
    bg = px[x0 + ins, (y0 + y1) // 2]
    xs, ys = [], []
    for y in range(y0 + ins, y1 - ins):
        for x in range(x0 + ins, x1 - ins):
            c = px[x, y]
            if sum((c[i] - bg[i]) ** 2 for i in range(3)) > THRESH * THRESH:
                xs.append(x)
                ys.append(y)
    if not xs:
        return None
    ink = (min(xs), min(ys), max(xs), max(ys))
    fcx, fcy = (x0 + x1) / 2, (y0 + y1) / 2
    icx, icy = (ink[0] + ink[2]) / 2, (ink[1] + ink[3]) / 2
    return {"dx": round((icx - fcx) / scale, 1), "dy": round((icy - fcy) / scale, 1), "ink": [round(v / scale, 1) for v in ink]}


def main():
    img = Image.open(sys.argv[1]).convert("RGB")
    targets = json.load(open(sys.argv[2], encoding="utf-8"))
    vw = float(sys.argv[3]) if len(sys.argv) > 3 else 390
    scale = img.width / vw
    print("%-22s %6s %6s" % ("대상", "dx", "dy"))
    for t in targets:
        r = measure(img, t["face"], scale)
        if r is None:
            print("%-22s  (잉크 없음)" % t["name"])
        else:
            print("%-22s %6.1f %6.1f%s" % (t["name"][:22], r["dx"], r["dy"], "" if abs(r["dx"]) <= 1 and abs(r["dy"]) <= 1 else "  ← 1px 넘음"))


if __name__ == "__main__":
    main()
