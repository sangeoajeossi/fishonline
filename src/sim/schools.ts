// 무리: 같은 구역의 같은 종 물고기들이 한 덩어리로 다닌다. 누가 한 무리인지 계산하고, 내 물고기의 합류·이탈을 처리한다.
// 다른 유저의 무리 짓는 종은 같은 종이 있으면 늘 무리로 치고, 내 물고기는 갈림길에서 합류를 골라야 낀다.
import { isEgg, refOf, stageOf } from './body';
import { logEvent, type TickContext } from './context';
import { getSpecies } from './species';
import type { Fish, Stage, World } from './types';
import { msg } from '../i18n';

/** 같은 종인 다른 유저 물고기가 이만큼은 있어야 무리가 된다 */
export const SCHOOL_MIN_OTHERS = 2;
/** 일생 카드에 남기는 무리 친구 최대 수 */
const MAX_FRIENDS = 4;
/** 포만감이 이보다 낮으면 먹이를 찾아 무리를 떠난다 */
const LEAVE_FULLNESS = 15;

const STAGE_ORDER: readonly Stage[] = ['egg', 'fry', 'infant', 'juvenile', 'adult'];

/** 같은 구역·같은 종인 다른 유저 물고기(예보된 포식자 무리는 뺌) */
function sameSpeciesOthers(world: World, fish: Fish): Fish[] {
  return world.fish.filter((f) => f.owner === 'other' && f.alive && !isEgg(f) && f.leaveAt < 0
    && f.id !== fish.id && f.speciesId === fish.speciesId && f.zoneId === fish.zoneId);
}

/** 내 물고기가 낄 수 있는 무리 친구들: 성장 단계가 한 단계 이하로 차이 나는 같은 종 다른 유저 물고기 */
export function schoolCandidates(world: World, fish: Fish): Fish[] {
  if (!getSpecies(fish.speciesId).schooling) return [];
  const mine = STAGE_ORDER.indexOf(stageOf(fish));
  return sameSpeciesOthers(world, fish).filter((f) => Math.abs(STAGE_ORDER.indexOf(stageOf(f)) - mine) <= 1);
}

export function canJoinSchool(world: World, fish: Fish): boolean {
  return !fish.inSchool && schoolCandidates(world, fish).length >= SCHOOL_MIN_OTHERS;
}

/**
 * 이 물고기와 지금 한 무리인 물고기들(자기 포함). 무리가 아니면 빈 목록.
 * 다른 유저 물고기는 같은 종이 둘 이상이면 무리, 내 물고기는 합류해 있어야 무리.
 */
export function schoolOf(world: World, fish: Fish): Fish[] {
  if (!getSpecies(fish.speciesId).schooling) return [];
  if (fish.owner === 'player' && !fish.inSchool) return [];
  const others = sameSpeciesOthers(world, fish);
  const joined = world.fish.filter((f) => f.owner === 'player' && f.alive && f.inSchool && f.id !== fish.id
    && f.speciesId === fish.speciesId && f.zoneId === fish.zoneId);
  const members = [fish, ...others, ...joined];
  return members.length >= 2 ? members : [];
}

/** 무리에 합류한다. 합류했으면 로그를 남기고 true */
export function joinSchool(world: World, fish: Fish): boolean {
  const friends = schoolCandidates(world, fish);
  if (fish.inSchool || friends.length < SCHOOL_MIN_OTHERS) return false;
  fish.inSchool = true;
  for (const friend of friends) {
    if (fish.friends.length >= MAX_FRIENDS) break;
    if (!fish.friends.some((f) => f.id === friend.id)) fish.friends.push(refOf(friend));
  }
  logEvent(world, fish, 'schoolJoin', { other: refOf(friends[0]), count: schoolOf(world, fish).length });
  return true;
}

/** 한 시간마다: 무리가 너무 줄었거나 내 물고기가 많이 배고프면 무리에서 나온다 */
export function updateSchools(ctx: TickContext): void {
  for (const fish of ctx.world.fish) {
    if (fish.owner !== 'player' || !fish.alive || !fish.inSchool) continue;
    const others = sameSpeciesOthers(ctx.world, fish).length;
    if (others >= SCHOOL_MIN_OTHERS && fish.fullness > LEAVE_FULLNESS) continue;
    fish.inSchool = false;
    logEvent(ctx.world, fish, 'schoolLeft', { result: others < SCHOOL_MIN_OTHERS ? msg('무리가 흩어져서 다시 혼자가 됐어요', 'The school scattered. Alone again') : msg('배가 고파서 무리를 떠나 먹이를 찾아요', 'Too hungry to stay. Left the school to find food') });
  }
}
