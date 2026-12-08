// 다른 유저(프로토타입에선 가짜 유저)와의 주고받기: 그들의 아쿠아리움을 지어내고, 하루가 지날 때 좋아요·조개 답례를 지어낸다.
// 멀티로 가면 이 파일이 실제 유저의 데이터와 반응으로 바뀐다.
import { t } from '../i18n';
import { PET_NAMES } from '../sim/names';
import { SPECIES } from '../sim/species';
import type { AquariumFish } from '../sim/types';
import { VARIANT_IDS } from '../sim/variants';
import { SHELL_REPLY_POINTS, SHOP_ITEMS } from './config';
import type { PlayerMeta } from './save';

/** 내가 좋아요를 누른 주인이 다음 날 답방해서 좋아요를 줄 확률 */
const LIKE_BACK_CHANCE = 0.6;
/** 보낸 조개에 하루 안에 답례가 올 확률 */
const SHELL_REPLY_CHANCE = 0.5;
/** 남의 아쿠아리움 물고기가 색 변이일 확률 */
const VISIT_VARIANT_CHANCE = 0.08;

export interface OwnerAquarium {
  ownerName: string;
  fish: AquariumFish[];
  decor: string[];
  likes: number;
}

/** 이름에서 늘 같은 난수 열을 만든다(같은 주인은 늘 같은 수조) */
function seededFrom(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** 그 주인의 아쿠아리움: 성체 2~6마리, 장식 0~3개, 받은 좋아요 */
export function ownerAquarium(ownerName: string): OwnerAquarium {
  const rnd = seededFrom(ownerName);
  const count = 2 + Math.floor(rnd() * 5);
  const fish: AquariumFish[] = [];
  for (let i = 0; i < count; i++) {
    const sp = SPECIES[Math.floor(rnd() * SPECIES.length)];
    const variant = rnd() < VISIT_VARIANT_CHANCE ? VARIANT_IDS[Math.floor(rnd() * VARIANT_IDS.length)] : '';
    fish.push({ id: -(i + 1), speciesId: sp.id, name: PET_NAMES[Math.floor(rnd() * PET_NAMES.length)], collectedTick: 0, variant });
  }
  const decor = SHOP_ITEMS.filter((item) => item.kind === 'decor' && rnd() < 0.4).map((item) => item.id);
  return { ownerName, fish, decor, likes: 3 + Math.floor(rnd() * 60) };
}

/**
 * 바다의 하루가 지났을 때 한 번: 내 아쿠아리움 구경꾼의 좋아요, 답방 좋아요, 조개 답례를 지어내 meta에 반영한다.
 * 유저에게 보여 줄 소식 문장들을 돌려준다.
 */
export function runSocialDay(meta: PlayerMeta, day: number, aquariumSize: number): string[] {
  const news: string[] = [];
  const decorCount = meta.owned.filter((id) => SHOP_ITEMS.some((item) => item.id === id && item.kind === 'decor')).length;

  // 지나가다 구경한 사람들: 모은 물고기·장식·건 사진 액자가 많을수록 늘어난다
  if (aquariumSize > 0) {
    const visitors = Math.round(aquariumSize * 0.8 + decorCount * 1.2 + meta.frames.length * 0.7 + Math.random() * 2);
    const liked = Math.min(visitors, Math.round(visitors * (0.4 + Math.random() * 0.4)));
    if (visitors > 0) {
      meta.likes += liked;
      // 날마다 한 줄씩 쌓지 않고 수만 모아 둔다(며칠 비웠다 와도 소식은 takeVisitNews가 한 줄로)
      const sum = (meta.visitUnread ??= { visitors: 0, liked: 0 });
      sum.visitors += visitors;
      sum.liked += liked;
    }
  }

  // 어제 내가 좋아요를 누른 주인들의 답방
  for (const [owner, likedDay] of Object.entries(meta.likesGiven)) {
    if (likedDay !== day - 1 || aquariumSize === 0 || Math.random() >= LIKE_BACK_CHANCE) continue;
    meta.likes += 1;
    news.push(t(`❤ ${owner}님이 답방해서 좋아요를 눌렀어요`, `❤ ${owner} paid a return visit and left a like`));
  }

  // 조개 답례
  const still: string[] = [];
  for (const owner of meta.shellsPending) {
    if (Math.random() < SHELL_REPLY_CHANCE) {
      meta.points += SHELL_REPLY_POINTS;
      news.push(t(`🐚 ${owner}님이 조개 답례를 보냈어요 (+${SHELL_REPLY_POINTS}P)`, `🐚 ${owner} sent a shell back (+${SHELL_REPLY_POINTS}P)`));
    } else if (Math.random() < 0.5) {
      still.push(owner); // 하루 더 기다려 본다
    }
  }
  meta.shellsPending = still;
  return news;
}

/** 모아 둔 구경꾼·좋아요 수를 소식 한 줄로 꺼내고 비운다. 없으면 빈 목록 */
export function takeVisitNews(meta: PlayerMeta): string[] {
  const sum = meta.visitUnread;
  meta.visitUnread = undefined;
  if (!sum || sum.visitors <= 0) return [];
  const enVisitors = sum.visitors === 1 ? '1 visitor' : `${sum.visitors} visitors`;
  const enLikes = sum.liked === 1 ? '1 like' : `${sum.liked} likes`;
  return [t(`🐠 ${sum.visitors}명이 내 아쿠아리움을 구경하고 좋아요 ${sum.liked}개를 남겼어요`, `🐠 ${enVisitors} came to see your Aquarium and left ${enLikes}`)];
}

/** 오늘 이 주인에게 좋아요를 누를 수 있는지(주인마다 바다의 하루에 한 번) */
export function canLike(meta: PlayerMeta, ownerName: string, day: number): boolean {
  return meta.likesGiven[ownerName] !== day;
}

export function giveLike(meta: PlayerMeta, ownerName: string, day: number): boolean {
  if (!canLike(meta, ownerName, day)) return false;
  meta.likesGiven[ownerName] = day;
  return true;
}

export function shellSent(meta: PlayerMeta, key: string): boolean {
  return meta.shellsSent.includes(key);
}

/** 일생 카드에 나온 상대의 주인에게 조개를 보낸다. 같은 상대에겐 한 번만 */
export function sendShell(meta: PlayerMeta, key: string, ownerName: string): boolean {
  if (shellSent(meta, key)) return false;
  meta.shellsSent.push(key);
  meta.shellsPending.push(ownerName);
  return true;
}
