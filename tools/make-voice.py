"""목소리 파일 만들기: 이야기 컷(op·ed·hi·hk·he)과 보스 대사(b1~8·bgo·bgol·blost)를 assets/voice/<이름>.mp3 로 저장.
대사는 앱과 같은 곳(js/story.js · js/boss.js)에서 읽어 오므로 여기에 따로 적지 않음 (node 필요).
사용법: python -P tools/make-voice.py assets/voice [이름 또는 이름* ...]   (edge-tts 필요, 인터넷 사용)"""
import asyncio, json, os, subprocess, sys
import edge_tts

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
# (voice, rate, pitch)
V = {
    "N": ("ko-KR-SunHiNeural", "+0%", "-4Hz"),        # 내레이션
    "P": ("ko-KR-InJoonNeural", "+6%", "+18Hz"),      # 팽수 (밝은 소년)
    "M": ("ko-KR-SunHiNeural", "+4%", "+22Hz"),       # 팽순 (상냥)
    "K": ("ko-KR-HyunsuMultilingualNeural", "+8%", "+12Hz"),   # 꽥꽥 (장난스럽게)
    "B": ("ko-KR-InJoonNeural", "-14%", "-32Hz"),     # 대마왕 범고래 (아주 낮고 느리게)
    "S": ("ko-KR-InJoonNeural", "+4%", "-10Hz"),      # 물범 (걸걸하고 빠르게)
    "H": ("ko-KR-HyunsuMultilingualNeural", "+2%", "-28Hz"),   # 상어 (낮고 날카롭게)
    "O": ("ko-KR-InJoonNeural", "-6%", "-22Hz"),      # 범고래 부하 (낮고 묵직하게)
    "E": ("ko-KR-HyunsuMultilingualNeural", "-10%", "-22Hz"),  # 황제 (거만하고 낮게)
}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CUTS = json.loads(subprocess.run(["node", "-e", "console.log(JSON.stringify(require('./js/story.js').voices(require('./js/boss.js'))))"], cwd=ROOT, capture_output=True, check=True).stdout.decode("utf-8"))


def wanted(name):
    a = sys.argv[2:]
    return not a or name in a or any(x.endswith("*") and name.startswith(x[:-1]) for x in a)


async def seg(who, text):
    v, r, p = V[who]
    data = b""
    async for ch in edge_tts.Communicate(text, v, rate=r, pitch=p).stream():
        if ch["type"] == "audio":
            data += ch["data"]
    return data

async def one(name, parts):
    for tries in range(3):
        try:
            buf = b""
            for who, text in parts:
                buf += await seg(who, text)
            break
        except edge_tts.exceptions.EdgeTTSException as e:   # 잠깐 끊기면 쉬었다가 다시, 세 번 안 되면 멈춤
            if tries == 2:
                raise
            print("다시:", name, type(e).__name__)
            await asyncio.sleep(20 * (tries + 1))
    if len(buf) < 4096:
        sys.exit("소리가 비었어요: " + name)
    open(os.path.join(OUT, name + ".mp3"), "wb").write(buf)
    print(name, len(buf) // 1024, "KB", flush=True)


async def main():
    for k, v in CUTS.items():   # 하나씩 천천히 (한꺼번에 부르면 서비스가 끊음)
        if wanted(k):
            await one(k, v)
            await asyncio.sleep(1)

asyncio.run(main())
