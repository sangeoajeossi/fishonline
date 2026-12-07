// 물고기 한 마리의 몸 상태(크기·성장 단계·알 여부)를 계산하는 함수 모음.
import { getSpecies } from './species';
import type { Fish, FishRefData, Stage } from './types';

/** 유아기가 되는 성장도 */
export const INFANT_GROWTH = 25;
/** 성장기가 되는 성장도 */
export const JUVENILE_GROWTH = 50;
/** 성체가 되는 성장도 */
export const ADULT_GROWTH = 100;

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

/** 성체가 됐는데 아직 아쿠아리움/바다를 안 고른 유저 물고기인지 */
export function isAdultChoicePending(fish: Fish): boolean {
  return fish.owner === 'player' && fish.alive && stageOf(fish) === 'adult' && !fish.adultDecided;
}
