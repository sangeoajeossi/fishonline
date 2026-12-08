// 단짝: 내 물고기가 다른 종인 다른 유저 물고기와 곁에서 지내는 사이. 맺고·날을 세고·헤어지는 일과, 단짝이 주는 이점(덜 들킴·더 잘 자람)을 맡는다.
import { isEgg, refOf } from './body';
import { logEvent, type TickContext } from './context';
import { getSpecies } from './species';
import type { Fish, World } from './types';

/** 단짝이 곁에 있을 때 들킬 확률 배율(눈이 두 쌍이라 먼저 알아챔) */
const BUDDY_DETECT_MULT = 0.7;
/** 단짝이 나보다 큰 사냥꾼(경호원)이면 들킬 확률 배율: 포식자들이 곁의 큰 물고기를 보고 물러남 */
const GUARD_DETECT_MULT = 0.45;
/** 단짝과 먹이를 나눠 먹어 더 잘 자라는 배율 */
const BUDDY_GROWTH_MULT = 1.25;
/** 단짝과 헤어진 까닭 */
export type BuddyEnd = 'left' | 'eaten' | 'moved';

/** 단짝이 될 수 있는 상대: 같은 구역의 다른 종 다른 유저 물고기. 예보된 포식자 무리와 나를 쫓았던 물고기는 뺀다 */
export function buddyCandidates(world: World, fish: Fish): Fish[] {
  return world.fish.filter((f) => f.owner === 'other' && f.alive && !isEgg(f) && f.leaveAt < 0
    && f.zoneId === fish.zoneId && f.speciesId !== fish.speciesId && !fish.rivals[f.id]);
}

export function canBuddy(world: World, fish: Fish): boolean {
  return fish.buddy === null && buddyCandidates(world, fish).length > 0;
}

/** 곁을 맴돌던 그 물고기와 단짝이 된다(아직 단짝이 될 수 있는 상대일 때만). 됐으면 로그를 남기고 true */
export function makeBuddy(world: World, fish: Fish, partner: Fish): boolean {
  if (fish.buddy !== null || !buddyCandidates(world, fish).includes(partner)) return false;
  fish.buddy = { ref: refOf(partner), sinceTick: world.tick, days: 0 };
  logEvent(world, fish, 'buddyJoin', { other: refOf(partner) });
  return true;
}

/** 두 물고기가 단짝 사이인지(서로 잡아먹지 않는다) */
export function areBuddies(a: Fish, b: Fish): boolean {
  return a.buddy?.ref.id === b.id || b.buddy?.ref.id === a.id;
}

/** 단짝이 나보다 큰(다 자란 크기 기준) 사냥하는 물고기인지: 곁에 두면 경호원처럼 든든하다 */
export function isGuardBuddy(fish: Fish): boolean {
  if (!fish.buddy) return false;
  const partner = getSpecies(fish.buddy.ref.speciesId);
  return partner.diet === 'predator' && partner.adultSize > getSpecies(fish.speciesId).adultSize;
}

/** 단짝이 곁에 있으면 덜 들킨다. 큰 사냥꾼 단짝이면 훨씬 덜 */
export function buddyDetectMult(fish: Fish): number {
  if (!fish.buddy) return 1;
  return isGuardBuddy(fish) ? GUARD_DETECT_MULT : BUDDY_DETECT_MULT;
}

/** 단짝과 먹이를 나눠 먹어 더 잘 자란다 */
export function buddyGrowthMult(fish: Fish): number {
  return fish.buddy ? BUDDY_GROWTH_MULT : 1;
}

/** 한 시간마다: 단짝과 하루를 채울 때마다 날 수를 올리고 로그를 남긴다. 단짝이 자랐으면 모습을 새로 적는다 */
export function updateBuddies(ctx: TickContext): void {
  for (const fish of ctx.world.fish) {
    if (fish.owner !== 'player' || !fish.alive || !fish.buddy) continue;
    const partner = ctx.world.fish.find((f) => f.id === fish.buddy?.ref.id && f.alive);
    if (!partner) continue;
    fish.buddy.ref = refOf(partner);
    const hours = ctx.world.tick - fish.buddy.sinceTick;
    if (hours <= 0 || hours % 24 !== 0) continue;
    fish.buddy.days = hours / 24;
    logEvent(ctx.world, fish, 'buddyDay', { other: refOf(partner), count: fish.buddy.days });
  }
}

/** 이 물고기와 단짝인 내 물고기들을 헤어지게 한다(상대가 떠나거나 잡아먹혔을 때) */
export function endBuddy(world: World, partner: Fish, why: BuddyEnd): void {
  for (const fish of world.fish) {
    if (fish.owner === 'player' && fish.buddy?.ref.id === partner.id) part(world, fish, why);
  }
}

/** 내 물고기 전부가 단짝과 헤어진다(이사) */
export function endAllBuddies(world: World, why: BuddyEnd): void {
  for (const fish of world.fish) {
    if (fish.owner === 'player' && fish.buddy) part(world, fish, why);
  }
}

function part(world: World, fish: Fish, why: BuddyEnd): void {
  if (!fish.buddy) return;
  const record = fish.buddy;
  fish.pastBuddies.push(record);
  fish.buddy = null;
  if (fish.alive) logEvent(world, fish, 'buddyLeft', { other: record.ref, count: record.days, news: why });
}
