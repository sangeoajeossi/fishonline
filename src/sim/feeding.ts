// 먹이 습성별 "한 시간 동안 먹이 먹기" 행동. 습성마다 동작이 달라 습성별 구현을 표로 고른다.
import { type TickContext } from './context';
import { foodBoost } from './forecasts';
import { GOALS } from './goals';
import { tryHunt } from './hunting';
import { schoolOf } from './schools';
import { chance } from './rng';
import { traitMult } from './traits';
import type { Diet, Fish } from './types';
import { getZone } from './zones';

export interface FeedingBehavior {
  /** 깨어 있는 물고기가 이번 시간에 먹이를 찾는다 */
  feed(ctx: TickContext, fish: Fish): void;
}

/** 플랑크톤 한 번 먹을 때 줄어드는 배고픔 */
const PLANKTON_SATIATION = 30;
/** 작은 물고기 떼(개체로 세지 않는 먹이)를 덮쳤을 때 줄어드는 배고픔 */
const FORAGE_SATIATION = 25;
/** 이보다 배고파야 사냥에 나선다(배부른 포식자는 쉬어서 작은 종이 몰살되지 않게) */
const HUNT_HUNGER = 45;

/** 무리 속에서는 먹이를 나눠 먹어서 먹이 찾을 확률이 준다(안전과 맞바꿈) */
const SCHOOL_EAT_MULT = 0.85;

/** 구역의 플랑크톤 양(진행 중인 예보로 늘 수 있음)과 목표·버릇 배율로 플랑크톤을 먹는다 */
function eatPlankton(ctx: TickContext, fish: Fish, efficiency: number): void {
  const shared = fish.owner === 'player' && schoolOf(ctx.world, fish).length > 0 ? SCHOOL_EAT_MULT * traitMult(fish, 'schoolEat') : 1;
  const p = getZone(fish.zoneId).plankton * foodBoost(ctx.world, fish.zoneId).plankton * GOALS[fish.goal].eat * traitMult(fish, 'eat') * efficiency * shared;
  if (chance(ctx.world, p)) fish.hunger = Math.max(0, fish.hunger - PLANKTON_SATIATION);
}

/** 플랑크톤만 먹는다 */
class PlanktonFeeder implements FeedingBehavior {
  feed(ctx: TickContext, fish: Fish): void {
    eatPlankton(ctx, fish, 1);
  }
}

/** 플랑크톤을 덜 효율적으로 먹고, 배고프면 아주 작은 상대를 사냥한다 */
class OmnivoreFeeder implements FeedingBehavior {
  feed(ctx: TickContext, fish: Fish): void {
    eatPlankton(ctx, fish, 0.7);
    if (fish.hunger > HUNT_HUNGER) tryHunt(ctx, fish, 0.35);
  }
}

/** 배고프면 먼저 작은 물고기 떼를 노리고, 못 먹었으면 같은 구역 물고기를 사냥한다 */
class PredatorFeeder implements FeedingBehavior {
  feed(ctx: TickContext, fish: Fish): void {
    if (fish.hunger <= HUNT_HUNGER) return;
    // 바다엔 개체로 세지 않는 작은 물고기가 훨씬 많아서, 대부분의 끼니는 여기서 해결된다
    const p = getZone(fish.zoneId).forage * foodBoost(ctx.world, fish.zoneId).forage * 0.6 * GOALS[fish.goal].eat * traitMult(fish, 'eat');
    if (chance(ctx.world, p)) {
      fish.hunger = Math.max(0, fish.hunger - FORAGE_SATIATION);
      return;
    }
    tryHunt(ctx, fish, 0.6);
  }
}

export const FEEDING: Record<Diet, FeedingBehavior> = {
  plankton: new PlanktonFeeder(),
  omnivore: new OmnivoreFeeder(),
  predator: new PredatorFeeder(),
};
