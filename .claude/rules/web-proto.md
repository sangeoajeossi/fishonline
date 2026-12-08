---
paths:
  - "src/**"
---

# FishOnline 웹 프로토타입 함정

- 저장 모양(`World`·`Fish`·`PlayerMeta`)에 필드를 더함 > `src/sim/world.ts`의 `WORLD_VERSION`을 올린다. `PlayerMeta`만 바꿔도 올린다 — `game/save.ts`의 `loadSave`가 `world.version`만 보고 버려서, 안 올리면 옛 meta가 남아 `undefined` 오류가 난다.
- 새 `LogType`을 더함 > `ui/text.ts`의 `EVENT_TEXT`, `ui/photoView.ts`의 `SCENES`, `sim/digest.ts`의 `IMPORTANCE`를 같이 채운다. 빠지면 소식·사진이 빈칸으로 나온다.
- 종류마다 동작이 다른 것을 더함 > `if`로 가르지 말고 표에 항목만 추가한다: 예보 `sim/forecasts.ts`의 `KINDS`, 갈림길 `sim/crossroads.ts`의 `CROSSROADS`, 버릇 `sim/traits.ts`의 `TRAITS`.
- 폰 화면을 고침 > `src/style.css` 맨 아래 `@media (max-width: 760px), (max-height: 520px)` 한 덩이 안에서만 고친다. 데스크톱 배치는 건드리지 않는다.
