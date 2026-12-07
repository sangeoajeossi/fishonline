// 시드가 있는 난수. 상태를 World에 저장해서, 같은 저장 데이터면 같은 결과가 나온다(서버 이전·재현용).
import type { World } from './types';

/** 0 이상 1 미만 난수를 하나 뽑고 world.rngState를 다음 상태로 바꾼다 (mulberry32) */
export function random(world: World): number {
  world.rngState = (world.rngState + 0x6d2b79f5) | 0;
  let t = world.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 확률 p로 true */
export function chance(world: World, p: number): boolean {
  return random(world) < p;
}

/** 배열에서 하나를 고른다. 빈 배열이면 undefined */
export function pick<T>(world: World, list: readonly T[]): T | undefined {
  if (list.length === 0) return undefined;
  return list[Math.floor(random(world) * list.length)];
}

/** 가중치 비례로 하나를 고른다 */
export function pickWeighted<T>(world: World, list: readonly T[], weight: (item: T) => number): T {
  const total = list.reduce((sum, item) => sum + weight(item), 0);
  let r = random(world) * total;
  for (const item of list) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return list[list.length - 1];
}
