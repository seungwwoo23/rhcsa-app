# 팽수링고 · RHCSA 명령어 훈련 (정식 버전)

휴대폰으로 RHCSA 명령어를 외우는 학습 앱. `index.html` 을 열면 바로 동작하고, 인터넷·서버·CDN 이 필요 없습니다.

## 파일
| 파일 | 내용 |
| --- | --- |
| `index.html` | 진입점 |
| `css/app.css` | 화면 모양 (라이트/다크, 360~480px 휴대폰 우선) |
| `js/art-list.js` | 그림 파일 목록 (tools/cutout.py 가 자동 갱신) |
| `tools/cutout.py` | 흰 배경 캐릭터 그림 → 투명 512×512 PNG + 목록 갱신 |
| `js/net.js` | 서버 호출: 계정, 초대, 랭킹, 문제 캡처 |
| `js/boxfx.js` | 상자 열기 연출 (캔버스 입자. 시간표는 `plan`, 상자별 `KINDS`, 등급별 `TIERS`) |
| `js/boxscenes.js` | 전설 전용 등장 장면 (옷 id → 장면 표 `LIST`, 대신 쓰는 그림) |
| `js/wearfx.js` | 전설 옷을 입을 때와 입고 있는 동안의 이펙트 (장비 화면에서만. 옷 id → 장면 표 `LIST`) |
| `js/bonus.js` | 매일 보너스 계산 (연속 보너스, 보호권, 상자, 배지) |
| `js/hints.js` | 힌트 1 전용 문구 132개 (정답 조각 없이 쓴 연상 단서) |
| `js/data.js` | RHCSA 기출 1~20번 문항, 유닛, 용어, 공통 명령 사전 |
| `assets/problems/` | 시험 문제 캡처 p01~p20 (15번은 p15b 까지 2장). 앱 안에서 보여 줘서 노션 없이 동작 |
| `js/judge.js` | 정답 판정 (공백, 옵션 순서, 붙여 쓴 옵션, tar 옵션 묶음, 따옴표 등 동등 표기) |
| `js/quiz.js` | 문항 하나로 조각 맞추기·객관식·빈칸 문제를 만드는 모듈 |
| `js/app.js` | 화면과 진행 (학습 경로, 레슨, 힌트, 하트, XP, 연속 학습일, 저장) |
| `js/assets.js` | 그림 매니페스트 (펭귄 표정, 장비, 알파 펭귄, 아이템: id → SVG 또는 이미지 경로) |
| `js/mascot.js` | 매니페스트의 층을 겹쳐 마스코트를 그림 (착용 장비 반영) |
| `js/story.js` | 오프닝·엔딩 컷 재생 (건너뛰기, 동작 줄이기면 정지 컷) |
| `js/sfx.js` | 효과음 (Web Audio 합성) |
| `assets/` | 교체용 그림 폴더, `assets/svg/` 는 내보낸 원본 |
| `tools/verify.js` | 자동 검증 스크립트 |
| `tools/export-assets.js` | 매니페스트 SVG 를 `assets/svg/` 로 내보냄 |

## 자동 검증
```
node tools/verify.js
```
모든 문항의 정답·다른 정답(alt)이 정답 처리되는지, 조립형 은행에 정답 조각이 모두 있는지, 객관식·빈칸의 오답 선택지가 오답으로 판정되는지, 동등 표기·오답 표기 사례 80여 개를 확인합니다.

## 문항 데이터 고치기
`js/data.js` 의 `I(지시문, 정답, 힌트1, 짧은 설명, 함정, 추가)`.
- 함정 `[조각, 정답에서 바꿔 끼울 위치(0부터), 왜 틀렸는지]` 가 객관식 오답, 빈칸 선택지, 조립형 함정 조각, 오답 설명에 함께 쓰입니다.
- 추가 `{ alt: [같은 뜻의 다른 정답], opt: [빼도 결과가 같은 옵션], kind: "conf" }` (`conf` 는 설정 파일 줄이라 그대로 비교)
- 고친 뒤 `node tools/verify.js` 를 실행하세요.

진행 기록은 브라우저 localStorage 의 `rhcsa-full-v1` 에 저장됩니다.

## 캐릭터 그림 넣기 (흰 배경 → 투명 PNG)

