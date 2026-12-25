"""하드 이야기 동료 그림 (v68): 갑옷은 앞장선 주인공만 입고, 동료는 처음 모습 그대로.
처음 모습(gear0)에 팽순은 작은 왕관(gear.crown), 꽥꽥은 투구(friend.king 의 머리)만 씌움 → assets/chars/crush.crown · friend.helm (.png/.webp)
실행: python -P tools/mate-variants.py   (먼저 cutout.py 로 assets/chars/*.png 가 있어야 함)"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cutout
from PIL import Image, ImageChops, ImageDraw, ImageFilter

C = cutout.OUT


def load(k):
    return Image.open(os.path.join(C, k + ".png")).convert("RGBA")


def crown():
    im = load("crush.gear0")
    c = load("gear.crown").crop((36, 78, 222, 248))          # 둘레의 반짝이 점은 빼고 왕관만
    m = Image.new("L", c.size, 0)
    ImageDraw.Draw(m).polygon([(0, 30), (60, 20), (93, 0), (126, 20), (186, 30), (186, 80), (172, 100), (172, 170), (14, 170), (14, 100), (0, 80)], fill=255)
    c.putalpha(ImageChops.multiply(c.getchannel("A"), m))
    c = c.resize((92, 84), Image.LANCZOS).rotate(-17, Image.BICUBIC, expand=True)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 14), im)                               # 왕관 자리만큼 아래로 (cutout 의 바닥 여백 안)
    out.alpha_composite(c, (268, 5))
    return out


def helm():
    base, king = load("friend.gear0"), load("friend.king")
    r, g, b, a = base.split()
    red = ImageChops.subtract(r, g).point(lambda v: 255 if v > 50 else 0)
    ImageDraw.Draw(red).rectangle((0, 0, 512, 176), fill=0)  # 볼의 분홍은 빼고 목도리만
    ImageDraw.Draw(red).rectangle((0, 380, 512, 512), fill=0)   # 발도 빼기
    red = red.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(5))   # 뜨개 무늬 틈을 메우고 테두리 선까지
    scarf = base.copy()
    scarf.putalpha(ImageChops.multiply(a, red))
    k = Image.new("L", (512 * 3, 512 * 3), 0)                # 투구와 얼굴 (어깨·망토·반짝이 빼고)
    ImageDraw.Draw(k).polygon([(x + 390, y) for x, y in [(120, 330), (120, 200), (260, 0), (540, 0), (590, 130), (700, 190), (745, 300), (765, 420), (770, 560), (740, 600), (700, 640), (560, 668), (400, 650), (290, 607), (230, 580), (175, 556), (190, 480), (180, 400), (200, 345)]], fill=255)
    head = king.copy()
    head.putalpha(ImageChops.multiply(king.getchannel("A"), k.resize((512, 512), Image.LANCZOS)))
    body = base.copy()
    ImageDraw.Draw(body).rectangle((0, 0, 512, 205), fill=(0, 0, 0, 0))   # 맨머리 지우기
    out = Image.new("RGBA", base.size, (0, 0, 0, 0))
    out.alpha_composite(body)
    out.alpha_composite(ImageChops.offset(head, -21, -4))
    out.alpha_composite(scarf)
    return out


if __name__ == "__main__":
    for cid, f in (("crush.crown", crown), ("friend.helm", helm)):
        im = f()
        im.save(os.path.join(C, cid + ".png"), optimize=True)
        im.save(os.path.join(C, cid + ".webp"), "WEBP", quality=88, method=6)
        print("완료: %s (%dKB)" % (cid, os.path.getsize(os.path.join(C, cid + ".webp")) // 1024))
    cutout.write_list()
