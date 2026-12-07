// 바다(World)를 새로 만들고, 내 알을 놓고, 유저가 누르는 즉시 행동(밥·성장 촉진·목표·성체 선택·갈림길·이사·친구)을 처리한다.
import { isAdultChoicePending } from './body';
import { endAllBuddies } from './buddies';
import { logEvent } from './context';
import { resolveCrossroad } from './crossroads';
import { addFriendName, removeFriendName } from './friends';
import { applyGrowth } from './growth';
import { recordLifeCard } from './lifeCards';
import { PET_NAMES } from './names';
import { bringFriendFish, populateZone } from './others';
import { pickWeighted, random } from './rng';
import { newFish } from './spawn';
import { RARITY_WEIGHT, SPECIES, getSpecies } from './species';
import { inheritTrait } from './traits';
import type { DexEntry, Fish, Goal, World } from './types';
import { inheritVariant, rollPlayerVariant } from './variants';
import { fitsZone, getZone } from './zones';

/** 저장 형식 번호. 형식이 바뀌면 올려서 옛 저장을 버린다 */
export const WORLD_VERSION = 8;
/** 처음 사는 구역: 산호초(색이 가장 화려해서 첫인상이 좋음) */
export const START_ZONE = 0;
/** 알을 받고 부화까지 걸리는 시간(tick) */
export const EGG_HATCH_TICKS = 3;
/** 밥 한 번에 줄어드는 배고픔 */
const FEED_AMOUNT = 60;
/** 성장 촉진 한 번에 오르는 성장도 */
const BOOST_AMOUNT = 20;

/** 새 바다. 시작 구역에 사는 다른 유저 물고기를 채운다. 시작 시각은 첫날 아침 8시 */
export function createWorld(seed: number): World {
  const dex: Record<string, DexEntry> = {};
  for (const sp of SPECIES) dex[sp.id] = { met: false, grown: false, collected: false, variants: [], scenes: {} };
  const world: World = {
    version: WORLD_VERSION, zoneId: START_ZONE, zoneTargets: {}, tick: 8, rngState: seed | 0, nextId: 1,
    fish: [], aquarium: [], dex, events: [], lifeCards: [], forecasts: [], watched: [], friends: [],
  };
  populateZone(world);
  return world;
}

/** 지금 구역에서 살 수 있는 종 중에서, 흔한 종이 잘 나오게 알의 종을 뽑는다 */
export function rollEggSpecies(world: World): string {
  const zone = getZone(world.zoneId);
  return pickWeighted(world, SPECIES.filter((s) => fitsZone(s.depth, zone)), (s) => RARITY_WEIGHT[s.rarity]).id;
}

/** 유저 알 하나를 지금 구역에 놓는다. 종은 부화할 때까지 화면에 안 보인다. 드물게 색 변이가 나온다 */
export function addPlayerEgg(world: World, speciesId: string): Fish {
  const fish = newFish(world, 'player', '나', speciesId, world.zoneId);
  fish.hatchAt = world.tick + EGG_HATCH_TICKS;
  fish.name = pickName(world);
  fish.variant = rollPlayerVariant(world);
  world.fish.push(fish);
  return fish;
}

/** 내 성체가 낳은 알을 놓는다(대물림): 엄마를 적고, 엄마의 버릇 하나와 색 변이를 물려받을 수 있다 */
export function addChildEgg(world: World, parent: Fish): Fish {
  const egg = addPlayerEgg(world, parent.speciesId);
  egg.parent = { id: parent.id, name: parent.name };
  egg.generation = parent.generation + 1;
  egg.traits = inheritTrait(world, parent);
  egg.variant = inheritVariant(world, parent.variant);
  return egg;
}

