# 그림 에셋

- 그림 목록은 `js/assets.js` 한 곳(매니페스트)에 있어요. id → `{ svg }` 또는 `{ src }`.
- 기본은 앱 안에 든 SVG라 오프라인에서도 그대로 보여요. `assets/svg/` 는 `node tools/export-assets.js` 로 내보낸 원본(구도 참고용)이에요.
- 고품질 그림으로 바꾸려면: **정사각형, 투명 배경 PNG, 512×512, 파일명은 id 그대로**(예: `assets/hero.happy.png`)로 이 폴더에 넣고, `js/assets.js` 맨 아래에서 `A["hero.happy"].src = "assets/hero.happy.png";` 처럼 같은 id 에 `src` 만 넣으세요. 구도는 `assets/svg/<id>.svg`(120 격자)를 512 로 키운 위치와 같게 그려요.
- 바꿀 수 있는 몸 id: `hero|friend|crush` × `idle|happy|sad|cheer`, `alpha.idle`, `alpha.lose`. 층 id: `staff.basic`, `crush.bow`, `prop.headset`, `item.*`.
- 장비는 몸 위에 겹치는 층이라 같은 캔버스 크기·위치로 그려야 해요. 아이템 아이콘을 따로 쓰려면 `A["item.cape.icon"] = { src: "…" }` 를 추가하세요.
- 바꾼 뒤 `index.html` 의 `?v=` 숫자를 올려 캐시를 새로 받게 하세요.

시험 문제 캡처는 `assets/problems/pNN.png` 이고 `js/assets.js` 의 `PROBLEMS` 에 등록돼 있어요. 같은 이름으로 덮어쓰면 바뀌고, 목록을 비우면 레슨의 문제 요약 글이 대신 나와요.
