"""앱 글꼴 subset 만들기.
   1) Jua: 앱 문구(js/*.js, index.html)에 쓰인 글자 + 영문·숫자·기호 → assets/fonts/jua-subset.woff2
   2) PengsuSym: Jua 에 없는 기호(─ · → … × □ ✓ ★ 등)를 M PLUS Rounded 1c Bold 에서 → assets/fonts/mplus/pengsu-sym.woff2
   준비: assets/fonts/Jua-Regular.ttf, assets/fonts/mplus/MPLUSRounded1c-Bold.ttf (google/fonts, OFL), pip install --user fonttools brotli
   실행: python tools/font-subset.py"""
import glob, os, sys
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
JUA = os.path.join(ROOT, "assets", "fonts", "Jua-Regular.ttf")
MPLUS = os.path.join(ROOT, "assets", "fonts", "mplus", "MPLUSRounded1c-Bold.ttf")
OUT_J = os.path.join(ROOT, "assets", "fonts", "jua-subset.woff2")
OUT_S = os.path.join(ROOT, "assets", "fonts", "mplus", "pengsu-sym.woff2")

def app_chars():
    files = sorted(glob.glob(os.path.join(ROOT, "js", "*.js"))) + [os.path.join(ROOT, "index.html")]
    chars = set(chr(c) for c in range(0x20, 0x7F))
    for f in files:
        with open(f, encoding="utf-8") as fh:
            chars |= set(fh.read())
    return set(c for c in chars if c.isprintable() and c != "️" and c != "‍")

def is_emoji(c):
    o = ord(c)
    return o >= 0x1F000 or 0x2600 <= o <= 0x27BF and c not in "✓✔★☆" or 0x2B00 <= o <= 0x2BFF or 0x1F1E6 <= o

def center_one(font):
    """Jua 의 '1' 은 잉크가 글자 폭 왼쪽에 쏠려 있음 (왼쪽 20 / 오른쪽 103 단위). 혼자 쓰인 '1'(연속 1일 등)이 칸 가운데에서
    1.5px 쯤 왼쪽으로 보이므로, 오른쪽 여백을 왼쪽과 같게 줄여 잉크가 글자 폭 가운데에 오게 함 (tools/ink-center.py 로 잼)."""
    from fontTools.pens.boundsPen import BoundsPen
    cm = font.getBestCmap(); g = cm.get(ord("1"))
    if not g: return
    gs = font.getGlyphSet(); pen = BoundsPen(gs); gs[g].draw(pen)
    if not pen.bounds: return
    x0, _, x1, _ = pen.bounds; adv, lsb = font["hmtx"][g]
    font["hmtx"][g] = (int(round(x1 + x0)), lsb)


def make(src, out, text):
    opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = ["*"]; opts.name_IDs = ["*"]; opts.notdef_outline = True
    font = subset.load_font(src, opts)
    s = subset.Subsetter(opts); s.populate(text=text); s.subset(font)
    if src == JUA: center_one(font)
    subset.save_font(font, out, opts)
    return os.path.getsize(out) // 1024

def main():
    for p in (JUA, MPLUS):
        if not os.path.exists(p):
            print("없어요: " + os.path.relpath(p, ROOT)); return 1
    chars = app_chars()
    jcmap = TTFont(JUA).getBestCmap(); mcmap = TTFont(MPLUS).getBestCmap()
    jtext = "".join(sorted(c for c in chars if ord(c) in jcmap))
    rest = [c for c in chars if ord(c) not in jcmap and not is_emoji(c) and not c.isspace()]
    stext = "".join(sorted(c for c in rest if ord(c) in mcmap))
    miss = "".join(sorted(c for c in rest if ord(c) not in mcmap))
    print("Jua: %d 글자, %dKB" % (len(jtext), make(JUA, OUT_J, jtext)))
    print("PengsuSym: %d 글자 (%s), %dKB" % (len(stext), stext, make(MPLUS, OUT_S, stext)))
    if miss:
        print("두 글꼴 모두에 없는 글자 (시스템 글꼴로 보임): " + " ".join("%s(U+%04X)" % (c, ord(c)) for c in miss))
    return 0

if __name__ == "__main__":
    sys.exit(main())