/** 이미 쓴 이름과 겹치지 않게 이름을 붙인다 */
function pickName(world: World): string {
  const base = PET_NAMES[Math.floor(random(world) * PET_NAMES.length)];
  const used = new Set([...world.fish.map((f) => f.name), ...world.aquarium.map((a) => a.name)]);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

export function findPlayerFish(world: World, id: number): Fish | undefined {
  return world.fish.find((f) => f.id === id && f.owner === 'player' && f.alive);
}

/** 밥 주기: 누르는 즉시 배고픔이 줄어든다 */
export function feedFish(world: World, id: number): boolean {
  const fish = findPlayerFish(world, id);
  if (!fish || fish.hatchAt >= 0) return false;
  fish.hunger = Math.max(0, fish.hunger - FEED_AMOUNT);
  return true;
}

/** 성장 촉진: 누르는 즉시 성장도가 오른다 */
export function boostFish(world: World, id: number): boolean {
  const fish = findPlayerFish(world, id);
  if (!fish || fish.hatchAt >= 0 || fish.growth >= 100) return false;
  applyGrowth(world, fish, BOOST_AMOUNT);
  return true;
}

export function setGoal(world: World, id: number, goal: Goal): void {
  const fish = findPlayerFish(world, id);
  if (fish) fish.goal = goal;
}

/** 성체 선택. 아쿠아리움이면 바다에서 빼서 컬렉션에 넣고, 바다면 남겨서 알을 낳게 한다 */
export function decideAdult(world: World, id: number, toAquarium: boolean): void {
  const fish = findPlayerFish(world, id);
  if (!fish || !isAdultChoicePending(fish)) return;
  if (!toAquarium) {
    fish.adultDecided = true;
    return;
  }
  recordLifeCard(world, fish, 'aquarium');
  world.fish = world.fish.filter((f) => f.id !== id);
  world.aquarium.push({ id: fish.id, speciesId: fish.speciesId, name: fish.name, collectedTick: world.tick, variant: fish.variant });
  world.dex[fish.speciesId].collected = true;
}

/** 알에서 깨어나는 순간. 이 종을 본 것으로 친다(도감은 성체가 돼야 오름) */
export function hatch(world: World, fish: Fish): void {
  fish.hatchAt = -1;
  fish.bornTick = world.tick;
  fish.birthZone = fish.zoneId;
  world.dex[fish.speciesId].met = true;
  logEvent(world, fish, 'hatch', { parentName: fish.parent?.name });
}

/** 갈림길 선택: 누르는 즉시 결과가 나온다 */
export function chooseCrossroad(world: World, id: number, optionIndex: number): void {
  const fish = findPlayerFish(world, id);
  if (fish) resolveCrossroad(world, fish, optionIndex);
}

/** 이 구역에서 못 사는 내 물고기(알 포함). 비어 있으면 이사할 수 있다 */
export function zoneBlockers(world: World, zoneId: number): Fish[] {
  const zone = getZone(zoneId);
  return world.fish.filter((f) => f.owner === 'player' && f.alive && !fitsZone(getSpecies(f.speciesId).depth, zone));
}

/**
 * 이사: 내 물고기 전부를 새 구역으로 옮기고, 옛 구역의 다른 유저 물고기와 포식자 예보는 지운 뒤 새 구역을 채운다.
 * 옛 구역 물고기와 헤어지므로 단짝과 이별하고 그 뒤 소식도 끊긴다. 구경거리 예보는 구역에 걸린 것이라 남는다.
 * 못 사는 물고기가 있거나 같은 구역이면 false
 */
export function moveToZone(world: World, zoneId: number): boolean {
  if (zoneId === world.zoneId || zoneBlockers(world, zoneId).length > 0) return false;
  endAllBuddies(world, 'moved');
  world.watched = [];
  world.zoneId = zoneId;
  // 이미 시작한 구경거리는 그 자리에 없었으니 놓친 것으로 치고 지운다
  world.forecasts = world.forecasts.filter((f) => f.kind !== 'pack' && !f.arrived);
  world.fish = world.fish.filter((f) => f.owner === 'player');
  for (const fish of world.fish) {
    fish.zoneId = zoneId;
    if (!fish.visited.includes(zoneId)) fish.visited.push(zoneId);
    if (fish.alive) logEvent(world, fish, 'moved');
  }
  populateZone(world);
  return true;
}

/** 친구를 넣는다: 그 친구의 어린 물고기 몇 마리가 바로 내 방에 들어온다. 못 넣으면 false */
export function addFriend(world: World, name: string): boolean {
  if (!addFriendName(world, name)) return false;
  bringFriendFish(world, name.trim());
  return true;
}

/** 친구를 뺀다. 이미 들어와 있는 그 주인의 물고기는 남지만 친구 표시는 사라진다 */
export function removeFriend(world: World, name: string): void {
  removeFriendName(world, name);
}
