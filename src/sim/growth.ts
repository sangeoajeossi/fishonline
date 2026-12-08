// 물고기의 성장도를 올리고, 내 물고기가 성체가 되면 도감에 올리며, 단계(치어→미성어→성체)가 바뀌는 순간을 로그에 남긴다.
import { ADULT_GROWTH, INFANT_GROWTH, JUVENILE_GROWTH, refOf } from './body';
import { logEvent } from './context';
import { noteNeighbor } from './neighbors';
import type { Fish, World } from './types';

/** 성장도를 amount만큼 올린다. 단계 경계를 넘으면 사건을 남긴다 */
export function applyGrowth(world: World, fish: Fish, amount: number): void {
  if (amount <= 0 || fish.growth >= ADULT_GROWTH) return;
  const before = fish.growth;
  fish.growth = Math.min(ADULT_GROWTH, fish.growth + amount);
  // 유아기·성장기에 들어서는 순간을 남긴다(한 번에 두 단계를 넘으면 둘 다)
  if (before < INFANT_GROWTH && fish.growth >= INFANT_GROWTH) logEvent(world, fish, 'stage', { stage: 'infant' });
  if (before < JUVENILE_GROWTH && fish.growth >= JUVENILE_GROWTH) logEvent(world, fish, 'stage', { stage: 'juvenile' });
  if (fish.growth < ADULT_GROWTH) return;
  if (fish.owner !== 'player') {
    noteNeighbor(world, 'adult', refOf(fish)); // 이웃 소식(기능 7): 다른 유저 물고기가 성체가 됨
    return;
  }
  const entry = world.dex[fish.speciesId];
  entry.grown = true; // 성체까지 키운 종만 도감에 오른다
  if (fish.variant !== '' && !entry.variants.includes(fish.variant)) entry.variants.push(fish.variant); // 키운 색 변이도 적는다
  logEvent(world, fish, 'adult');
}
