"""흰 배경 캐릭터 그림 → 투명 배경 512×512 PNG, 그리고 js/art-list.js 갱신.

사용법 (Pillow 필요: pip install pillow)
    python tools/cutout.py            # assets/raw/ 의 모든 그림 처리
    python tools/cutout.py --tol 25   # 흰색 허용 오차 (기본 20, 0~255)

규칙
- assets/raw/<id>.png|jpg|webp 를 넣어요. 파일 이름이 그대로 그림 id 예요.
  예: hero.stage1.png, hero.stage2.happy.png, crush.idle.png, friend.sad.png, alpha.lose.png
- 테두리에서 이어진 '거의 흰색' 영역만 투명하게 바꿔요 (flood fill). 캐릭터 안쪽의 흰 배·눈은 그대로 남아요.
  윤곽선에 틈이 있어도 새지 않게, 잉크를 몇 px 두껍게 한 벽 밖에서만 채우고 윤곽 바깥 흰 띠만 조금 더 지워요.
- 그림 부분만 잘라 정사각형 512×512 안에 맞추고, 발이 바닥 쪽(아래 여백 4%)에 오게 둬요.
- 결과는 assets/chars/<id>.png 와 <id>.webp (앱은 더 가벼운 webp 를 씀).
- hero.cos.<id> (특별 아바타 옷) 는 js/avatar.js 의 ITEMS 에 있는 옷만 처리해요. 새 옷은 ITEMS 에 먼저 적어요.
  다른 그림과 달리 자르지 않고 몸 크기를 맞춰요 (576×576). 잰 값은 tools/outfit-sizes.json 에 적고 verify 가 확인해요.
- box.<normal|gold|hidden|gift>.png (닫힌 상자) 와 box.<종류>.open.png (열린 상자): 같은 크기 캔버스, 같은 상자 위치로 그려요.
  두 장에 똑같은 배율·자리를 써서 512×512 로 맞춰요 (닫힌 상자 바닥 y 492, 몸통 너비 384, 가운데). 여는 순간 상자가 튀지 않아요.
- 전설 장면 그림 (v28): cut.ship · cut.dragon · cut.crane 은 흰 배경에 오른쪽을 보게 그려요 (배경을 지우고 꼭 맞게 자름, 긴 쪽 1200px 이하).
  cut.sea · cut.aurora · cut.moon · cut.galaxy 는 장면 배경 전체라 그대로 써요 (세로 그림, 긴 쪽 1280px 이하. 맨 아래 11.5% 는 잘림). 넣고 돌리면 코드 수정 없이 바뀌어요.
- cos.<id>.png (예전 옷장 아이콘) 는 더 쓰지 않아서 건너뛰어요. art.server-room 은 장면이라 배경 그대로.
- 별칭: crush.png → crush.idle, friend.png → friend.idle, alpha.png → alpha.idle, hero.png → hero.stage1 assets/art/opening-<n>.webp 가 있으면 그 번호도 목록에 넣어요.
- 마지막에 js/art-list.js 를 다시 써서 앱이 바로 새 그림을 쓰게 해요 (index.html 의 ?v= 를 올리면 캐시도 새로).
"""
import argparse
import hashlib
import json
import os
import re
import sys
from collections import deque

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow 가 필요해요: pip install pillow")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW = os.path.join(ROOT, "assets", "raw")
OUT = os.path.join(ROOT, "assets", "chars")
ART = os.path.join(ROOT, "assets", "art")
LIST = os.path.join(ROOT, "js", "art-list.js")


def outfits():
    """js/avatar.js 의 ITEMS 에 있는 옷 id. raw 에 남은 예전 아이템 원본으로 없앤 그림을 다시 만들지 않으려고 씀."""
    with open(os.path.join(ROOT, "js", "avatar.js"), encoding="utf-8") as f:
        return set(re.findall(r'^\s*I\("([a-z][a-z-]*)"', f.read(), re.M))


ID_RE = re.compile(r"^(cut\.(ship|sea|dragon|aurora|crane|moon|galaxy)|box\.(normal|gold|hidden|gift|bok)(\.open|\.s)?|tab\.(learn|review|dict|rank|gear|settings)|(hero|crush|friend)\.king|deco\.(campfire|snowman|sled|igloo)|node\.(active|done)|node\.hard(\.done)?|hero\.stage[123](\.(happy|sad|cheer))?|(crush|friend)\.(idle|happy|sad|cheer)|crush\.(hypno|crown)|friend\.helm|hero\.avatar\.base(\.nobranch)?|(hero|crush|friend)\.gear[0-8]|(hero|crush|friend)\.cos\.[a-z][a-z-]*|cos\.[a-z][a-z-]*|alpha\.(idle|lose)|gear\.(gloves|armor|watch|goggles|cape|epaulet|boots|sword|crown)|node\.ending|wheel\.(frame|hub|pointer)|boss\.(seal-(trident|twin)|shark-harpoon|orca-(axe|mace|shield|sword|king))|prop\.helm)$")
# v26 에서 없앤 그림: 홈·피드백의 팽수도 장비 화면과 같은 모습이라 안 씀. raw 원본은 남아 있어도 다시 만들지 않음
RETIRED = ("boss.leopard-seal", "boss.shark", "boss.orca",   # v67: tools/boss-variants.py 가 이 원본으로 부하 7마리를 만듦
           "hero.winter", "hero.stage3.happy", "hero.stage3.sad")
