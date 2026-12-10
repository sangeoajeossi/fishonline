// 물고기 한 마리의 몸 상태(크기·성장 단계·알 여부)를 계산하는 함수 모음.
import { getSpecies } from './species';
import type { Fish, FishRefData, Stage } from './types';

/** 유아기가 되는 성장도 */
export const INFANT_GROWTH = 25;
/** 성장기가 되는 성장도 */
export const JUVENILE_GROWTH = 50;
/** 성체가 되는 성장도 */
export const ADULT_GROWTH = 100;

/** 포만감 최대(꽉 참) */
export const FULL = 100;
/** 스스로 찾아 먹는 먹이(플랑크톤·작은 물고기 떼·사냥)로 내 물고기가 찰 수 있는 포만감 상한. 그 위는 유저가 주는 밥으로만 찬다(밥 주기가 성장 조절 수단이 되게) */
export const WILD_FULL_CAP = 60;
/** 포만감이 이 이하면 배고파서 자라지 않는다(화면에선 「배고파」 표시·혼잣말 기준) */
export const HUNGRY_FULLNESS = 40;

/** 스스로 먹이를 먹었다: 포만감이 오르되 내 물고기는 WILD_FULL_CAP까지만(밥으로 이미 넘었으면 그대로). 밥을 못 받는 다른 물고기는 꽉 찰 때까지 */
export function eatWild(fish: Fish, amount: number): void {
  const cap = fish.owner === 'player' ? WILD_FULL_CAP : FULL;
  if (fish.fullness < cap) fish.fullness = Math.min(cap, fish.fullness + amount);
}

/** 포만감을 amount만큼 바꾼다(0~꽉 참 사이로) */
export function changeFullness(fish: Fish, amount: number): void {
  fish.fullness = Math.min(FULL, Math.max(0, fish.fullness + amount));
}

export function isEgg(fish: Fish): boolean {
  return fish.hatchAt >= 0;
}

export function stageOf(fish: Fish): Stage {
  if (isEgg(fish)) return 'egg';
  if (fish.growth >= ADULT_GROWTH) return 'adult';
  if (fish.growth >= JUVENILE_GROWTH) return 'juvenile';
  if (fish.growth >= INFANT_GROWTH) return 'infant';
  return 'fry';
}

/** 지금 몸길이(cm). 갓 태어나면 다 자란 크기의 15% */
export function sizeOf(fish: Fish): number {
  return getSpecies(fish.speciesId).adultSize * (0.15 + 0.85 * (fish.growth / ADULT_GROWTH));
}

/** 로그·일생 카드에 남길 이 물고기의 지금 모습 */
export function refOf(fish: Fish): FishRefData {
  return {
    id: fish.id, owner: fish.owner, ownerName: fish.ownerName, name: fish.name, speciesId: fish.speciesId, stage: stageOf(fish),
    variant: fish.variant, friend: fish.friend,
  };
}

