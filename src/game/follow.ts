// 지켜보기(기능 8): 다른 유저 물고기를 ☆로 찍어 둔다(최대 몇 마리). 바다에서 사라지면 저절로 목록에서 빠진다.
import type { World } from '../sim/types';

/** 한 번에 지켜볼 수 있는 물고기 수 */
export const MAX_FOLLOW = 3;

/** 지금 지켜보는 물고기 id(바다에서 사라진 건 뺀다) */
export function followedIds(world: Readonly<World>): number[] {
  return (world.followed ?? []).filter((id) => world.fish.some((f) => f.id === id && f.alive));
}

export function isFollowed(world: Readonly<World>, fishId: number): boolean {
  return (world.followed ?? []).includes(fishId);
}

export type FollowResult = 'on' | 'off' | 'full';

/** 지켜보기를 켜거나 끈다. 이미 꽉 찼으면 'full' */
export function toggleFollow(world: World, fishId: number): FollowResult {
  const list = followedIds(world);
  if (list.includes(fishId)) {
    world.followed = list.filter((id) => id !== fishId);
    return 'off';
  }
  if (list.length >= MAX_FOLLOW) return 'full';
  world.followed = [...list, fishId];
  return 'on';
}
