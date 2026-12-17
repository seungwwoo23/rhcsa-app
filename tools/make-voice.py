"""컷별 목소리 생성: 내레이션 + 캐릭터 대사를 이어 붙여 op1..5, ed1..7 mp3로 저장."""
import asyncio, os, sys
import edge_tts

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
# (voice, rate, pitch)
V = {
    "N": ("ko-KR-SunHiNeural", "+0%", "-4Hz"),        # 내레이션
    "P": ("ko-KR-InJoonNeural", "+6%", "+18Hz"),      # 팽수 (밝은 소년)
    "M": ("ko-KR-SunHiNeural", "+4%", "+22Hz"),       # 팽순 (상냥)
    "K": ("ko-KR-HyunsuMultilingualNeural", "+8%", "+12Hz"),   # 꽥꽥 (장난스럽게)
    "E": ("ko-KR-HyunsuMultilingualNeural", "-10%", "-22Hz"),  # 황제 (거만하고 낮게)
}
CUTS = {
    "op1": [("N", "평화로운 남극 서버실. 셸을 공부하는 팽수에게 명령어보다 신경 쓰이는 건 팽순이었다."), ("P", "오늘은 꼭 말을 걸어야지!")],
    "op2": [("N", "남극 바닷가를 걷던 꽥꽥이 파도에 밀려온 은빛 투구를 발견했다."), ("K", "아직도 반짝이네? 한번 써 볼까?")],
    "op3": [("N", "투구를 쓰는 순간, 은빛 문양이 번쩍였다!"), ("E", "하하하! 이제 내가 남극의 황제다!"), ("N", "전설의 절대투구가 깨어났다.")],
    "op4": [("N", "투구에 홀린 꽥꽥은 절대투구의 힘으로 팽순을 홀려 데려가 버렸다."), ("P", "팽순의 눈빛이 이상해… 저 투구 때문이야!")],
    "op5": [("P", "투구의 힘을 꺾으려면 내가 더 강해져야 해. 하나씩 배워서, 꼭 팽순을 되찾겠어!")],
    "ed1": [("N", "절대투구로 서버실을 장악한 황제 꽥꽥."), ("E", "아직도 그 낡은 장비야? 나를 이길 수 있겠어?")],
    "ed2": [("E", "절대투구의 힘은 무적이다!"), ("P", "모든 서비스에는 종료 명령이 있지! 시스템 컨트롤, 스톱, 엠퍼러 에고!")],
    "ed3": [("N", "치지직! 투구의 빛이 꺼지고 꽥꽥이 원래대로 돌아왔다."), ("K", "어라? 내 힘이 어디 갔지?!")],
    "ed4": [("N", "그 순간, 모아 온 장비들이 하나로 빛났다. 왕관, 망토, 은갑옷, 무지개 키보드 검. 킹카 팽수 탄생!")],
    "ed5": [("P", "팽순… 처음부터 하고 싶은 말이 있었어. 나랑 같이 알에이치씨에스에이 시험에 도전할래?"), ("M", "응! 같이 가자!")],
    "ed6": [("K", "그런데… 나도 같이 가면 안 돼?"), ("P", "당연하지! 우리 셋이 함께 가는 거야!")],
    "ed7": [("N", "기본 수련 완료! 하지만 진짜 모험은 이제부터. 하드 모드가 열렸어요!")],
}

async def seg(who, text):
    v, r, p = V[who]
    data = b""
    async for ch in edge_tts.Communicate(text, v, rate=r, pitch=p).stream():
        if ch["type"] == "audio":
            data += ch["data"]
    return data

async def main():
    for name, parts in [(k, v) for k, v in CUTS.items() if len(sys.argv) < 3 or k in sys.argv[2:]]:
        buf = b""
        for who, text in parts:
            buf += await seg(who, text)
        open(os.path.join(OUT, name + ".mp3"), "wb").write(buf)
        print(name, len(buf) // 1024, "KB")

asyncio.run(main())
