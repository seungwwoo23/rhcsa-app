"""아이콘 시트(기본 3×3, 행 우선. GRID 에 적으면 다른 칸 수) → assets/raw/cos.<id>.png. 그다음 tools/cutout.py 가 흰 배경을 지우고 256px 정사각으로 맞춤.

사용법
    python -P tools/sheet-split.py            # 아래 SHEETS 의 시트 모두
    python -P tools/cutout.py cos.<id> ... # (sheet-split 이 마지막에 이 명령을 알려 줌)

assets/raw/ 는 git 에 올리지 않아요 (원본 그림 보관용).
"""
import os
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow 가 필요해요: pip install pillow")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW = os.path.join(ROOT, "assets", "raw")
# "시트 이름": ["아이템 id", ...] (행 우선). 지금은 쓸 시트가 없음. 새 시트가 오면 여기에 적기
SHEETS = {}
# (열, 행). 없으면 3×3. 예: {"sheet.outfit1": (3, 1)}
GRID = {}


def split(name, ids, cols=3, rows=3):
    src = os.path.join(RAW, name + ".png")
    if not os.path.exists(src):
        print("없음:", src)
        return []
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    # 투명 부분은 흰색으로 (cutout 은 흰 배경 기준)
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
    bg.alpha_composite(im)
    out = []
    for k, cid in enumerate(ids):
        r, c = divmod(k, cols)
        box = (round(c * w / cols), round(r * h / rows), round((c + 1) * w / cols), round((r + 1) * h / rows))
        cell = bg.crop(box).convert("RGB")
        # 칸 가장자리 1px 은 흰색으로 덮어 옆 칸 잉크가 새어 들지 않게
        px = cell.load()
        cw, ch = cell.size
        for x in range(cw):
            px[x, 0] = px[x, ch - 1] = (255, 255, 255)
        for y in range(ch):
            px[0, y] = px[cw - 1, y] = (255, 255, 255)
        cell.save(os.path.join(RAW, "cos." + cid + ".png"))
        out.append("cos." + cid)
    print(name, "→", len(out), "장")
    return out


def main():
    ids = []
    for name, items in SHEETS.items():
        ids += split(name, items, *GRID.get(name, (3, 3)))
    if ids:
        print("다음: python -P tools/cutout.py " + " ".join(ids))


if __name__ == "__main__":
    main()
