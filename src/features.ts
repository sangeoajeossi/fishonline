// 플레이해 보며 넣고 빼는 기능의 스위치. false로 바꾸면 그 기능은 계산·화면에서 빠진다(이미 저장된 데이터는 남아도 무해).
// 기능을 아예 지울 땐: 여기 줄 → 그 기능 파일(주석 첫 줄에 기능 이름) → 그 파일을 부르는 한 줄을 지운다.

export const FEATURES = {
  /** 1. 다른 유저 물고기도 주인이 키우며 생긴 버릇·가르친 재주가 있고, 누르면 보인다 */
  neighborTraits: true,
  /** 2. 가르치기: 내 물고기에게 과목을 골라 주면 시간이 지나며(톡톡 누르면 더 빨리) 버릇·재주를 배운다 */
  lessons: true,
  /** 3. 쓰다듬기: 어항에서 내 물고기를 누르면 하트가 뜨고 친밀도가 오른다 */
  petting: true,
  /** 4. 반짝이 줍기: 화면을 켜 둔 동안 어항에 가끔 반짝이가 떨어지고, 누르면 보물·포인트 */
  sparkles: true,
  /** 5. 보물 서랍: 내 물고기가 돌아다니다 구역마다 다른 보물을 주워 오고, 서랍에 모인다 */
  treasures: true,
  /** 6. 어항 혼잣말: 켜 둔 동안 물고기 머리 위에 짧은 혼잣말이 떴다 사라진다 */
  chatter: true,
  /** 7. 이웃 소식: 바다 소식에 「이웃」 탭 — 같은 방 다른 유저 물고기의 성장·배움·떠남 */
  neighborNews: true,
  /** 8. 지켜보기: 다른 유저 물고기를 ☆로 찍어 두면 어항에 이름이 뜨고 그 소식을 챙겨 준다 */
  follow: true,
  /** 9. 방명록: 구경 간 아쿠아리움에 인사 스티커를 남기고, 내 아쿠아리움엔 구경꾼 글이 쌓인다 */
  guestbook: true,
  /** 10. 잔잔한 바다 소리: 켜 두면 파도·거품 소리가 난다 */
  ambience: true,
  /** 11. 행동 연출: 보고 있는 동안 사냥·쫓김이 생기면 어항에서 돌진·달아나기·❗로 보여 준다 */
  actionCues: true,
} as const;

export type FeatureId = keyof typeof FEATURES;

/** 그 기능이 켜져 있는지 */
export function isOn(id: FeatureId): boolean {
  return FEATURES[id];
}