1. 흰 배경 캐릭터 그림을 `assets/raw/<id>.png` 로 넣어요. 주인공은 성장 단계별로 `hero.stage1|2|3` (기본), `hero.stage2.happy`처럼 `.happy|.sad|.cheer` 를 붙여요. 팽순·꽥꽥은 `crush.idle`, `friend.happy` 같은 식이고, 알파는 `alpha.idle`, `alpha.lose` 예요.
2. `python tools/cutout.py` 를 실행해요(Pillow 필요: `pip install pillow`). 테두리에서 이어진 흰 영역이 투명해지고 512×512 로 맞춰져 `assets/chars/` 에 저장돼요. 그리고 `js/art-list.js` 가 갱신돼 앱이 바로 그 그림을 써요.
3. 그림이 없는 id 는 지금의 SVG 그림(단계별 장비를 입힌 모습)으로 보여요. 표정 그림이 없으면 그 단계 기본 그림을 써요.
4. 오프닝 장면 그림은 `assets/art/opening-1.webp` ~ `opening-5.webp` 로 넣고 같은 스크립트를 한 번 실행하면 그 장면에 쓰여요. 홈 배너와 오프닝 마지막 장면은 `assets/art/hero-scene.webp` 예요.
5. 성장 단계: 유닛 복습 0~2개 → 1단계(맨몸 + 나무 막대), 3~5개 → 2단계(고글 + 망토), 6개 이상 → 3단계(풀장비). 장비 8종은 장비 탭에서 모으는 컬렉션이에요.

## 그림 바꾸기 (에셋)

1. 모든 그림(펭귄 표정, 장비, 알파 펭귄, 아이템)은 `js/assets.js` 의 id 로 관리돼요 (예: `hero.idle`, `item.cape`, `alpha.lose`).
2. 권장 규격: **정사각형, 투명 배경 PNG, 512×512, 파일명은 id 그대로** (예: `assets/hero.idle.png`). `js/assets.js` 맨 아래에 `A["hero.idle"].src = "assets/hero.idle.png";` 처럼 같은 id 에 `src` 를 적으면 그 이미지로 바뀌어요 (Gemini 등으로 만든 그림도 그대로 넣으면 돼요).
3. 장비는 몸 위에 겹치는 층이라 몸 그림과 같은 구도(120 칸 격자를 512 로 키운 위치)·투명 배경으로 그려야 해요. 구도는 `node tools/export-assets.js` 로 내보낸 `assets/svg/` 를 참고하세요.
4. 바꾼 뒤 `index.html` 의 `?v=` 숫자를 올리세요. 자세한 건 `assets/README.md`.

## 랭킹·초대·매일 보너스 (v9)

- 서버: Supabase RPC 를 `js/net.js` 가 fetch 로 불러요(supabase-js·CDN 없음). 서버가 안 되면 조용히 넘어가고 앱은 그대로 동작해요.
- 닉네임: 오프닝 뒤 한 번 묻고, "나중에 등록"하면 랭킹 탭에서 등록. 계정은 localStorage `rhcsa-acct-v1`. 설정 → 계정 코드 보기/붙여넣기로 기기 이동.
- 초대: `?invite=코드` 또는 `?초대=코드` → 보관 후 주소에서 지움. 등록 때 함께 보내고, 이미 등록했으면 redeem.
- 문제 캡처: `assets/problems/` 는 git 에 넣지 않아요(로컬·zip 전용). 파일이 없으면 초대된 사용자만 서버에서 받아요.
- 매일 보너스(`js/bonus.js`): 연속 3일마다 +10%(최대 +50%), 7일마다 🧊 보호권(최대 2개), 오늘 목표 🎁 상자, 🏅 3/7/14/30일 배지, ⭐ 완벽 +10 XP.

## 겨울 테마 (v10)