SIZE = 512
# 종류별 설정: 눈이 붙은 버튼·장식은 허용 오차를 낮춰 흰 눈이 지워지지 않게, 캔버스 없이 꼭 맞게 자름
KIND = {"tab": {"tol": 12, "w": 128, "square": 1}, "node": {"tol": 6, "w": 192}, "deco": {"tol": 10, "w": 360}}
CUT_BG = ("cut.sea", "cut.aurora", "cut.moon", "cut.galaxy")
CUT_KEEP = 0.885   # 배경 그림에서 위쪽 이만큼만 씀
CUT_SOFT = {"cut.ship": (14, 6, 60, True), "cut.dragon": (44, 24, 120, False),
            "cut.crane": (6, 60, 40, False)}   # 흰 깃털이 비치지 않게   # cut_soft 의 pale, hole, span, deep
def kind(cid):
    return KIND.get(cid.split(".")[0])
ALIAS = {"crush": "crush.idle", "friend": "friend.idle", "alpha": "alpha.idle", "hero": "hero.stage1"}


def near_white(px, tol):
    r, g, b = px[0], px[1], px[2]
    return r >= 255 - tol and g >= 255 - tol and b >= 255 - tol


# 특별 아바타 옷(hero.cos.*): 그림 상자가 아니라 '몸' 크기로 맞춤 (v25). 큰 모자·창·보드·망토가 있어도 팽수 크기가 같게.
# 원본 13장은 모두 같은 몸·같은 바닥선으로 그려져 있어서, 자르지 않고 같은 배율·같은 자리로 옮김.
#  - 배율 1.185: 장비 그림(hero.gear*, 두 눈 사이 86.5px)과 몸 크기가 같아지는 값 (원본을 512 로 줄였을 때 두 눈 사이 73px)
#  - 캔버스 576: 모자·창이 넘치지 않게 512 보다 넓음. 화면에서는 576/512 배로 그려 장비 그림과 겹침 (css .av-fit)
FIT, FIT_CANVAS, FIT_BODY_X, FIT_FLOOR = 1.185, 576, 248.5, 472
WEDGE = ("flower-dress", "denim-dress")   # 팔과 치마 사이의 좁은 틈에 흰 종이가 남는 옷. 배경과 이어진 거의 순백(244 이상) 칸을 40칸까지 더 지움. 흰 털이 테두리에 닿는 옷(토끼 귀 등)은 넣지 않음
FIT_UP = {"skating-dress": 15, "tennis": 5} # 스케이트 날이 발바닥보다 아래라 그만큼 올려서 날 끝이 바닥선에 닿게
FIT_MORE = {"emperor-coat": 1.009}   # 원본에서 이미 7% 큼 → 다른 옷보다 8% 크게
SIZES = os.path.join(ROOT, "tools", "outfit-sizes.json")


def fit_body(im, cid):
    k = 512 / im.width * FIT * FIT_MORE.get(cid, 1)
    big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    cv = Image.new("RGBA", (FIT_CANVAS, FIT_CANVAS), (0, 0, 0, 0))
    at = (round(FIT_CANVAS / 2 - FIT_BODY_X / 512 * big.width), round(FIT_CANVAS - 20 - FIT_FLOOR / 512 * big.height) - FIT_UP.get(cid, 0))
    b = big.getbbox()
    if b[0] + at[0] < 2 or b[1] + at[1] < 2 or b[2] + at[0] > FIT_CANVAS - 2 or b[3] + at[1] > FIT_CANVAS - 2:
        raise ValueError("%s: 그림이 캔버스 밖으로 나가요 %s" % (cid, (b, at)))
    cv.paste(big, at, big)
    return cv


