// 친구: 친구로 넣은 이름의 주인은 물고기가 내 방에 더 자주 들어온다(프로토타입에선 가짜 유저).
import { t } from '../i18n';
import { OWNER_NAMES } from './names';
import { chance, pick } from './rng';
import type { World } from './types';

/** 넣을 수 있는 친구 수 */
export const MAX_FRIENDS = 5;
/** 친구가 있을 때, 새로 들어오는 물고기가 친구의 물고기일 확률 */
const FRIEND_FISH_CHANCE = 0.3;

export function isFriend(world: World, ownerName: string): boolean {
  return world.friends.includes(ownerName);
}

/** 친구를 넣는다. 빈 이름·이미 있는 이름·자리가 없으면 false */
export function addFriendName(world: World, name: string): boolean {
  const clean = name.trim();
  if (clean === '' || isFriend(world, clean) || world.friends.length >= MAX_FRIENDS) return false;
  world.friends.push(clean);
  return true;
}

export function removeFriendName(world: World, name: string): void {
  world.friends = world.friends.filter((n) => n !== name);
  for (const fish of world.fish) if (fish.ownerName === name) fish.friend = false;
}

/** 새로 들어오는 다른 유저 물고기의 주인 이름을 고른다: 친구가 있으면 가끔 친구, 아니면 아무 유저 */
export function pickOwnerName(world: World): string {
  if (world.friends.length > 0 && chance(world, FRIEND_FISH_CHANCE)) return pick(world, world.friends) ?? t('누군가', 'someone');
  return pick(world, OWNER_NAMES) ?? t('누군가', 'someone');
}
