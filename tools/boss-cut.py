"""부하 보스 7마리 (v69): 흰 종이에 그린 그림(assets/raw/gem69/<art>.png)의 배경을 지워 assets/raw/boss.<art>.png 로.
종이·보라 연기·바닥 그림자는 흰색이 섞인 만큼 투명하게(어두운 화면에서도 자연스럽게), 몸과 무기는 그대로 불투명.
실행 (numpy 가 있는 파이썬): python -P tools/boss-cut.py [art …]  →  그다음 python -P tools/cutout.py "boss.seal-*" "boss.shark-*" boss.orca-axe …"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

RAW = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "raw")
ARTS = ["seal-trident", "seal-twin", "shark-harpoon", "orca-axe", "orca-mace", "orca-shield", "orca-sword"]


def grow(m, k, inside=None):
    """참인 칸을 사방으로 k 칸 넓힘 (inside: 이 안에서만)"""
    for _ in range(k):
        m = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0
        if inside is not None: m &= inside
    return m


def label(m):
    """이어진 덩어리마다 번호 (0 = 바깥)"""
    h, w = m.shape
    f, lab, n = m.ravel().tolist(), [0] * (h * w), 0
    for s in range(h * w):
        if not f[s] or lab[s]: continue
        n += 1; lab[s] = n; q = [s]
        while q:
            i = q.pop(); x = i % w
            for k, ok in ((i - 1, x > 0), (i + 1, x < w - 1), (i - w, i >= w), (i + w, i < w * (h - 1))):
                if ok and f[k] and not lab[k]: lab[k] = n; q.append(k)
    return np.array(lab).reshape(h, w), n


def share(v, lab, n):
    return np.bincount(lab.ravel(), v.ravel().astype(float), n + 1) / np.maximum(np.bincount(lab.ravel(), minlength=n + 1), 1)


def cut(art):
    im = np.asarray(Image.open(os.path.join(RAW, "gem69", art + ".png")).convert("RGB")).astype(np.int16)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    low = im.min(2)
    lav = (r - g >= 4) & (b - r >= 2) & (low >= 120)                       # 보라 연기 (뚜렷한 곳)
    y = np.indices(low.shape)[0] / low.shape[0]
    soft = (low >= 212) | ((r - g >= 1) & (b - r >= -1) & (low >= 120)) | ((y > 0.72) & (low >= 160) & (abs(r - g) <= 8) & (b >= r))   # 종이, 옅은 연기, 바닥 그림자
    if art == "seal-trident": soft = np.where(y > 0.735, low >= 247, soft)   # 얼음판은 남김
    wall = grow(~soft, 1)
    lab, n = label(~wall)
    keep = np.zeros(n + 1, bool)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    keep[edge] = True
    size = np.bincount(lab.ravel(), minlength=n + 1)
    pure = share(low >= 251, lab, n)
    purple = share(lav, lab, n)
    for i in range(1, n + 1):                                             # 팔·밧줄 사이에 갇힌 종이와 연기 (몸의 흰 곳은 순백이 거의 없음)
        if size[i] >= 60 and (pure[i] >= 0.1 or purple[i] >= 0.35 or (pure[i] >= 0.02 and purple[i] >= 0.1)): keep[i] = True
    if art == "seal-twin": keep[lab[686, 485]] = True                      # 칼자루 고리 안의 그림자
    keep[0] = False
    bg = grow(keep[lab], 3, soft | keep[lab])
    a = np.where(bg, (255 - low) / 255.0, 1.0)
    a = np.where(bg, np.clip(a * 1.35 - 0.02, 0, 1), a)                    # 연기를 조금 더 또렷하게, 종이 결은 지움
    rim = grow(bg, 2) & ~bg                       # 윤곽선 바깥쪽 1~2칸: 흰 테두리가 안 남게
    a = np.where(rim, np.clip((255 - low) / 150.0, 0, 1), a)
    m = np.maximum(a, 1e-3)[..., None]
    rgb = np.clip((im - 255 * (1 - m)) / m, 0, 255)
    smoke = (bg & (y < 0.8))[..., None]                                    # 연기는 어두운 화면에서도 보이게 밝은 보라로
    rgb = np.where(smoke, rgb * 0.35 + np.array([176, 138, 216]) * 0.65, rgb)
    a = np.where(smoke[..., 0], np.clip(a * 1.5, 0, 0.8), a)
    out = np.dstack([np.where(a[..., None] >= 1, im, rgb), a * 255]).round().astype(np.uint8)
    lab2, n2 = label(out[..., 3] > 20)                                  # 흩어진 점 지우기
    s2 = np.bincount(lab2.ravel(), minlength=n2 + 1)
    out[..., 3][(s2[lab2] < 40)] = 0
    Image.fromarray(out, "RGBA").save(os.path.join(RAW, "boss." + art + ".png"))
    print("완료:", art)


if __name__ == "__main__":
    for x in sys.argv[1:] or ARTS: cut(x)