def cut_soft(src, pale, hole, span, deep=False, seeds=()):
    """수채화 그림용 오려 내기 (v28: 상자·장면 그림). 흰 종이를 '지운다/남긴다'가 아니라 흰 만큼 투명하게 해서 흰 테두리가 안 남음.
    pale: 이만큼까지 옅은 색을 배경으로 봄 (용의 얼음 바람처럼 옅은 것은 크게), hole: 둘러싸인 순백 조각을 이 칸 수부터 지움 (돛대 줄 사이, 경첩 틈),
    span: 흰색에서 이만큼 어두우면 완전히 불투명, deep: 좁은 틈(밧줄 사이)의 흰색까지 모두 지움. 그림 안에 흰 곳이 없을 때만"""
    from PIL import ImageChops, ImageFilter
    im = Image.open(src).convert("RGB")
    w, h = im.size
    r, g, b = im.split()
    low = ImageChops.darker(ImageChops.darker(r, g), b)
    m = low.tobytes()
    R = max(2, round(max(w, h) / 1024 * 3))
    free = bytes(1 if v >= 255 - pale else 0 for v in m)
    wall = low.point(lambda v: 255 if v < 255 - pale else 0).filter(ImageFilter.MaxFilter(2 * R + 1)).tobytes()
    out = bytearray(w * h)
    def near(i):
        x = i % w
        if x: yield i - 1
        if x < w - 1: yield i + 1
        if i >= w: yield i - w
        if i < w * (h - 1): yield i + w
    q = deque([i for i in range(w)] + [w * (h - 1) + i for i in range(w)] + [w * y for y in range(h)] + [w * y + w - 1 for y in range(h)] + [w * y + x for x, y in seeds])
    while q:
        i = q.popleft()
        if out[i] or not free[i] or wall[i]:
            continue
        out[i] = 1
        q.extend(near(i))
    def grow():   # 벽 두께만큼 남은 흰 띠
        f = deque((i, 0) for i in range(w * h) if out[i])
        while f:
            i, d = f.popleft()
            if d > R and not deep: continue
            for n in near(i):
                if not out[n] and (free[n] if d <= R else m[n] >= 243):
                    out[n] = 1
                    f.append((n, d + 1))
    grow()
    seen = bytearray(w * h)   # 둘러싸인 흰 조각: 순백(250 이상)이 45% 넘을 때만 (종이는 순백, 눈·은빛 날개·돛은 종이 결이 있어 그보다 적음)
    for s in range(w * h):
        if seen[s] or out[s] or m[s] < 243:
            continue
        comp, k, pure = [s], 0, 0
        seen[s] = 1
        while k < len(comp):
            i = comp[k]
            k += 1
            pure += m[i] >= 250
            for n in near(i):
                if not seen[n] and not out[n] and m[n] >= 243:
                    seen[n] = 1
                    comp.append(n)
        if len(comp) >= hole and (deep or pure >= 0.45 * len(comp)):
            for i in comp: out[i] = 1
    grow()
    # 배경과 그 경계 2칸만 흰 만큼 투명하게, 색은 흰색을 뺀 원래 잉크 색으로
    band = Image.frombytes("L", (w, h), bytes(255 if v else 0 for v in out)).filter(ImageFilter.MaxFilter(5)).tobytes()
    ink = low.filter(ImageFilter.MinFilter(5)).tobytes()
    a = im.convert("RGBA")
    px = a.load()
    for i in range(w * h):
        if not band[i]:
            continue
        k = (255 - m[i]) / max(span, 255 - ink[i])
        k = max(0.0, min(1.0, (k - 0.05) / 0.95))
        x, y = i % w, i // w
        if k <= 0:
            px[x, y] = (255, 255, 255, 0)
        else:
            c = px[x, y]
            px[x, y] = tuple(max(0, min(255, round(255 - (255 - v) / k))) for v in c[:3]) + (round(255 * k),)
    return a


# 행운 룰렛 (v34): 테두리 구멍의 중심과 반지름을 잰 값 (원본 1024 칸). 구멍 중심이 그림 가운데가 되게 자름.
# 그림을 바꾸면 여기와 js/wheelfx.js 의 HOLE·RIM·BULB 를 다시 재요
WHEEL_C, WHEEL_HALF = (512, 513), 424


