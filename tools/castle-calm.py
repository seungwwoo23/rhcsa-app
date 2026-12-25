# -*- coding: utf-8 -*-
"""대마왕 성 그림(assets/art/castle.webp)의 폭풍 하늘을 새벽하늘로 바꿔 assets/art/castle-calm.webp 를 만듦 (v70, 하드 엔딩용).
성·얼음·바다는 원래 그림 그대로, 하늘만 새로 칠하고 빨간 창은 따뜻한 불빛으로. numpy, Pillow 필요."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
im = Image.open(os.path.join(ROOT, "assets/art/castle.webp")).convert("RGB")
W, H = im.size
a = np.asarray(im).astype(float) / 255
lum = a @ np.array([.3, .59, .11])

# 하늘의 아래 경계 (산·절벽 선을 따라)
LINE = [(0, 437), (40, 431), (68, 426), (95, 447), (125, 452), (160, 464), (172, 440), (184, 416), (200, 430), (220, 458), (240, 462), (245, 350), (662, 362), (700, 370), (760, 377), (815, 394),
        (850, 380), (880, 363), (915, 350), (950, 356), (990, 360), (1022, 362), (1017, 322), (1060, 304), (1110, 300), (1150, 284), (1200, 264)]
sky = Image.new("L", (W, H), 0)
ImageDraw.Draw(sky).polygon([(0, 0)] + LINE + [(W, 0)], fill=255)
sky = np.asarray(sky) > 0
# 성: 느슨한 테두리 안의 어두운 획만 남기고, 벽에 이어진 덩어리만
ROOM = [(248, 352), (250, 240), (288, 235), (292, 140), (330, 140), (330, 200), (360, 205), (360, 135), (386, 135), (386, 85), (408, 40), (424, 40), (444, 90), (444, 140), (466, 140), (470, 185), (488, 170), (496, 120),
        (514, 120), (526, 175), (526, 235), (542, 235), (542, 205), (560, 205), (562, 262), (590, 262), (616, 262), (626, 298), (670, 300), (670, 368)]
room = Image.new("L", (W, H), 0)
ImageDraw.Draw(room).polygon(ROOM, fill=255)
dark = (np.asarray(room) > 0) & (lum < .36)
m = Image.fromarray((dark * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
m = np.array(m)
m[340:353, 250:662] = 255
seed = Image.fromarray(m).copy(); ImageDraw.floodfill(seed, (400, 346), 128)
castle = np.asarray(seed) == 128
# 벽 안쪽의 밝은 돌·창문도 성: 성 덩어리로 둘러싸인 구멍 메우기
inv = Image.fromarray(((~castle) * 255).astype("uint8")).copy(); ImageDraw.floodfill(inv, (5, 5), 128)
castle |= (np.asarray(inv) == 255)
castle[264:322, 590:617] |= lum[264:322, 590:617] < .5   # 멀리 떨어진 탑
mask = sky & ~castle
mk = np.asarray(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.1))).astype(float) / 255

# 새벽하늘: 위 하늘빛 → 가운데 분홍 → 지평선 크림. 구름 결은 원래 그림을 흐려서 약하게
y = np.linspace(0, 1, H)[:, None] * H / 440
stops = [(0, (134, 178, 214)), (.38, (188, 208, 226)), (.68, (246, 214, 206)), (1, (255, 236, 206))]
g = np.stack([np.interp(y[:, 0], [s[0] for s in stops], [s[1][c] / 255 for s in stops]) for c in range(3)], 1)[:, None, :] * np.ones((1, W, 1))
src = Image.fromarray((np.clip(np.where(castle, .5, lum), 0, .62) * 255).astype("uint8"))
soft = np.asarray(src.filter(ImageFilter.GaussianBlur(9))).astype(float) / 255
wide = np.asarray(src.filter(ImageFilter.GaussianBlur(80))).astype(float) / 255
cl = np.clip((soft - wide) * 2.2, -.5, .5)[:, :, None]
g = np.where(cl > 0, g + (1 - g) * cl * 1.3, g * (1 + cl * .22 * np.array([1.1, .8, .5])))
rs = np.random.RandomState(7)
g += (np.asarray(Image.fromarray((rs.rand(H, W) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(.8))).astype(float) / 255 - .5)[:, :, None] * .06   # 종이 결
# 땅: 살짝 밝고 따뜻하게. 빨간 창 → 노란 불빛
b = np.clip(a ** .86 * np.array([1.05, 1.01, .97]), 0, 1)
red = np.clip((a[:, :, 0] - a[:, :, 1:].max(2)) * 4 - .3, 0, 1)[:, :, None] * castle[:, :, None]
b = b * (1 - red) + np.array([1, .82, .42]) * (.55 + .6 * lum[:, :, None]) * red
out = g * mk[:, :, None] + b * (1 - mk[:, :, None])
Image.fromarray((np.clip(out, 0, 1) * 255).astype("uint8")).save(os.path.join(ROOT, "assets/art/castle-calm.webp"), quality=84, method=6)
