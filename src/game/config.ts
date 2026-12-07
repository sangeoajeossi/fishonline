// 프로토타입 시험용 수치. 시간 가속·가격·보상을 여기서 조정한다.

/** 바다의 1시간(tick 1)이 현실에서 몇 ms인지. 10초 = 1시간 */
export const TICK_MS = 10_000;
/** 꺼 둔 동안 따라잡을 최대 시간(tick). 7일 */
export const MAX_CATCHUP_TICKS = 24 * 7;
/** 이만큼 이상 비웠다 돌아오면 "자리를 비운 동안" 요약을 보여 준다 */
export const DIGEST_MIN_TICKS = 3;

export const START_POINTS = 50;
/** 하루 한 번 출석 보상 */
export const ATTENDANCE_POINTS = 100;
/** 화면을 보고 있는 동안 1시간(tick)마다 받는 포인트 */
export const PLAY_POINTS_PER_TICK = 2;

export const PRICE_EGG = 120;
export const PRICE_FEED = 10;
export const PRICE_BOOST = 40;
/** 다른 구역으로 이사하는 비용 */
export const PRICE_MOVE = 50;
/** 시험용 「+포인트」 버튼 한 번에 받는 포인트 */
export const TEST_POINTS = 1000;

/** 앨범 칸 수: 기본 / 월 패스 */
export const ALBUM_BASE = 30;
export const ALBUM_PASS = 100;
/** 내 아쿠아리움에 걸 수 있는 사진 액자 수 */
export const FRAME_MAX = 3;
/** 월 패스가 있으면 출석 보상에 곱하는 배율 */
export const PASS_ATTENDANCE_MULT = 2;
/** 월 패스 기간(현실 일) */
export const PASS_DAYS = 30;
/** 조개 답례로 받는 포인트 */
export const SHELL_REPLY_POINTS = 10;

export type ShopKind = 'pass' | 'decor' | 'tag';

/** 상점 상품. 가격은 원(시험용: 실제 결제는 하지 않는다) */
export interface ShopItem {
  id: string;
  kind: ShopKind;
  name: string;
  desc: string;
  priceWon: number;
  /** 이름표 색(kind가 tag일 때) */
  color?: number;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'pass', kind: 'pass', name: '월 패스', desc: '30일 동안 출석 보상 2배 · 앨범 100칸', priceWon: 4900 },
  { id: 'wreck', kind: 'decor', name: '난파선', desc: '아쿠아리움 장식', priceWon: 3300 },
  { id: 'arch', kind: 'decor', name: '돌 아치', desc: '아쿠아리움 장식', priceWon: 2200 },
  { id: 'chest', kind: 'decor', name: '보물상자', desc: '아쿠아리움 장식', priceWon: 1100 },
  { id: 'clam', kind: 'decor', name: '큰 조개', desc: '아쿠아리움 장식', priceWon: 1100 },
  { id: 'pot', kind: 'decor', name: '해초 화분', desc: '아쿠아리움 장식', priceWon: 1100 },
  { id: 'tag_pink', kind: 'tag', name: '이름표: 산호 분홍', desc: '내 물고기 이름 색', priceWon: 1100, color: 0xff9ab0 },
  { id: 'tag_mint', kind: 'tag', name: '이름표: 바다 민트', desc: '내 물고기 이름 색', priceWon: 1100, color: 0x7df0d0 },
  { id: 'tag_gold', kind: 'tag', name: '이름표: 금빛', desc: '내 물고기 이름 색', priceWon: 1100, color: 0xffd65a },
];

/** 기본 이름표 색 */
export const DEFAULT_TAG_COLOR = 0xffffff;