def cut_wheel(src, cid):
    if cid == "wheel.frame":   # 가운데 구멍도 배경. 눈과 전구의 흰 곳은 선 안쪽이라 남음
        x, y = WHEEL_C
        out = cut_soft(src, 8, 10 ** 9, 60, seeds=(WHEEL_C,))
        return out.crop((x - WHEEL_HALF, y - WHEEL_HALF, x + WHEEL_HALF, y + WHEEL_HALF)).resize((800, 800), Image.LANCZOS)
    out = cut_soft(src, 8, 10 ** 9, 60)
    out = out.crop(out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    out.thumbnail((260, 260) if cid == "wheel.hub" else (400, 400), Image.LANCZOS)
    return out


BOX_BODY, BOX_FLOOR = 326, 492   # 상자 몸통 너비와 바닥 높이 (512 칸)


def box_fit(shut, opened, want_open):
    """상자 그림: 닫힌 상자의 '몸통'(아래쪽 4분의 1) 너비로 배율과 자리를 정하고, 열린 그림에도 똑같이 씀.
    날개나 열린 뚜껑이 있어도 세 상자의 몸통 크기가 같고, 여는 순간 몸통이 튀지 않음. 원본 두 장은 같은 캔버스·같은 자리로 그려야 함."""
    if opened and opened.size != shut.size:
        raise ValueError("닫힌 상자와 열린 상자의 캔버스 크기가 달라요 %s %s" % (shut.size, opened.size))
    solid = lambda o: o.getchannel("A").point(lambda v: 255 if v > 60 else 0)
    b = solid(shut).getbbox()
    low = solid(shut).crop((0, b[3] - (b[3] - b[1]) // 4, shut.width, b[3])).getbbox()
    cx, floor = (low[0] + low[2]) / 2, b[3]
    s = BOX_BODY / (low[2] - low[0])
    for o in [shut] + ([opened] if opened else []):
        q = solid(o).getbbox()
        s = min(s, 490 / max(1, floor - q[1]), 254 / max(1, cx - q[0]), 254 / max(1, q[2] - cx))
    im = opened if want_open else shut
    big = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    cv = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    cv.paste(big, (round(256 - cx * s), round(BOX_FLOOR - floor * s)))
    return cv


def tidy_santa(im):
    """산타 원피스 원본만의 손질 (1024 칸 기준): 머리털 사이에 낀 흰 점을 지우고, 발톱의 초록·분홍·파랑 번짐을 회색·살색으로."""
    w, h = im.size
    k = w / 1024
    px = im.load()
    front = [(x, y, 0) for y in range(1, round(410 * k)) for x in range(1, w - 1) if px[x, y][3] == 0]
    for x, y, d in front:   # 머리 왼쪽(흰 뺨에 닿지 않는 곳)과 머리 위만, 배경에서 8칸까지
        if d >= 8: continue
        for n in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if not (0 < n[0] < w - 1 and 0 < n[1]) or n[1] > 410 * k or (n[0] > 375 * k and n[1] > 225 * k): continue
            p = px[n]
            if p[3] and min(p[:3]) >= 190 and max(p[:3]) - min(p[:3]) < 30:
                px[n] = (255, 255, 255, 0)
                front.append((n[0], n[1], d + 1))
    for y in range(round(868 * k), h):
        for x in range(round(340 * k), round(730 * k)):
            r, g, b, al = px[x, y]
            if not al or max(r, g, b) - min(r, g, b) < 14: continue
            if r > 185 and b > g + 18 and b > 165:   # 형광 분홍 → 옆 발가락 살색
                px[x, y] = (r * 238 // 255, max(g, r * 172 // 255), r * 160 // 255, al)
            elif g >= r - 8 or b > r or (g - b > 50 and r - g < 45 and r < 215):   # 초록·파랑·누런 초록 → 같은 밝기의 회색
                v = (r * 3 + g * 6 + b) // 10
                px[x, y] = (v, v, min(255, v + 4), al)


NO_ISLANDS = ("cherry-fairy",)   # 옆에 떠 있는 꽃잎이 작게 보면 얼룩 같아서 지우는 옷
def soft_islands(im, drop=False):
    """몸과 떨어진 반짝이: 흰 종이에 번진 빛이라 어두운 화면에서 흰 덩어리로 보임 → 흰 만큼 투명하게."""
    w, h = im.size
    px, a = im.load(), im.getchannel("A").tobytes()
    seen, parts = bytearray(w * h), []
    for s0 in range(w * h):
        if seen[s0] or not a[s0]:
            continue
        comp, k = [s0], 0
        seen[s0] = 1
        while k < len(comp):
            i = comp[k]
            k += 1
            x = i % w
            for n, good in ((i - 1, x > 0), (i + 1, x < w - 1), (i - w, i >= w), (i + w, i < w * (h - 1))):
                if good and a[n] and not seen[n]:
                    seen[n] = 1
                    comp.append(n)
        parts.append(comp)
    parts.sort(key=len)
    for comp in parts[:-1]:
        for i in comp:
            r, g, b, al = px[i % w, i // w]
            if drop:
                px[i % w, i // w] = (255, 255, 255, 0)
                continue
            k = min(1, max(0.02, (255 - min(r, g, b)) / 70))
            un = [max(0, min(255, round(255 - (255 - c) / k))) for c in (r, g, b)]
            px[i % w, i // w] = (un[0], un[1], un[2], min(al, round(255 * k)))


def eye_gap(im):
    """두 눈 사이 거리(px) = 몸 크기 자. 크기가 비슷하고 높이가 같은 어두운 동그라미 한 쌍을 찾음."""
    w, h = im.size
    bg = Image.new("RGBA", im.size, "white")
    bg.alpha_composite(im)
    px = bg.convert("L").load()
    seen, comps = set(), []
    for y in range(h // 12, h // 2):
        for x in range(w // 5, w * 4 // 5):
            if (x, y) in seen or px[x, y] >= 70:
                continue
            q, c = deque([(x, y)]), []
            seen.add((x, y))
            while q:
                p = q.popleft()
                c.append(p)
                for n in ((p[0] + 1, p[1]), (p[0] - 1, p[1]), (p[0], p[1] + 1), (p[0], p[1] - 1)):
                    if 0 <= n[0] < w and 0 <= n[1] < h and n not in seen and px[n] < 70:
                        seen.add(n)
                        q.append(n)
            if 60 < len(c) < 900:
                xs, ys = [p[0] for p in c], [p[1] for p in c]
                cw, ch = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
                if 0.55 < cw / ch < 1.5 and len(c) / (cw * ch) > 0.45:
                    comps.append(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, ch))
    best = None
    for i, a in enumerate(comps):
        for b in comps[i + 1:]:
            d = abs(a[0] - b[0])
            if 40 < d < 120 and abs(a[1] - b[1]) < 14 and 0.6 < a[2] / b[2] < 1.65:
                s = abs(a[1] - b[1]) + abs(a[2] - b[2]) * 2
                if best is None or s < best[0]:
                    best = (s, d)
    return best and best[1]


def cutout(src, tol, tight_w=0, square=0, fit=None, whole=False):
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    px = im.load()
    # 배경 지우기 (v19): 가장자리에서 이어진 흰 배경만. 윤곽선에 틈이 있어도 안쪽 흰 부분(장갑 털, 배, 눈사람)이 뚫리지 않게
    #  1) 흰색이 아닌 잉크를 R px 두껍게 해서(틈 막기) 벽을 만들고, 벽 밖의 흰 칸만 가장자리에서 flood fill
    #  2) 벽 두께만큼 생긴 윤곽 바깥 흰 띠는, 배경에서 R+1 칸까지만 더 지움 (틈으로 깊이 새지 않음)
    from PIL import ImageFilter
    R = max(2, round(max(w, h) / 1024 * 4))
    white = bytearray(w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            p = px[x, y]
            if p[3] == 0 or near_white(p, tol):
                white[row + x] = 1
    ink = Image.frombytes("L", (w, h), bytes(0 if v else 255 for v in white)).filter(ImageFilter.MaxFilter(2 * R + 1))
    wall = ink.tobytes()
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append(x); q.append((h - 1) * w + x)
    for y in range(h):
        q.append(y * w); q.append(y * w + w - 1)
    while q:
        i = q.popleft()
        if seen[i] or not white[i] or wall[i]:
            continue
        seen[i] = 1
        x, y = i % w, i // w
        if x > 0: q.append(i - 1)
        if x < w - 1: q.append(i + 1)
        if y > 0: q.append(i - w)
        if y < h - 1: q.append(i + w)
    def grow():
        front = deque((i, 0) for i in range(w * h) if seen[i])
        while front:
            i, d = front.popleft()
            if d > R: continue
            x, y = i % w, i // w
            for k, okk in ((i - 1, x > 0), (i + 1, x < w - 1), (i - w, y > 0), (i + w, y < h - 1)):
                if okk and not seen[k] and white[k]:
                    seen[k] = 1; front.append((k, d + 1))
    grow()
    #  3) 끈·팔 등에 둘러싸인 배경(장갑 끈 고리 안 등): 안쪽 흰 덩어리 중 '거의 순백(251 이상)' 칸이 60% 넘으면 배경.
    #     털·배·눈은 그늘이 있어 순백 비율이 2% 이하라 남음
    mark = bytearray(w * h)
    for s0 in range(w * h):
        if not white[s0] or seen[s0] or mark[s0]:
            continue
        comp = [s0]; mark[s0] = 1; k0 = 0; pure = 0
        while k0 < len(comp):
            i = comp[k0]; k0 += 1
            p = px[i % w, i // w]
            if min(p[0], p[1], p[2]) >= 251: pure += 1
            x, y = i % w, i // w
            for k, okk in ((i - 1, x > 0), (i + 1, x < w - 1), (i - w, y > 0), (i + w, y < h - 1)):
                if okk and white[k] and not seen[k] and not mark[k]:
                    mark[k] = 1; comp.append(k)
        # 옷 그림은 털 사이에 낀 작은 흰 조각도 지움: 이미 지운 배경과 맞닿고 거의 순백일 때만 (배·털·잠옷은 순백이 아니라 남음)
        tuft = fit and 4 <= len(comp) < w * h // 1000 and any(seen[i + d] for i in comp for d in (-1, 1, -w, w) if 0 <= i + d < w * h)
        if (len(comp) >= w * h // 1000 or tuft) and pure >= 0.6 * len(comp):
            for i in comp: seen[i] = 1
    grow()
    if fit in WEDGE:
        front = deque((i, 0) for i in range(w * h) if seen[i])
        while front:
            i, d = front.popleft()
            if d >= 40: continue
            x, y = i % w, i // w
            for k, okk in ((i - 1, x > 0), (i + 1, x < w - 1), (i - w, y > 0), (i + w, y < h - 1)):
                if okk and not seen[k] and min(px[k % w, k // w][:3]) >= 244:
                    seen[k] = 1; front.append((k, d + 1))
    for i in range(w * h):
        if seen[i]:
            px[i % w, i // w] = (255, 255, 255, 0)
    # 1px 안티앨리어싱: 투명 칸과 맞닿은 칸은 흰 정도에 따라 반투명으로 (흰 테두리 줄이기)
    edge = []
    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            if seen[row + x] and px[x, y][3] == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                edge.append((x, y))
    span = max(1, tol * 3)
    for x, y in edge:
        r, g, b, al = px[x, y]
        white = min(r, g, b)
        a = 255 if white < 255 - span else int(255 * (255 - white) / span)
        a = max(70, min(a, 200))
        px[x, y] = (r, g, b, min(al, a))
    if fit == "santa-dress":
        tidy_santa(im)
    if fit:
        soft_islands(im, fit in NO_ISLANDS)
    box = im.getbbox()
    if not box:
        raise ValueError("그림이 모두 흰색이에요")
    if whole:   # 자르지 않은 전체 (상자 그림은 box_fit 이 두 장을 같이 맞춤)
        return im
    if fit:
        return fit_body(im, fit)
    im = im.crop(box)
    cw, ch = im.size
    if square:   # 아이콘: 정사각 캔버스 가운데에 맞춤
        sc = (tight_w * 0.94) / max(cw, ch)
        im = im.resize((max(1, round(cw * sc)), max(1, round(ch * sc))), Image.LANCZOS)
        cv = Image.new("RGBA", (tight_w, tight_w), (0, 0, 0, 0))
        cv.paste(im, ((tight_w - im.width) // 2, (tight_w - im.height) // 2), im)
        return cv
    if tight_w:
        return im.resize((tight_w, max(1, round(ch * tight_w / cw))), Image.LANCZOS)
    s = (SIZE * 0.92) / max(cw, ch)
    im = im.resize((max(1, round(cw * s)), max(1, round(ch * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(im, ((SIZE - im.width) // 2, SIZE - round(SIZE * 0.04) - im.height), im)
    return canvas


# 엔딩 뒤 왕 그림 (v50, 팽순·꽥꽥): 원본이 같은 캐릭터 gear8 원본과 같은 배율·같은 바닥으로 그려져 있음.
# 그래서 gear8 과 똑같이 줄이고 옮기면 몸 크기·발 위치가 장비 8단계와 같아짐. 왕관·투구가 위로 넘치면 넘치지 않을 만큼만 조금 더 줄임
def king_fit(src, g8src, tol):
    im, g8 = cutout(src, tol, whole=True), cutout(g8src, tol, whole=True)
    gb, kb = g8.getbbox(), im.getbbox()
    s = (SIZE * 0.92) / max(gb[2] - gb[0], gb[3] - gb[1])
    floor = SIZE - round(SIZE * 0.04)
    s = min(s, (floor - 4) / (gb[3] - kb[1]))
    big = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    at = (round(SIZE / 2 - (gb[0] + gb[2]) / 2 * s), round(floor - gb[3] * s))
    b = big.getbbox()
    if b[0] + at[0] < 0 or b[2] + at[0] > SIZE or b[1] + at[1] < 0:
        raise ValueError("왕 그림이 캔버스 밖으로 나가요 %s" % ((b, at),))
    cv = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    cv.paste(big, at, big)
    return cv


def soft_top(im, part=0.6, px=9):
    """v64 엔딩 성: 위쪽 오로라 하늘은 물감이 번지다 끝난 자리라 오려 낸 선이 또렷하게 보임 → 위쪽 가장자리만 안으로 px 만큼 흐려 배경에 녹임.
    아래 얼음 섬은 윤곽선이 있어 그대로 (part 높이에서 자연스럽게 이어짐)."""
    from PIL import ImageFilter, ImageChops
    a = im.getchannel("A")
    pad = Image.new("L", (im.width + 4 * px, im.height + 4 * px), 0)
    pad.paste(a, (2 * px, 2 * px))
    soft = pad.filter(ImageFilter.MinFilter(2 * px + 1)).filter(ImageFilter.GaussianBlur(px * 0.55)).crop((2 * px, 2 * px, 2 * px + im.width, 2 * px + im.height))
    y1, y0 = im.height * part, im.height * (part - 0.06)
    m = Image.new("L", (1, im.height))
    for y in range(im.height):
        m.putpixel((0, y), 255 if y <= y0 else 0 if y >= y1 else round(255 * (y1 - y) / (y1 - y0)))
    out = im.copy()
    out.putalpha(Image.composite(ImageChops.darker(soft, a), a, m.resize(im.size)))
    return out


def vignette(src):
    """v62 대마왕 범고래: 아래 1/3 이 파도·폭풍 하늘이라 몸만 오려 내면 테두리가 지저분해짐.
    파도째 쓰고, 테두리에서 이어진 밝은 하늘만 투명하게 + 가장자리를 타원으로 부드럽게 흐려 어떤 배경에도 녹아들게 함."""
    from PIL import ImageFilter, ImageChops
    im = Image.open(src).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    px = im.load()
    n = SIZE
    seen = bytearray(n * n)
    q = deque()
    def pale(x, y):
        r, g, b = px[x, y]
        return min(r, g, b) > 168 and max(r, g, b) - min(r, g, b) < 40
    for i in range(n):
        for x, y in ((i, 0), (i, n - 1), (0, i), (n - 1, i)):
            if not seen[y * n + x] and pale(x, y) and y < n * 0.7:
                seen[y * n + x] = 1; q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            u, v = x + dx, y + dy
            if 0 <= u < n and 0 <= v < n * 0.72 and not seen[v * n + u] and pale(u, v):
                seen[v * n + u] = 1; q.append((u, v))
    sky = Image.frombytes("L", (n, n), bytes(0 if c else 255 for c in seen)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(3))
    # 타원 흐림: 가운데는 그대로, 가장자리로 갈수록 투명 (아래 파도는 더 일찍 흐려짐)
    oval = Image.new("L", (n, n))
    op = oval.load()
    for y in range(n):
        for x in range(n):
            dx = (x - n * 0.5) / (n * 0.5)
            dy = (y - n * 0.46) / (n * (0.5 if y < n * 0.46 else 0.47))
            d = (dx * dx + dy * dy) ** 0.5
            op[x, y] = 255 if d < 0.78 else 0 if d > 1.0 else round(255 * (1 - (d - 0.78) / 0.22) ** 1.6)
    a = ImageChops.multiply(sky, oval)
    out = im.convert("RGBA")
    out.putalpha(a)
    return out


def alpha_fit(path):
    """v67: 이미 투명 배경으로 만든 그림 (tools/boss-variants.py): 꼭 맞게 잘라 512 정사각형에 (아래쪽에 붙임)"""
    im = Image.open(path)
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    f = min(500 / im.width, 500 / im.height)
    im = im.convert("RGBa").resize((round(im.width * f), round(im.height * f)), Image.LANCZOS).convert("RGBA")
    out = Image.new("RGBA", (SIZE, SIZE))
    out.paste(im, ((SIZE - im.width) // 2, SIZE - 6 - im.height))
    return out


def write_list():
    chars = sorted(f[:-5] for f in os.listdir(OUT) if f.endswith(".webp") and ID_RE.match(f[:-5])) if os.path.isdir(OUT) else []
    opening = sorted(int(m.group(1)) for f in (os.listdir(ART) if os.path.isdir(ART) else []) for m in [re.match(r"^opening-([1-5])\.webp$", f)] if m)
    extra = [n for n in ("castle", "castle-calm") if os.path.exists(os.path.join(ART, n + ".webp"))]   # 있을 때만 쓰는 장면 그림
    js = ("/* 그림 파일 목록 — tools/cutout.py 가 자동으로 다시 씀 (손으로 고쳐도 됨).\n"
          "   chars: assets/chars/<id>.webp 가 있는 id, opening: assets/art/opening-<n>.webp 가 있는 장면 번호, art: assets/art/<이름>.webp 가 있는 추가 장면 */\n"
          "var ART_LIST = { chars: [" + ", ".join('"%s"' % c for c in chars) + "], opening: [" + ", ".join(str(n) for n in opening) + "], art: [" + ", ".join('"%s"' % n for n in extra) + "] };\n"
          "if (typeof module !== \"undefined\" && module.exports) module.exports = ART_LIST;\n")
    with open(LIST, "w", encoding="utf-8", newline="\n") as f:
        f.write(js)
    print("js/art-list.js: 캐릭터 %d개 %s, 오프닝 그림 %s" % (len(chars), chars, opening))


def main():
    ap = argparse.ArgumentParser(description="흰 배경 → 투명 512×512 PNG")
    ap.add_argument("--tol", type=int, default=None, help="흰색 허용 오차 (기본: 캐릭터 20, 장식 10, 버튼 6)")
    ap.add_argument("ids", nargs="*", help="이 id 만 처리 (예: tab.learn)")
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    files = sorted(f for f in os.listdir(RAW) if os.path.splitext(f)[1].lower() in (".png", ".jpg", ".jpeg", ".webp")) if os.path.isdir(RAW) else []
    bad = 0
    worn = outfits()
    for f in files:
        cid = os.path.splitext(f)[0]
        if cid in ALIAS and any(os.path.splitext(g)[0] == ALIAS[cid] for g in files):
            continue   # 같은 id 의 정식 이름 파일(예: friend.idle.png)이 있으면 별칭 파일(friend.png)은 건너뜀
        cid = ALIAS.get(cid, cid)
        if a.ids and cid not in a.ids and not any(cid.startswith(x.rstrip("*")) for x in a.ids if x.endswith("*")):
            continue
        if cid == "bg-castle": cid = "art.castle"   # v53 하드 모드 대마왕 성 (배너·이야기 배경)
        if cid in ("art.ending-reunion", "art.hero-scene", "art.beach", "art.server-room", "art.castle"):   # 장면 그림: 배경 그대로, 가로 1200px 이하 webp
            im = Image.open(os.path.join(RAW, f)).convert("RGB")
            w, hh = im.size
            if w > 1200: im = im.resize((1200, round(1200 * hh / w)), Image.LANCZOS)
            dst = os.path.join(ROOT, "assets", "art", cid[4:] + ".webp")
            for q in (80, 72, 64, 56):
                im.save(dst, "WEBP", quality=q, method=6)
                if os.path.getsize(dst) <= 220 * 1024: break
            print("완료: %s → assets/art/%s.webp (%dKB)" % (f, cid[4:], os.path.getsize(dst) // 1024))
            continue
        if cid == "bg.winter":   # 배경 그림: 배경 제거 없이 위쪽(오로라·설산)만 잘라 배너용으로
            im = Image.open(os.path.join(RAW, f)).convert("RGB")
            w, hh = im.size
            im = im.crop((0, 0, w, min(hh, round(w * 0.82)))).resize((720, round(720 * min(hh, round(w * 0.82)) / w)), Image.LANCZOS)
            dst = os.path.join(ROOT, "assets", "art", "bg-winter.webp")
            im.save(dst, "WEBP", quality=72, method=6)
            print("완료: %s → assets/art/bg-winter.webp (%dKB)" % (f, os.path.getsize(dst) // 1024))
            continue
        if cid in RETIRED:
            print("건너뜀 (v26 에서 없앤 그림): %s" % f)
            continue
        if not ID_RE.match(cid):
            print("건너뜀 (모르는 id): %s  → 예: hero.stage1.png, crush.happy.png" % f)
            bad += 1
            continue
        m = re.match(r"^(?:(?:hero|crush|friend)\.)?cos\.(.+)$", cid)
        if m and (cid.startswith("cos.") or m.group(1) not in worn):
            print("건너뜀 (%s): %s" % ("옷장 아이콘은 안 씀" if cid.startswith("cos.") else "js/avatar.js ITEMS 에 없는 옷", f))
            continue
        k = kind(cid) or {}
        if cid in CUT_BG:
            out = Image.open(os.path.join(RAW, f)).convert("RGB")
            out = out.crop((0, 0, out.width, round(out.height * CUT_KEEP)))   # 맨 아래(오른쪽 아래의 별 모양 표시)는 잘라 냄
            out.thumbnail((1280, 1280), Image.LANCZOS)
        elif cid == "boss.orca-king":   # v62: 파도째 타원 비네트
            out = vignette(os.path.join(RAW, f))
        elif re.match(r"^(boss|prop)\.", cid) and Image.open(os.path.join(RAW, f)).mode == "RGBA":
            out = alpha_fit(os.path.join(RAW, f))
        elif cid.startswith("wheel."):
            out = cut_wheel(os.path.join(RAW, f), cid)
        elif cid.startswith("cut."):
            pale, hole, span, deep = CUT_SOFT.get(cid, (14, 40, 60, False))
            out = cut_soft(os.path.join(RAW, f), pale, hole, span, deep)
            from PIL import ImageFilter
            out = out.crop(out.getchannel("A").point(lambda v: 255 if v > 24 else 0).filter(ImageFilter.MedianFilter(5)).getbbox())   # 흩어진 점 한두 개는 빼고 꼭 맞게
            out.thumbnail((1200, 1200), Image.LANCZOS)
        elif cid.startswith("box."):
            base = ".".join(cid.split(".")[:2])
            pair = [next((g for g in files if os.path.splitext(g)[0] == n), None) for n in (base, base + ".open")]
            if not pair[0]:
                print("건너뜀 (닫힌 상자 %s 가 먼저 있어야 해요): %s" % (base, f))
                bad += 1
                continue
            two = [p and cut_soft(os.path.join(RAW, p), a.tol if a.tol is not None else 8, 10 ** 9, 60) for p in pair]   # 흰 리본·눈·날개가 있어 둘러싸인 흰 곳은 지우지 않음 (모두 테두리 선 안쪽)
            out = box_fit(two[0], two[1], cid.endswith(".open"))
        else:
            out = cutout(os.path.join(RAW, f), a.tol if a.tol is not None else k.get("tol", 20), k.get("w", 0), k.get("square", 0), m.group(1) if m else None)
            if cid == "node.ending": out = soft_top(out)
            g8 = os.path.join(RAW, cid[:-5] + ".gear8.png")
            if re.match(r"^(crush|friend)\.king$", cid) and os.path.exists(g8):
                out = king_fit(os.path.join(RAW, f), g8, a.tol if a.tol is not None else 20)
        if cid.startswith("gear."): out = out.resize((256, 256), Image.LANCZOS)   # 장비 그림은 256px
        out.save(os.path.join(OUT, cid + ".png"), optimize=True)
        q = 88 if not k else 80
        while True:
            out.save(os.path.join(OUT, cid + ".webp"), "WEBP", quality=q, method=6)
            kb = os.path.getsize(os.path.join(OUT, cid + ".webp")) // 1024
            if kb <= (150 if not k else 40) or q <= (26 if cid.startswith("cut.") else 50):
                break
            q -= 8
        if re.match(r"^box\.[a-z]+$", cid):   # 목록에 쓰는 작은 그림 (큰 그림을 바로 줄이면 거칠어 보임)
            b = out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()   # 빈 둘레를 잘라 60px 에서도 크게
            n = max(b[2] - b[0], b[3] - b[1]) + 12
            x, y = (b[0] + b[2] - n) // 2, (b[1] + b[3] - n) // 2
            out.crop((x, y, x + n, y + n)).resize((160, 160), Image.LANCZOS).save(os.path.join(OUT, cid + ".s.webp"), "WEBP", quality=88, method=6)
        if m:
            sizes = json.load(open(SIZES, encoding="utf-8")) if os.path.exists(SIZES) else {}
            with open(os.path.join(OUT, cid + ".webp"), "rb") as fh:
                sha = hashlib.sha1(fh.read()).hexdigest()
            key = cid if re.match(r"^(crush|friend)\.", cid) else m.group(1)   # 팽순·꽥꽥 옷은 따로 (팽수 값을 덮어쓰지 않게, v47)
            sizes[key] = {"eye": eye_gap(out), "box": list(out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()), "sha1": sha}
            with open(SIZES, "w", encoding="utf-8", newline="\n") as fh:
                fh.write("{\n" + ",\n".join('  "%s": %s' % (i, json.dumps(sizes[i])) for i in sorted(sizes) if i in worn or re.sub(r"^(crush|friend)\.cos\.", "", i) in worn and "." in i) + "\n}\n")
        print("완료: %s → assets/chars/%s.png / .webp (%dKB, 품질 %d)" % (f, cid, kb, q))
    if not files:
        print("assets/raw/ 에 그림이 없어요. 목록만 새로 써요.")
    write_list()
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
