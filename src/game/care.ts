// 쓰다듬기(기능 3): 어항에서 내 물고기를 누르면 친밀도가 오르고, 배우는 과목이 있으면 진도도 조금 쌓인다(가르치기와 이어짐).
import { isOn } from '../features';
import { t } from '../i18n';
import { isEgg } from '../sim/body';
import { careOf, tapLesson } from '../sim/lessons';
import type { Fish, World } from '../sim/types';

/** 친밀도 최대 */
const MAX_AFFECTION = 100;

/** 친밀도 구간 이름(아래 값 이상이면 그 이름) */
const AFFECTION_LEVELS: readonly { min: number; name: string }[] = [
  { min: 80, name: t('찰떡 사이', 'Best pals') },
  { min: 50, name: t('친해졌어요', 'Close friends') },
  { min: 20, name: t('익숙해졌어요', 'Getting used to you') },
  { min: 0, name: t('낯가려요', 'A little shy') },
];

/** 친밀도가 이만큼 이상이면 돌아왔을 때 반갑게 마중 나온다 */
export const GREET_AFFECTION = 50;

export interface PetResult {
  affection: number;
  /** 톡톡으로 다 배운 과목 id(없으면 null) */
  learned: string | null;
  /** 이번 톡이 진도를 쌓았는지 */
  learning: boolean;
}

/** 내 물고기를 한 번 쓰다듬는다. 내 물고기가 아니거나 알이면 null */
export function pet(world: World, fishId: number): PetResult | null {
  const fish = world.fish.find((f) => f.id === fishId && f.owner === 'player' && f.alive);
  if (!fish || isEgg(fish) || !isOn('petting')) return null;
  const care = careOf(fish);
  care.affection = Math.min(MAX_AFFECTION, care.affection + 1);
  const before = care.tapGain;
  const learned = tapLesson(world, fish);
  return { affection: care.affection, learned, learning: learned !== null || care.tapGain !== before };
}

export function affectionOf(fish: Fish): number {
  return fish.care?.affection ?? 0;
}

export function affectionName(value: number): string {
  return AFFECTION_LEVELS.find((l) => value >= l.min)?.name ?? '';
}
