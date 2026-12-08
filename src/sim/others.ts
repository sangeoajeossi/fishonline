// 지금 구역의 다른 유저 물고기(프로토타입에선 가짜 유저)를 채우고, 자라서 떠나거나 새로 들어오게 한다.
import { tellLeft } from './aftermath';
import { ADULT_GROWTH, refOf } from './body';
import { endBuddy } from './buddies';
import { isFriend, pickOwnerName } from './friends';
import { EPITHETS } from './names';
import { chance, pick, random } from './rng';
import { noteNeighbor } from './neighbors';
import { dressNeighbor } from './neighborTraits';
import { newFish } from './spawn';
import { SPECIES } from './species';
import type { Fish, SpeciesDef, World } from './types';
import { rollOtherVariant } from './variants';
import { fitsZone, fittingZoneCount, getZone } from './zones';

/** 다른 유저가 성체를 아쿠아리움으로 데려가 바다에서 빠지는 한 시간 확률 */
const LEAVE_CHANCE = 0.01;
/** 어항이 붐비지 않게 종별 마릿수에 곱하는 배율 */
const ZONE_CROWD = 0.7;
/** 무리 짓는 종은 무리를 이룰 수 있게 마릿수를 더 준다 */
const SCHOOLING_BONUS = 1.5;
/** 종별 수가 목표보다 적을 때 새 유저 물고기가 들어올 한 시간 확률 */
const ARRIVE_CHANCE = 0.15;
/** 친구를 넣자마자 내 방에 들어오는 그 친구의 물고기 수 */
const FRIEND_ARRIVE_COUNT = 2;

/** 주인이 정해진 다른 유저 물고기 하나를 지금 구역에 growthMin~growthMax 성장도로 풀어 두고 돌려준다 */
function spawnOwned(world: World, ownerName: string, speciesId: string, growthMin: number, growthMax: number): Fish {
  const fish = newFish(world, 'other', ownerName, speciesId, world.zoneId);
  fish.friend = isFriend(world, ownerName);
  fish.name = pick(world, EPITHETS) ?? '';
  fish.growth = growthMin + random(world) * (growthMax - growthMin);
  fish.variant = rollOtherVariant(world);
  dressNeighbor(world, fish); // 다른 유저 물고기의 버릇·재주(기능 1)
  world.fish.push(fish);
  return fish;
}

/** 다른 유저 물고기 하나를 지금 구역에 풀어 두고 돌려준다. 주인은 아무 유저(친구가 있으면 가끔 친구) */
export function spawnOther(world: World, speciesId: string, growthMin: number, growthMax: number): Fish {
  return spawnOwned(world, pickOwnerName(world), speciesId, growthMin, growthMax);
}

/** 방금 넣은 친구의 어린 물고기 몇 마리를 지금 구역에 들인다(이 구역에 사는 종으로) */
export function bringFriendFish(world: World, ownerName: string): void {
  const speciesIds = Object.keys(world.zoneTargets);
  for (let i = 0; i < FRIEND_ARRIVE_COUNT; i++) {
    const speciesId = pick(world, speciesIds);
    if (speciesId) spawnOwned(world, ownerName, speciesId, 10, 60);
  }
}

/**
 * 구역에 들어설 때: 그 구역에 사는 종만, 이미 여러 유저가 키우던 것처럼 크기를 섞어 채운다.
 * 종별 마릿수 = npcCount ÷ 그 종이 살 수 있는 구역 수 × ZONE_CROWD. 소수점 부분은 확률로 한 마리 더.
 */
export function populateZone(world: World): void {
  const zone = getZone(world.zoneId);
  world.zoneTargets = {};
  for (const sp of SPECIES) {
    if (fitsZone(sp.depth, zone)) settleSpecies(world, sp);
  }
}

/** 지금 구역에 이 종이 몇 마리 살지 정하고 그만큼 채운다(구역을 채울 때, 옛 저장에 새로 생긴 종을 들일 때) */
export function settleSpecies(world: World, sp: SpeciesDef): void {
  const share = (sp.npcCount / fittingZoneCount(sp.depth)) * ZONE_CROWD * (sp.schooling ? SCHOOLING_BONUS : 1);
  const target = Math.floor(share) + (chance(world, share % 1) ? 1 : 0);
  if (target <= 0) return;
  world.zoneTargets[sp.id] = target;
  for (let i = 0; i < target; i++) spawnOther(world, sp.id, 15, 100);
}

/** 한 시간마다: 죽은 물고기를 치우고, 성체 일부는 주인이 데려가고, 빈자리엔 새 유저의 어린 물고기가 들어온다 */
export function updateOthers(world: World): void {
  // 예보된 포식자 무리(leaveAt ≥ 0)는 예보가 거둘 때까지 남긴다
  const leaving = world.fish.filter((f) => f.owner === 'other' && f.alive && f.leaveAt < 0 && f.growth >= ADULT_GROWTH && chance(world, LEAVE_CHANCE));
  // 떠나는 물고기가 내 물고기의 단짝이었거나 내 물고기를 잡아먹은 상대였으면 소식을 남긴다
  for (const f of leaving) {
    endBuddy(world, f, 'left');
    tellLeft(world, f);
    noteNeighbor(world, 'left', refOf(f)); // 이웃 소식(기능 7): 주인이 데려감
  }
  world.fish = world.fish.filter((f) => f.owner === 'player' || (f.alive && !leaving.includes(f)));
  for (const [speciesId, target] of Object.entries(world.zoneTargets)) {
    const count = world.fish.filter((f) => f.owner === 'other' && f.leaveAt < 0 && f.speciesId === speciesId).length;
    if (count < target && chance(world, ARRIVE_CHANCE)) noteNeighbor(world, 'arrive', refOf(spawnOther(world, speciesId, 0, 25))); // 이웃 소식(기능 7)
  }
}
