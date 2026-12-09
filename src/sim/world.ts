// 바다(World)를 새로 만들고, 내 알을 놓고, 유저가 누르는 즉시 행동(밥·성장 촉진·목표·성체 선택·갈림길·이사·친구)을 처리한다.
import { isEgg, stageOf } from './body';
import { endAllBuddies } from './buddies';
import { logEvent } from './context';
import { resolveCrossroad } from './crossroads';
import { addFriendName, removeFriendName } from './friends';
import { applyGrowth } from './growth';
import { recordLifeCard } from './lifeCards';
import { OWNER_NAMES, PET_NAMES } from './names';
import { bringFriendFish, populateZone, settleSpecies } from './others';
import { chance, pick, pickWeighted, random } from './rng';
import { newFish } from './spawn';
import { RARITY_WEIGHT, SPECIES, getSpecies } from './species';
import { dressNeighbor } from './neighborTraits';
import { inheritTrait } from './traits';
import type { DexEntry, Fish, Goal, ParentInfo, World } from './types';
import { inheritVariant, rollPlayerVariant } from './variants';
import { fitsZone, getZone, ZONES } from './zones';
import { msg, t } from '../i18n';

/** 저장 형식 번호. 형식이 바뀌면 올려서 옛 저장을 버린다 */
export const WORLD_VERSION = 9; // 9: 한 번에 한 마리만 키우기로 바뀌어 옛 저장(여러 마리)은 새로 시작
/** 처음 사는 구역: 산호초(색이 가장 화려해서 첫인상이 좋음) */
export const START_ZONE = 0;
/** 알을 받고 부화까지 걸리는 바다 시간(tick, 1 = 1시간). 바다 1분(사용자 요청) — 지금 2배 속도라 현실 30초 */
export const EGG_HATCH_TICKS = 1 / 60;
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

/** 옛 저장에 없는 새 종을 들인다: 도감 칸을 만들고, 지금 구역에 살 수 있으면 바로 몇 마리 채운다(새로 시작하지 않아도 새 종이 보이게) */
export function addMissingSpecies(world: World): void {
  const zone = getZone(world.zoneId);
  for (const sp of SPECIES) {
    if (world.dex[sp.id]) continue;
    world.dex[sp.id] = { met: false, grown: false, collected: false, variants: [], scenes: {} };
    if (fitsZone(sp.depth, zone)) settleSpecies(world, sp);
  }
}

/** 지금 구역에서 살 수 있는 종 중에서, 흔한 종이 잘 나오게 알의 종을 뽑는다 */
export function rollEggSpecies(world: World): string {
  const zone = getZone(world.zoneId);
  return pickWeighted(world, SPECIES.filter((s) => fitsZone(s.depth, zone)), (s) => RARITY_WEIGHT[s.rarity]).id;
}

/**
 * 유저 알 하나를 지금 구역에 놓는다. 종은 부화할 때까지 화면에 안 보인다. 드물게 색 변이가 나온다.
 * now = 지금 바다 시각(시간 안의 소수까지). 부화가 1시간보다 짧아서 시간 첫머리(world.tick)로 잡으면 시간 중간에 받은 알이 바로 깨어난다
 */
export function addPlayerEgg(world: World, speciesId: string, now: number): Fish { // 밸런스 확인 스크립트(scripts/)도 쓴다
  const fish = newFish(world, 'player', t('나', 'Me'), speciesId, world.zoneId);
  fish.hatchAt = now + EGG_HATCH_TICKS;
  fish.name = pickName(world);
  fish.variant = rollPlayerVariant(world);
  world.fish.push(fish);
  return fish;
}

/** 내 성체가 낳은 알을 놓는다(대물림): 엄마를 적고, 엄마의 버릇 하나와 색 변이를 물려받을 수 있다 */
function addChildEgg(world: World, parent: Fish, now: number): Fish {
  const egg = addPlayerEgg(world, parent.speciesId, now);
  egg.parent = { id: parent.id, name: parent.name };
  egg.generation = parent.generation + 1;
  egg.traits = inheritTrait(world, parent);
  egg.variant = inheritVariant(world, parent.variant);
  return egg;
}

