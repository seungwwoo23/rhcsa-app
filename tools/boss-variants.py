"""하드 보스 부하 7마리 (v67): 원본 3장(assets/raw/boss.leopard-seal·shark·orca.png)에 무기·방패·흉터를 수채 느낌으로 그려 넣고
몸·갑옷·기운 색을 바꿔 서로 다른 보스를 만듦 → assets/raw/boss.<art>.png (그다음 tools/cutout.py). 꽥꽥 투구 소품 prop.helm.png 도 만듦.

    python -P tools/boss-variants.py [art ...]

그 이름의 그림을 새로 그려 넣고 싶으면 assets/raw/boss.<art>.png 를 바꾸고 이 스크립트는 돌리지 않으면 됨.
v69: 부하 7마리는 새로 그린 그림(tools/boss-cut.py)을 씀. 이름 없이 돌리면 prop.helm 만 만듦 (새 그림을 덮어쓰지 않게)."""
import colorsys, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "raw")
N, K = 1024, 2          # K 배로 그려서 줄임 (매끈한 선)
rng = np.random.default_rng(7)
INK = (30, 26, 32)


def blot(scale, amp):
    """물감이 고르지 않게 번진 얼룩 (1 근처 값)"""
    a = Image.fromarray((rng.random((N // scale + 2,) * 2) * 255).astype("uint8")).resize((N, N), Image.BICUBIC)
    return 1 + (np.asarray(a, float) / 255 - .5) * amp


PAPER = blot(60, .30) * blot(18, .20) * blot(3, .06)


def curve(p, close=True):
    """점들을 지나는 매끈한 곡선 (Catmull-Rom)"""
    out, n = [], len(p)
    for i in range(n if close else n - 1):
        a, b, c, d = (p[(i + j) % n] if close else p[max(0, min(n - 1, i + j))] for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, 14, endpoint=False):
            out.append(tuple(.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))
    return out + ([] if close else [p[-1]])


class Art:
    """무기 한 벌: 자기 좌표(중심 0,0, 위쪽 -y)로 그려서 돌리고 옮김"""
    def __init__(self, at, deg=0, size=1, flip=False):
        self.at, self.r, self.s, self.f = at, math.radians(deg), size, -1 if flip else 1
        self.im = Image.new("RGBA", (N, N))

    def pt(self, p):
        x, y = p[0] * self.s * self.f, p[1] * self.s
        c, s = math.cos(self.r), math.sin(self.r)
        return self.at[0] + x * c - y * s, self.at[1] + x * s + y * c

    def shape(self, pts, col, smooth=False, ink=5, light=.55):
        q = [self.pt(p) for p in (curve(pts) if smooth else pts)]
        big = Image.new("L", (N * K, N * K)); d = ImageDraw.Draw(big)
        d.polygon([(x * K, y * K) for x, y in q], fill=255)
        m = big.resize((N, N), Image.LANCZOS)
        a = np.asarray(m, float) / 255
        # 빛은 왼쪽 위에서: 안쪽으로 갈수록 밝고 오른쪽 아래 테두리는 어둡게
        soft = np.asarray(m.filter(ImageFilter.GaussianBlur(9)), float) / 255
        sh = np.roll(np.roll(soft, -7, 0), -7, 1) - np.roll(np.roll(soft, 7, 0), 7, 1)
        lum = np.clip((1 - light * .35 + sh * light) * PAPER, .35, 1.55)[..., None]
        c = np.asarray(col, float)
        rgb = np.where(lum <= 1, c * lum, c + (255 - c) * (lum - 1) * 1.1)
        o = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype("uint8"), "RGBA")
        self.im = Image.alpha_composite(self.im, o)
        self.line(list(pts) + [pts[0]] if not smooth else curve(pts) + [curve(pts)[0]], ink, INK)

    def line(self, pts, w=4, col=INK, alpha=255, smooth=False):
        q = [self.pt(p) for p in (curve(pts, False) if smooth else pts)]
        big = Image.new("RGBA", (N * K, N * K), col + (0,)); d = ImageDraw.Draw(big)
        seg = []
        for (x0, y0), (x1, y1) in zip(q, q[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0)))
            seg += [(x0 + (x1 - x0) * t / n, y0 + (y1 - y0) * t / n) for t in range(n)]
        seg.append(q[-1])
        ph = rng.random() * 6
        for i, (x, y) in enumerate(seg):   # 손으로 그은 듯 굵기가 조금씩 변함
            r = w * K / 2 * (1 + .22 * math.sin(i * .03 + ph))
            d.ellipse((x * K - r, y * K - r, x * K + r, y * K + r), fill=col + (alpha,))
        self.im = Image.alpha_composite(self.im, big.resize((N, N), Image.LANCZOS))

    def hatch(self, a, b, n, dx, dy, col=INK):
        for i in range(n):
            t = i / max(1, n - 1); x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            self.line([(x, y), (x + dx, y + dy)], 1.6, col, 120)


WOOD, STEEL, IRON, GOLD, LEATHER = (134, 92, 58), (172, 182, 196), (98, 98, 110), (206, 160, 70), (110, 72, 48)


def rod(g, top, bot, w=11, col=WOOD):
    g.shape([(-w, top), (w, top), (w, bot), (-w, bot)], col)
    for y in range(int(top) + 30, int(bot) - 20, 46): g.line([(-w * .3, y), (-w * .1, y + 26)], 1.8, INK, 110)


def wrap(g, y0, y1, w=13, col=LEATHER):
    n = max(2, round((y1 - y0) / 16)); h = (y1 - y0) / n
    for i in range(n): g.shape([(-w, y0 + i * h + 4), (w, y0 + i * h - 4), (w, y0 + i * h + h - 5), (-w, y0 + i * h + h + 3)], col, ink=3)


def trident(g):
    rod(g, -330, 330); wrap(g, -20, 60)
    g.shape([(-16, -350), (16, -350), (18, -318), (-18, -318)], GOLD)
    g.shape([(-14, -350), (-22, -372), (-52, -386), (-66, -430), (-66, -486), (-84, -478), (-66, -540), (-44, -478), (-54, -484), (-48, -430), (-34, -404), (-10, -398),
             (-9, -500), (-24, -494), (0, -574), (24, -494), (9, -500), (10, -398), (34, -404), (48, -430), (54, -484), (44, -478), (66, -540), (84, -478), (66, -486), (66, -430), (52, -386), (22, -372), (14, -350)], (150, 176, 180))
    g.line([(0, -540), (0, -400)], 2.2, INK, 130)
    g.hatch((-58, -440), (-52, -400), 5, 8, 6)
    g.line([(-30, -388), (-12, -384)], 3, (170, 90, 50), 150); g.line([(40, -396), (56, -424)], 3, (170, 90, 50), 150)   # 녹


def cutlass(g):
    g.shape([(-16, 0), (-22, -120), (-14, -260), (18, -400), (62, -480), (52, -380), (36, -250), (26, -120), (20, 0)], STEEL)
    g.line([(6, -14), (4, -130), (12, -260), (38, -400)], 2.4, INK, 130, True)
    g.shape([(-58, -6), (56, -10), (62, 14), (-54, 18)], GOLD)
    rod(g, 16, 104, 12, LEATHER); wrap(g, 22, 96, 13, (150, 44, 44))
    g.shape([(-18, 104), (0, 96), (18, 104), (16, 130), (0, 138), (-16, 130)], GOLD, True)


def harpoon(g):
    rod(g, -300, 400, 12)
    g.shape([(-15, -330), (15, -330), (17, -286), (-17, -286)], IRON)
    g.shape([(-8, -328), (-9, -420), (-20, -412), (-46, -352), (-40, -440), (0, -540), (40, -440), (46, -352), (20, -412), (9, -420), (8, -328)], STEEL)
    g.line([(0, -520), (0, -424)], 2.4, INK, 140)
    for i in range(5): g.shape([(-19, -262 + i * 17), (19, -272 + i * 17), (19, -260 + i * 17), (-19, -248 + i * 17)], (206, 184, 140), ink=2.6)
    g.line([(16, -210), (70, -150), (52, -70), (96, 0), (80, 90)], 11, INK, 255, True); g.line([(16, -210), (70, -150), (52, -70), (96, 0), (80, 90)], 6.5, (206, 184, 140), 255, True)


def axe(g):
    rod(g, -330, 330, 13); wrap(g, 180, 280)
    for f in (1, -1):
        g.shape([(f * 12, -300), (f * 58, -316), (f * 104, -372), (f * 150, -268), (f * 148, -200), (f * 104, -96), (f * 58, -160), (f * 12, -176)], IRON)
        g.shape([(f * 104, -372), (f * 150, -268), (f * 148, -200), (f * 104, -96), (f * 124, -190), (f * 124, -280)], (206, 212, 222), ink=4)
        g.hatch((f * 40, -290), (f * 40, -190), 7, f * 18, 10)
    g.shape([(-24, -316), (24, -316), (24, -160), (-24, -160)], GOLD)
    g.shape([(-14, -240), (0, -264), (14, -240), (0, -216)], (232, 110, 40), ink=3)
    g.shape([(-12, -330), (0, -392), (12, -330)], STEEL)


def mace(g):
    rod(g, -230, 300, 14, IRON); wrap(g, 130, 260)
    c = (0, -310)
    for i in range(10):
        a = i * math.pi / 5 + .2; x, y = math.cos(a), math.sin(a)
        g.shape([(c[0] + x * 76 - y * 20, c[1] + y * 76 + x * 20), (c[0] + x * 142, c[1] + y * 142), (c[0] + x * 76 + y * 20, c[1] + y * 76 - x * 20)], STEEL, ink=4)
    g.shape([(c[0] + 88 * math.cos(t), c[1] + 88 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 26, endpoint=False)], (92, 104, 92), light=.9)
    for x, y in ((-34, -26), (22, -44), (40, 18), (-12, 30), (-50, 22)):
        g.shape([(c[0] + x - 15, c[1] + y + 8), (c[0] + x - 4, c[1] + y - 22), (c[0] + x + 15, c[1] + y + 8)], STEEL, ink=3)
    g.shape([(-24, -232), (24, -232), (20, -206), (-20, -206)], GOLD)


def spear(g):
    rod(g, -330, 400, 11, (92, 104, 128))
    g.shape([(-9, -330), (-34, -400), (0, -530), (34, -400), (9, -330)], (190, 208, 226))
    g.line([(0, -505), (0, -345)], 2.4, INK, 140)
    g.shape([(-15, -338), (15, -338), (16, -304), (-16, -304)], GOLD)
    g.shape([(8, -304), (48, -276), (36, -226), (52, -190), (16, -214), (2, -300)], (56, 104, 190), True, 3.5)


def shield(g):
    out = [(0, -196), (78, -172), (140, -176), (146, -40), (112, 98), (0, 206), (-112, 98), (-146, -40), (-140, -176), (-78, -172)]
    g.shape(out, (126, 134, 150), light=.8)
    g.shape([(x * .82, y * .82) for x, y in out], (52, 88, 156), light=.8)
    g.shape([(-13, -158), (13, -158), (13, 166), (-13, 166)], (176, 186, 200), ink=4)
    g.shape([(-116, -58), (116, -58), (112, -30), (-112, -30)], (176, 186, 200), ink=4)
    g.shape([(44 * math.cos(t), -44 + 44 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 22, endpoint=False)], GOLD, light=.9)
    for x, y in ((-112, -146), (112, -146), (-122, -36), (122, -36), (0, 184), (-88, 88), (88, 88)):
        g.shape([(x + 8 * math.cos(t), y + 8 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 10, endpoint=False)], STEEL, ink=2.4)
    for a, b in (((-96, 20), (-46, 66)), ((44, 18), (92, 48)), ((50, -126), (88, -96))): g.line([a, b], 3.2, (225, 232, 242), 200); g.line([(a[0] + 3, a[1] + 4), (b[0] + 3, b[1] + 4)], 2, INK, 170)


def greatsword(g):
    g.shape([(-36, -10), (-40, -330), (-30, -410), (0, -480), (30, -410), (40, -330), (36, -10)], (150, 158, 178), light=.8)
    g.shape([(-9, -20), (-9, -380), (0, -410), (9, -380), (9, -20)], (120, 30, 44), ink=2.6)
    g.shape([(-40, -200), (-24, -190), (-38, -176)], (238, 238, 242), ink=2); g.shape([(39, -290), (24, -278), (38, -262)], (238, 238, 242), ink=2)
    g.shape([(-104, -34), (-84, -10), (84, -10), (104, -34), (96, 18), (-96, 18)], (74, 66, 78))
    g.shape([(-16, 0), (0, -18), (16, 0), (0, 18)], (214, 40, 56), ink=3)
    rod(g, 18, 160, 14, LEATHER); wrap(g, 26, 150, 15, (58, 44, 52))
    g.shape([(-22, 160), (0, 150), (22, 160), (18, 188), (0, 200), (-18, 188)], (74, 66, 78), True)


SOLID = None   # 비치지 않는 곳 (몸 + 무기 + 얼음). 나머지 (기운·바닥 그림자)는 흰색을 투명도로 바꿈
ICE = [(62, 735), (148, 692), (146, 672), (272, 650), (330, 650), (600, 700), (880, 650), (935, 656), (962, 690), (944, 790), (920, 850), (884, 880), (780, 884), (770, 906), (640, 924), (520, 937), (394, 908), (320, 914), (226, 880), (214, 850), (140, 850), (80, 810)]


def glass(im):
    """흰 종이를 뺀 투명 그림"""
    c = np.asarray(im, float); s = np.asarray(SOLID.filter(ImageFilter.GaussianBlur(.8)), float)[..., None] / 255
    a = 255 - c.min(2, keepdims=True)
    q = np.clip(255 - (255 - c) * 255 / np.maximum(a, 1), 0, 255)
    w = np.clip(a * 1.25 - 6, 0, 255) / 255
    al = np.maximum(s, w * (1 - s) + s)
    rgb = np.where(a < 3, 255., q) * (1 - s) + c * s
    return Image.fromarray(np.dstack([rgb, al * 255]).astype("uint8"), "RGBA")


def load(k): return Image.open(os.path.join(RAW, "boss.%s.png" % k)).convert("RGB").resize((N, N))


CHEST = [(306, 384), (352, 428), (350, 480), (362, 530), (560, 500), (600, 400), (560, 300), (500, 300), (460, 370), (380, 392)]   # 범고래 턱·목: 테두리가 끊긴 곳


def body_mask(im, extra=None):
    """검은 테두리로 막힌 안쪽 = 몸. 바깥(흰 종이·보라 기운)은 가장자리에서 채워 들어감"""
    g = im.convert("L").point(lambda v: 255 if v > 118 else 0)
    ImageDraw.floodfill(g, (2, 2), 128)
    m = g.point(lambda v: 0 if v == 128 else 255)
    global SOLID
    m = m.filter(ImageFilter.MedianFilter(5))
    if extra: ImageDraw.Draw(m).polygon(extra, fill=255)
    SOLID = m
    return m


def recolor(im, body, aura=None, fur=None, metal=None):
    """aura = 기운 색상(0~1), fur = (색상, 채도, 밝기 배수) 몸의 회색 부분, metal = 갈색 띠·갑옷 색상"""
    a = np.asarray(im, float) / 255; b = np.asarray(body, float)[..., None] / 255
    hsv = np.asarray(im.convert("HSV"), float) / 255; h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    out = a.copy()
    def tint(hue, sat, val):
        c = np.asarray(colorsys.hsv_to_rgb(hue, 1, 1)); return val[..., None] * (1 - sat[..., None] * (1 - c))
    if aura is not None:
        t = tint(aura, np.clip(s * 1.9, 0, .75), v); w = (1 - b) * np.clip((s - .03) * 12, 0, 1)[..., None] * ((h > .6) & (h < .95))[..., None]
        out = out * (1 - w) + t * w
    red = ((h < .04) | (h > .95)) & (s > .45)
    if fur:
        w = b * np.clip((.86 - v) * 5, 0, 1)[..., None] * (~red & ~((h < .13) & (s > .25)))[..., None]
        out = out * (1 - w) + np.clip(tint(fur[0], np.full_like(v, fur[1]), np.clip(v * fur[2], 0, 1)), 0, 1) * w
    if metal is not None:
        w = b * (((h > .01) & (h < .14) & (s > .22) & (v < .72)))[..., None]
        out = out * (1 - w) + tint(metal[0], np.clip(s * metal[1], 0, .9), np.clip(v * metal[2], 0, 1)) * w
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype("uint8"))


def over(im, g, keep=None):
    """g(무기)를 얹고 keep(L 마스크: 손·몸)은 원래 그림이 앞에 오게"""
    global SOLID
    if SOLID: SOLID = ImageChops.lighter(SOLID, g.im.getchannel("A"))
    r = Image.alpha_composite(im.convert("RGBA"), g.im).convert("RGB")
    if keep is not None: r.paste(im, (0, 0), keep)
    return r


def poly(pts, body=None):
    m = Image.new("L", (N, N)); ImageDraw.Draw(m).polygon(pts, fill=255); m = m.filter(ImageFilter.GaussianBlur(1))
    return ImageChops.multiply(m, body) if body else m


def scar(im, lines, col=(222, 158, 156)):
    """양 끝이 뾰족한 베인 자국"""
    g = Art((0, 0))
    for p in lines:
        c = curve(p, False); n = len(c); L, R = [], []
        for i, (x, y) in enumerate(c):
            x0, y0 = c[max(0, i - 1)]; x1, y1 = c[min(n - 1, i + 1)]; d = math.hypot(x1 - x0, y1 - y0) or 1
            w = 8 * math.sin(math.pi * i / (n - 1)) ** .7 + .5
            L.append((x - (y1 - y0) / d * w, y + (x1 - x0) / d * w)); R.append((x + (y1 - y0) / d * w, y - (x1 - x0) / d * w))
        g.shape(L + R[::-1], col, ink=2.2, light=.3)
    return over(im, g)


def wide(im, f):
    w = round(N * f); r = im.resize((w, N), Image.LANCZOS)
    out = Image.new("RGB", (N, N), (255, 255, 255)); out.paste(r, ((N - w) // 2, 0)); return out


ORCA_FIST = [(146, 440), (246, 438), (252, 560), (190, 566), (146, 520)]
SHARK_FIST = [(170, 408), (284, 406), (286, 500), (196, 514), (170, 470)]


def seal_trident():
    im = load("leopard-seal"); b = body_mask(im).copy(); ice()
    return over(im, trident_at((172, 492), -3, .8), poly([(110, 620), (345, 560), (345, 745), (110, 745)], b))


def ice():
    global SOLID
    ImageDraw.Draw(SOLID).polygon(ICE, fill=255)


def trident_at(at, deg, size):
    g = Art(at, deg, size); trident(g); return g


def seal_twin():
    im = load("leopard-seal"); b = body_mask(im).copy(); ice(); im2 = recolor(im, b, .08, (.075, .42, 1.12))
    for at, deg, f in (((566, 480), 34, False), ((316, 540), -40, True)):
        g = Art(at, deg, .92, f); cutlass(g); im2 = over(im2, g, b)
    # 붉은 두건
    g = Art((0, 0)); g.shape([(222, 214), (262, 166), (330, 140), (400, 140), (452, 168), (484, 214), (440, 202), (380, 196), (310, 192), (262, 200)], (178, 44, 44), True)
    g.shape([(474, 200), (540, 176), (584, 206), (530, 214), (566, 252), (506, 236), (478, 222)], (178, 44, 44), True)
    for x, y in ((300, 168), (350, 160), (402, 166), (440, 186)): g.shape([(x + 7 * math.cos(t), y + 7 * math.sin(t)) for t in np.linspace(0, 6.28, 9, endpoint=False)], (240, 226, 200), ink=1.6)
    return over(im2, g)


def shark_harpoon():
    im = load("shark"); b = body_mask(im); im = recolor(im, b, .5)
    g = Art((226, 470), -4, .8); harpoon(g)
    return scar(over(im, g, poly(SHARK_FIST, b)), [[(566, 610), (530, 660), (512, 730)], [(538, 600), (500, 640), (484, 690)]])


def orca_axe():
    im = load("orca"); b = body_mask(im, CHEST); im = recolor(im, b, .05, None, (.05, 1.4, 1.1))
    g = Art((204, 500), -5, .95); axe(g)
    return scar(over(im, g, poly(ORCA_FIST, b)), [[(560, 300), (536, 340), (528, 392)], [(530, 300), (508, 338), (504, 380)]])


def orca_mace():
    im = load("orca"); b = body_mask(im, CHEST); im = recolor(im, b, .3, (.3, .15, 1.3), (.27, .9, 1))
    g = Art((204, 500), 6, .95); mace(g)
    im = over(im, g, poly(ORCA_FIST, b))
    # 뿔 투구
    g = Art((0, 0))
    g.shape([(520, 150), (566, 70), (640, 36), (604, 96), (596, 176)], (226, 214, 186), True); g.shape([(318, 196), (270, 130), (270, 60), (318, 110), (372, 160)], (226, 214, 186), True)
    g.shape([(292, 236), (320, 176), (390, 142), (470, 134), (560, 152), (618, 196), (560, 200), (470, 196), (380, 212)], (112, 124, 104), True, light=.8)
    for x, y in ((350, 196), (430, 170), (510, 170), (578, 184)): g.shape([(x + 7 * math.cos(t), y + 7 * math.sin(t)) for t in np.linspace(0, 6.28, 9, endpoint=False)], STEEL, ink=2)
    return wide(over(im, g), 1.0)


def orca_shield():
    im = load("orca"); b = body_mask(im, CHEST); im = recolor(im, b, .6, (.6, .3, 1.5), (.6, .5, 1.25))
    g = Art((204, 500), -4, .88); spear(g); im = over(im, g, poly(ORCA_FIST, b))
    g = Art((730, 640), 4, 1.14); shield(g)
    return over(im, g)


def orca_sword():
    im = load("orca"); b = body_mask(im, CHEST); im = recolor(im, b, .97, (.95, .22, .8), (.98, 1.5, .8))
    # 등 뒤의 찢어진 망토
    g = Art((0, 0)); g.shape([(590, 300), (800, 300), (930, 520), (960, 760), (900, 720), (890, 860), (820, 780), (780, 900), (716, 800), (650, 850), (600, 600)], (138, 28, 44), True)
    for x0, x1 in ((800, 880), (740, 800), (850, 925)): g.line([(x0 - 60, 420), (x0, 600), (x1 - 40, 770)], 3, INK, 130, True)
    im = over(im, g, b)
    g = Art((206, 520), -10, 1.0); g.at, g.s = (222, 412), .82; greatsword(g)
    im = over(im, g, poly(ORCA_FIST, b))
    return scar(im, [[(404, 176), (428, 230), (462, 300), (474, 356)], [(560, 590), (520, 640), (500, 710)]], (232, 196, 196))


def helm():
    im = Image.open(os.path.join(RAW, "friend.king.png")).convert("RGB").crop((150, 0, 850, 560))
    outer = [(150, 245), (190, 100), (260, 50), (380, 60), (390, 130), (470, 160), (520, 240), (530, 300), (524, 398), (494, 428), (400, 450), (302, 441), (214, 402), (182, 388), (184, 330)]
    face = [(247, 300), (262, 288), (330, 268), (372, 272), (412, 294), (452, 270), (502, 262), (514, 300), (524, 350), (497, 366), (493, 428), (400, 450), (303, 440), (300, 378), (250, 356)]
    m = Image.new("L", im.size); ImageDraw.Draw(m).polygon(outer, fill=255)
    f = Image.new("L", im.size); ImageDraw.Draw(f).polygon(face, fill=255)
    dark = Image.new("RGB", im.size, (38, 32, 46)); d = ImageDraw.Draw(dark)
    for i in range(18): d.line([(250 + i * 16, 290), (230 + i * 16, 450)], fill=(56, 48, 66), width=3)
    dark = dark.filter(ImageFilter.GaussianBlur(14)); im.paste(dark, (0, 0), f.filter(ImageFilter.GaussianBlur(1)))
    ImageDraw.Draw(im).line(face + [face[0]], fill=INK, width=5)
    ImageDraw.Draw(im).line([(182, 388), (214, 402), (302, 441), (400, 450), (494, 428), (524, 398)], fill=INK, width=6)
    out = Image.new("RGB", im.size, (255, 255, 255)); out.paste(im, (0, 0), m)
    sq = Image.new("RGB", (560, 560), (255, 255, 255)); sq.paste(out.crop((90, 20, 600, 500)), (25, 40))
    return sq.resize((N, N), Image.LANCZOS)


ALL = {"boss.seal-trident": seal_trident, "boss.seal-twin": seal_twin, "boss.shark-harpoon": shark_harpoon, "boss.orca-axe": orca_axe,
       "boss.orca-mace": orca_mace, "boss.orca-shield": orca_shield, "boss.orca-sword": orca_sword, "prop.helm": helm}
if __name__ == "__main__":
    for k, f in ALL.items():
        if (len(sys.argv) < 2 and k == "prop.helm") or k in sys.argv[1:] or k.split(".")[1] in sys.argv[1:]:
            im = f(); (glass(im) if k.startswith("boss.") else im).save(os.path.join(RAW, k + ".png")); print("완료:", k)