- 다크는 남색 밤하늘(별), 라이트는 옅은 하늘빛 설원. 눈송이 24개(CSS 애니메이션, 동작 줄이기면 멈춤). 새로 시작하면 테마 기본값은 다크.
- 그림(`tools/cutout.py` 가 처리): `deco.campfire|snowman|sled|igloo`(경로 장식), `node.active|done|locked`(레슨 버튼, 허용 오차 6으로 눈 보존), `bg.winter` → `assets/art/bg-winter.webp`(유닛 배너 배경).
- 상자 열기(v28): 상자가 톡 튀어나와 기다리고, 한 번 누르면 그때 뽑아서 저장한 뒤 연출이 시작돼요. 빛이 일반 색에서 실제 등급까지 한 단계씩 올라요. 누르기 전에는 닫아도 상자가 그대로 있어요. 연출 중 누르면 결과로 건너뛰어요. 상자 그림은 `assets/raw/box.<normal|gold|hidden|gift>.png` 와 `box.<종류>.open.png` 를 넣고 `tools/cutout.py` 를 돌리면 목록·받는 법·획득 창·연출에 쓰여요 (없으면 대신 그린 상자). 두 장은 같은 캔버스에 몸통을 같은 자리로 그려야 하고, 빛이 나오는 자리는 `js/boxfx.js` 의 `KINDS`(rim 틈, mouth 입구, col 빛기둥 폭)예요. 목록용 작은 그림 `box.<종류>.s.webp` 는 저절로 만들어져요.
- 상자 조건(v34): 유닛 최종 평가를 통과하면 황금, 힌트 없이 처음부터 다 맞히면 히든이에요(유닛마다 평생 1번씩, 저장 `av.examBox`). 닉네임을 등록하면 일반 상자 1개(계정 기록의 `gift`). 이벤트 기간(12월 25일까지)에는 산타 옷이 든 선물 상자예요. 이벤트 띠·12월 25일 선물·입학 선물·공지 창은 모두 `EVENTS`(js/avatar.js) 한 곳에서 관리해요. 매일 일반 상자는 첫 레슨·복습 한 번·레슨 3개로 하루 1번씩, 7일 연속 출석은 황금이에요. 일반은 모든 옷, 황금은 고급 이상 옷 중에서 등급 확률대로 뽑고(가진 옷이면 하드 XP 와 조각 1개), 히든(희귀 이상)·크리스마스 선물은 늘 없는 옷이에요(`newOnly`, 크리스마스 선물의 등급은 일반 상자와 같아요). 조각 5개(`ROULETTE_COST`)면 룰렛을 돌려요.
- 행운 룰렛(v34): 판은 `js/wheelfx.js` 가 등급 색으로 칠하고, 테두리·단추·바늘은 `assets/raw/wheel.<frame|hub|pointer>.png` → `tools/cutout.py`. 테두리 그림을 바꾸면 `cutout.py` 의 `WHEEL_C`·`WHEEL_HALF` 와 `wheelfx.js` 의 `HOLE`·`RIM`·`BULB` 를 다시 재요.
- 선물 상자(v30): 상자는 크리스마스 선물 그림이에요(일반 눈꽃, 황금 별과 방울, 히든 날개). 이펙트는 눈송이·별·리본 조각·빛가루예요. 종류마다 나오는 조각은 `KINDS` 의 `bits`, 개수는 `TIERS` 의 `bits`. 그림을 바꾸면 `tools/cutout.py` 를 돌리고 `KINDS` 의 `rim`·`mouth` 를 다시 재요.
- 새 옷 넣기(v31): `js/avatar.js` 의 `ITEMS` 에 등급 순서로 한 줄, 그림은 `assets/raw/hero.cos.<id>.png` → `tools/cutout.py`. 개수와 룰렛 칸은 목록 길이를 따라가요. 귀나 모자가 커서 작은 얼굴 동그라미에서 잘리면 `js/mascot.js` 의 `FACE` 에 한 줄 더해요. 전설 옷은 `boxscenes.js` 와 `wearfx.js` 의 `LIST` 도 확인해요. 발보다 아래로 내려오는 것(스케이트 날)은 `cutout.py` 의 `FIT_UP` 으로 올려요.
- 전설 장면(v28): `js/boxscenes.js` 의 `LIST` 가 옷 id → 장면 표예요 (없으면 빛기둥). 그림은 `assets/raw/cut.<ship|dragon|crane>.png`(흰 배경, 오른쪽을 보게)와 `cut.<sea|aurora|moon|galaxy>.png`(장면 배경 전체, 세로)를 넣고 `tools/cutout.py` 를 돌리면 코드 수정 없이 바뀌어요. 거북선의 용머리와 포 자리는 같은 파일의 `SHIP` 이에요. 배경 그림은 별 모양 표시를 없애려고 아래 11.5% 를 잘라 내요. 룰렛에서 전설이 나와도 같은 장면이 나와요.
- 전설 옷 입기(v29): 전설 옷을 입으면 장비 화면의 팽수 자리에서 2.9초 이펙트가 나와요(상자에서 나온 직후에는 1.5초). 입기와 저장은 누르는 순간 끝나고, 누르면 건너뛰고, 다른 화면으로 가면 바로 정리돼요. 입고 있는 동안에는 장비 화면에만 은은한 배경이 남아요(초당 30장 이하, 안 보이면 멈춤). 동작 줄이기를 켜면 짧게 옅어지기만 해요. 새 장면은 `js/wearfx.js` 의 `LIST` 한 줄과 `SCENE` 에 back(팽수 뒤)·front(팽수 앞)·calm(입고 있는 동안)을 더하면 돼요.
- 팽수 모습(v26): 홈·레슨·결과 등 모든 화면에서 장비 화면과 같아요 (입은 특별 아바타 > 킹카 > 입은 장비 개수). 계산은 `js/app.js` 의 `lookNow()` 한 곳이에요. 성장 단계 그림(`hero.stage*`)은 '새 모습!' 연출과 그림이 없을 때만 써요.

