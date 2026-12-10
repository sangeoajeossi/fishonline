---
paths:
  - "src/**"
---

# FishOnline 웹 프로토타입 함정

- 저장 모양(`World`·`Fish`·`PlayerMeta`)에 필드를 더함 > 선택 필드(`?`)로 두고 읽을 때 기본값(`?? []`, `careOf`). 저장이 안 날아가 사용자가 이어서 플레이할 수 있다. 꼭 필수 필드여야 하면 `src/sim/world.ts`의 `WORLD_VERSION`을 올린다(`loadSave`가 `world.version`만 보고 옛 저장을 버림 — 안 올리면 옛 meta에 필드가 없어 `undefined` 오류).
- 켜고 끄는 기능을 더함 > `src/features.ts`에 스위치, 화면은 `src/ui/extras/`에 파일 하나 + `index.ts`의 `mountExtras`에 한 줄, 기존 화면엔 끼워 넣는 자리(`addSection`·`addPart`·`addTab`·`onTap`·`onFrame` 등)만 쓴다. 기존 코드에 넣는 한 줄엔 「기능 N」 주석.
- 새 `LogType`을 더함 > `ui/text.ts`의 `EVENT_TEXT`, `ui/photoView.ts`의 `SCENES`, `sim/digest.ts`의 `IMPORTANCE`를 같이 채운다. 빠지면 소식·사진이 빈칸으로 나온다. 새 LogType이 든 저장을 옛 코드로 열면 `EVENT_TEXT[e.type] is not a function`으로 멈춘다.
- 종류마다 동작이 다른 것을 더함 > `if`로 가르지 말고 표에 항목만 추가한다: 예보 `sim/forecasts.ts`의 `KINDS`, 갈림길 `sim/crossroads.ts`의 `CROSSROADS`, 버릇 `sim/traits.ts`의 `TRAITS`.
- 어항에서 몇 초마다 일어나는 연출 > 간격은 `performance.now()`로 잰다. Pixi 프레임 시간(dt) 누적은 화면이 느리면 몇 배로 늘어진다. / 바다 화면에서 물고기 그림을 지움 > 바로 `destroy` 하지 말고 `tankView.ts`의 `letGo`로 `leaving`에 넘겨 사라지는 연출 뒤 지운다(갑자기 없어지면 사용자가 모션 없다고 지적함).
- 폰 화면을 고침 > `src/style.css` 맨 아래 `@media (max-width: 760px), (max-height: 520px)` 한 덩이 안에서만 고친다. 데스크톱 배치는 건드리지 않는다.
- Pixi 앱을 지움 > `app.destroy(true)` 금지. 첫 인자 `true`는 공용 자원(배치 풀)까지 지워 다른 Pixi 앱(바다 어항)이 검게 멈춘다. `ui/aquariumView.ts`의 `destroyApp`처럼 `{ removeView: true }`만 준다. / Pixi 캔버스 상자 크기를 CSS로 바꿈(전체화면 등) > `resizeTo`는 창 크기 변경만 따라간다. `ui/tankView.ts`의 `init`처럼 `ResizeObserver`에서 `app.resize()`를 부른다. / 새 Pixi 앱을 바다 칸(`#sea`)에 띄움 > `fullscreen.ts`의 `followTurnedScreen(app)`을 부른다(폰 세로 전체화면은 CSS로 90° 돌려서, 안 부르면 누른 자리가 어긋남).
- 화면에 보이는 문구를 더함 > `src/i18n.ts`의 `t('한국어', 'English')`로 두 언어를 함께 쓴다(파일 맨 위 표에서 써도 됨). 조사(`josa`·`quoted`)는 한국어 쪽에만. 저장되는 문장은 `msg()`로 `Msg`를 저장하고 화면에서 `tx()`. 종·구역 이름은 `speciesName`·`zoneName`(`.name`은 두 언어 묶음이라 글자 안에 넣으면 [object Object]). 화면에 보이는 문구 > 「어항」이라고 쓰지 않는다(여긴 어항이 아니라 자연 바다, 사용자가 여러 번 지적). 「바다」「바다 화면」으로 쓴다. 코드 이름(`TankView`)·주석은 그대로 둬도 된다.
- 갈림길 결과를 더함 > `sim/crossroads.ts`의 선택지 `outcomes` 표에 `feast`·`scare`·`tire`·`quiet`·`shelter`·`treasure` 도우미로 줄을 더한다(무게로 뽑힘). 같은 선택에 결과가 하나뿐이면 새로움이 없다(사용자 지적).
- 바다 화면에 그림·연출을 더함 > x 범위를 0~TANK_W로 잡지 말고 `tankView.ts`의 `seaSpan`·`randomSeaX`(보이는 옆 여백까지). 배경 캔버스(`tankArt`의 `canvas`)에서 좌표 x는 `x + ART_SIDE`.
- 1시간(tick)보다 짧은 일(알 부화 등) > 시간 첫머리 `world.tick`으로 잡지 말고 `GameSession`의 `seaNow`(소수 바다 시각)를 넘기고, 시간 안 확인은 `onTimer`에서(`hatchDueEggs`처럼).
- 예보를 화면에 보여 줌 > `world.forecasts` 대신 `sim/forecasts.ts`의 `noticedForecasts`(시작 6시간 전부터)로 읽는다.
- 화면 배치 > 위 줄 / 왼쪽 바다(`#sea`, 위엔 질문 `#prompt`만 겹침) / 오른쪽 칸(예보·내 물고기 `#panel`·일지 `#feed` 반씩). 다른 물고기 정보(`fishInfoPanel.ts`)·수조 정보(`aquariumStage.ts`)는 `#panel`을 숨기고 그 자리에 끼운다. 바다 위에 창을 얹지 않는다(사용자가 가린다고 지적). 예외: 폰에서 바다만 전체화면일 땐 물고기 정보 창을 바다 칸 안 오른쪽에(사용자 요청, `#sea.fullscreen #fishinfo`). / 아쿠아리움을 보여 줌 > 모달 금지. `visitView.ts`가 `aquariumStage.ts`의 `show`로 바다 칸을 수조로 바꾸고 「바다로 돌아가기」. 수조 정보와 수조 물고기 정보는 오른쪽 칸 내 물고기 창 자리(물고기 정보를 보는 동안 수조 정보는 숨김 — 수조 그림 위에 창을 얹었다가 사용자 지적).
- 화면 꾸밈을 더함 > 색은 `src/style.css` 맨 위 `:root` 변수(`--ink`·`--panel`·`--sand` 등)만 쓰고, 새 창·카드는 같은 파일의 「픽셀 창」 선택자 목록에 넣어 테두리를 통일한다(둥근 모서리·흐린 그림자 금지). 제목·숫자는 `--pixel` 글꼴.
- 유저에게 물을 것(이름 짓기·알·갈림길)을 더함 > `ui/promptView.ts`의 `askFor`에 순서대로 넣는다(바다 칸 위쪽 질문, 대답 전엔 안 닫힘). 모달이 열려 있으면 미뤘다가 `overlay.ts`의 `onModalClose`로 다시 띄운다.
