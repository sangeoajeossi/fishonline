# FishOnline (프로토타입)

바다에 물고기를 놓아 두고, 자리를 비운 사이 벌어진 일을 돌아와서 읽는 방치형 게임의 재미 검증용 프로토타입입니다.

**놀아 보기 → https://sangeoajeossi.github.io/fishonline/**

- 현실 10초 = 바다 1시간. 탭을 닫아도 시간은 흐릅니다.
- 저장은 그 브라우저에만 남습니다(폰과 PC는 따로).
- 다른 유저는 아직 가짜입니다.

## 직접 돌려 보기

```
npm install
npm run dev
```

- `src/sim/` — 화면을 모르는 순수 계산(나중에 서버로 옮길 부분)
- `src/ui/`, `src/game/` — 화면과 저장
- `scripts/` — 밸런스 확인용 스크립트 (`npx tsx scripts/simcheck.ts 5`)