/** 알 찾기로 찾은 알이 다른 유저가 남긴 알일 확률(나머지는 그냥 바다에 있던 알) */
const FOREIGN_EGG_CHANCE = 0.5;
/** 다른 유저가 남긴 알의 엄마가 몇 대째일 수 있는지(최대) */
const FOREIGN_MAX_GENERATION = 4;
/** 남긴 알 기록을 몇 개까지 둘지 */
const MAX_LEFT_EGGS = 30;

/** 키우는 내 물고기(알 포함)가 있는지. 한 번에 한 마리만 키운다 */
export function hasPlayerFish(world: Readonly<World>): boolean {
  return world.fish.some((f) => f.owner === 'player' && f.alive);
}

/**
 * 알 찾기(무료): 키우는 물고기가 없을 때만. 아무 구역으로 이사하고 거기서 알 하나를 찾는다.
 * 절반은 그냥 바다의 알, 절반은 다른 유저가 남긴 알(엄마 정보가 붙고 엄마 버릇 하나·색 변이를 물려받을 수 있음). 못 찾으면 null
 */
export function findEgg(world: World, now: number): Fish | null {
  if (hasPlayerFish(world)) return null;
  const zone = ZONES[Math.floor(random(world) * ZONES.length)];
  if (zone.id !== world.zoneId) moveToZone(world, zone.id);
  const speciesId = rollEggSpecies(world);
  if (!chance(world, FOREIGN_EGG_CHANCE)) return addPlayerEgg(world, speciesId, now);
  return addForeignEgg(world, speciesId, now);
}

/** 다른 유저가 남긴 알: 그 유저의 다 자란 엄마 물고기를 지어내(버릇·재주는 다른 유저 물고기와 같은 규칙) 엄마 정보로 적는다. 엄마는 바다엔 넣지 않는다 */
function addForeignEgg(world: World, speciesId: string, now: number): Fish {
  const owner = pick(world, OWNER_NAMES) ?? OWNER_NAMES[0];
  const mother = newFish(world, 'other', owner, speciesId, world.zoneId);
  mother.name = pick(world, PET_NAMES) ?? PET_NAMES[0];
  mother.growth = 100;
  mother.variant = rollPlayerVariant(world);
  dressNeighbor(world, mother);
  const egg = addPlayerEgg(world, speciesId, now);
  const parent: ParentInfo = { id: mother.id, name: mother.name, ownerName: owner, speciesId, traits: [...mother.traits], taught: [...(mother.care?.taught ?? [])] };
  egg.parent = parent;
  egg.generation = 2 + Math.floor(random(world) * FOREIGN_MAX_GENERATION);
  egg.traits = inheritTrait(world, mother);
  egg.variant = inheritVariant(world, mother.variant);
  return egg;
}

/** 알을 낳은 성체: 엄마는 아쿠아리움으로 보내고 그 알을 키운다(대물림) */
export function raiseEgg(world: World, id: number, now: number): void {
  const fish = findPlayerFish(world, id);
  if (!fish?.eggPending) return;
  fish.eggPending = false;
  addChildEgg(world, fish, now);
  sendToAquarium(world, fish);
}

