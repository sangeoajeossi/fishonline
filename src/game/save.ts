// 바다와 유저 정보를 브라우저(localStorage)에 저장하고 불러온다.
import type { Fish, LogEvent, VariantId, World } from '../sim/types';
import { addMissingSpecies, WORLD_VERSION } from '../sim/world';
import type { GuestNote } from './guestbook';

const SAVE_KEY = 'fishonline.save.v1';

/** 바다 밖의 유저 정보(서버로 가면 유저 테이블이 될 부분) */
export interface PlayerMeta {
  points: number;
  /** 마지막으로 바다 시간을 맞춘 현실 시각(ms) */
  lastRealTime: number;
  /** 유저가 마지막으로 로그를 확인한 바다 시각(tick) */
  lastSeenTick: number;
  /** 마지막 출석 날짜(YYYY-MM-DD) */
  lastAttendanceDate: string;
  /** 앨범에 담은 사진 */
  album: PhotoEntry[];
  /** 월 패스가 끝나는 현실 시각(ms). 없으면 0 */
  passUntil: number;
  /** 산 상품 id(장식·이름표) */
  owned: string[];
  /** 쓰고 있는 이름표 상품 id. 기본이면 빈 문자열 */
  activeTag: string;
  /** 내 아쿠아리움이 받은 좋아요 */
  likes: number;
  /** 내가 좋아요를 누른 주인 이름 → 누른 바다 날짜 */
  likesGiven: Record<string, number>;
  /** 조개를 보낸 기록(일생 카드 물고기 id:상대 물고기 id) */
  shellsSent: string[];
  /** 답례를 기다리는 조개를 받은 주인 이름 */
  shellsPending: string[];
  /** 가짜 유저 반응을 마지막으로 계산한 바다 날짜 */
  lastSocialDay: number;
  /** 아직 유저에게 안 보여 준 소식 */
  socialNews: string[];
  /** 내 아쿠아리움에 건 사진 액자(앨범 사진의 복사본) */
  frames: PhotoEntry[];
  /** 브라우저 알림을 켰는지 */
  notify: boolean;
  // 아래는 나중에 넣은 기능의 데이터. 옛 저장에 없어서 선택 필드다
  /** 방명록(기능 9): 내 아쿠아리움에 남은 글 */
  guestbook?: GuestNote[];
  /** 방명록(기능 9): 스티커를 남긴 주인 이름 → 남긴 바다 날짜 */
  stickersGiven?: Record<string, number>;
  /** 방명록(기능 9): 아직 소식으로 알리지 않은 새 글 수(여러 날 비워도 소식은 한 줄로 합쳐 알림) */
  guestbookUnread?: number;
  /** 아직 소식으로 알리지 않은 구경꾼 수와 좋아요 수(여러 날 비워도 소식은 한 줄로 합쳐 알림) */
  visitUnread?: { visitors: number; liked: number };
}

/** 앨범 사진 한 장: 사건과, 물고기가 사라져도 남게 복사해 둔 이름·종·색 변이 */
export interface PhotoEntry {
  event: LogEvent;
  name: string;
  speciesId: string;
  variant: VariantId;
}

export interface SaveData {
  world: World;
  meta: PlayerMeta;
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    // 노랑가오리(stingray)를 대왕쥐가오리(manta)로 바꿨다(사용자 결정): 옛 저장의 종 id를 통째로 옮긴다. 종 id는 따옴표째로만 나와 다른 글과 안 겹친다
    const data = JSON.parse(raw.replaceAll('"stingray"', '"manta"')) as SaveData;
    if (data.world?.version !== WORLD_VERSION) return null; // 형식이 바뀐 옛 저장은 버린다
    // 배고픔(hunger)을 포만감(fullness = 100 − 배고픔)으로 바꿨다(사용자 결정): 옛 저장의 물고기를 옮긴다
    for (const fish of data.world.fish as (Fish & { hunger?: number })[]) {
      if (!Number.isFinite(fish.fullness)) fish.fullness = 100 - (fish.hunger ?? 20); // 없거나 깨진 값(null)이면 배고픔에서 계산, 그것도 없으면 새 물고기 기본 80
      delete fish.hunger;
    }
    addMissingSpecies(data.world); // 저장 뒤에 새로 생긴 종이 있으면 도감 칸·바다 물고기를 채운다
    return data;
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