/** 알을 낳은 성체: 알은 바다에 두고(다른 유저가 알 찾기로 발견할 수 있음) 엄마를 계속 키운다 */
export function leaveEgg(world: World, id: number): void {
  const fish = findPlayerFish(world, id);
  if (!fish?.eggPending) return;
  fish.eggPending = false;
  const left = (world.leftEggs ??= []);
  left.push({ tick: world.tick, zoneId: fish.zoneId, speciesId: fish.speciesId, parentName: fish.name });
  if (left.length > MAX_LEFT_EGGS) left.splice(0, left.length - MAX_LEFT_EGGS);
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

/** 다 자란 내 물고기를 원할 때 아쿠아리움으로 보낸다(성체가 돼도 고르라고 강요하지 않고, 그대로 바다에서 지내며 알을 낳을 수 있음) */
export function sendAdultToAquarium(world: World, id: number): void {
  const fish = findPlayerFish(world, id);
  if (!fish || stageOf(fish) !== 'adult') return;
  sendToAquarium(world, fish);
}

/** 바다에서 빼서 아쿠아리움 컬렉션에 넣는다(일생 카드를 남기고 도감에 수집 표시) */
function sendToAquarium(world: World, fish: Fish): void {
  recordLifeCard(world, fish, 'aquarium');
  world.fish = world.fish.filter((f) => f.id !== fish.id);
  world.aquarium.push({ id: fish.id, speciesId: fish.speciesId, name: fish.name, collectedTick: world.tick, variant: fish.variant });
  world.dex[fish.speciesId].collected = true;
}

/** 부화 시각(now = 바다 시각, 소수 가능)이 지난 알을 깨운다. 깨어난 게 있으면 true. 매 시간(stepWorld)과, 시간 안에서는 GameSession이 부른다 */
export function hatchDueEggs(world: World, now: number): boolean {
  let any = false;
  for (const fish of world.fish) {
    if (!fish.alive || !isEgg(fish) || now < fish.hatchAt) continue;
    hatch(world, fish);
    any = true;
  }
  return any;
}

/** 알에서 깨어나는 순간. 이 종을 본 것으로 친다(도감은 성체가 돼야 오름) */
export function hatch(world: World, fish: Fish): void {
  fish.hatchAt = -1;
  if (fish.owner === 'player') fish.unnamed = true; // 태어나면 유저가 이름을 지어 준다
  fish.bornTick = world.tick;
  fish.birthZone = fish.zoneId;
  world.dex[fish.speciesId].met = true;
  // 다른 유저가 남긴 알이면 「바다사랑의 나리의 알에서」처럼 주인 이름까지
  const parent = fish.parent;
  logEvent(world, fish, 'hatch', { parentName: parent ? (parent.ownerName ? msg(`${parent.ownerName}의 ${parent.name}`, `${parent.ownerName}'s ${parent.name}`) : parent.name) : undefined });
}

/** 이름 글자 수 한도 */
export const NAME_MAX = 8;

/** 내 물고기 이름을 짓는다(앞뒤 빈칸은 지우고 NAME_MAX자까지). 빈 이름이면 false */
export function nameFish(world: World, id: number, name: string): boolean {
  const fish = findPlayerFish(world, id);
  const clean = name.trim().slice(0, NAME_MAX);
  if (!fish || clean === '') return false;
  fish.name = clean;
  fish.unnamed = false;
  return true;
}

/** 이름 짓기 창에 넣어 둘 추천 이름(이미 쓴 이름과 겹치지 않게) */
export function suggestName(world: World): string {
  return pickName(world);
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
  // 포식자 무리 예보는 옛 구역 일이라 지운다. 구경거리는 진행 중이어도 남긴다(끝나기 전에 그 구역으로 오면 볼 수 있게)
  world.forecasts = world.forecasts.filter((f) => f.kind !== 'pack');
  world.fish = world.fish.filter((f) => f.owner === 'player');
  for (const fish of world.fish) {
    fish.zoneId = zoneId;
    if (!fish.visited.includes(zoneId)) fish.visited.push(zoneId);
    if (fish.alive) logEvent(world, fish, 'moved');
  }
  populateZone(world);
  // 이미 진행 중인 구경거리 구역으로 왔으면 들어온 순간 구경한 사건(사진)을 남긴다(시작 때 있던 물고기와 같은 사건)
  for (const f of world.forecasts) {
    if (!f.arrived || f.zoneId !== zoneId) continue;
    for (const fish of world.fish) if (fish.alive && !isEgg(fish)) logEvent(world, fish, 'spectacle', { kind: f.kind });
  }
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
