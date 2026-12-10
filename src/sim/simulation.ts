// 바다의 한 시간(tick 1)을 계산한다. 나중에 서버 배치가 부를 진입점이 이 stepWorld다.
import { updateAftermath } from './aftermath';
import { FULL, HUNGRY_FULLNESS, changeFullness, isEgg, stageOf } from './body';
import { buddyGrowthMult, updateBuddies } from './buddies';
import { createContext, isAwake, logEvent, rebuildZoneIndex, type TickContext } from './context';
import { maybeOfferCrossroad } from './crossroads';
import { recordEncounters } from './encounters';
import { FEEDING } from './feeding';
import { updateForecasts } from './forecasts';
import { applyGrowth } from './growth';
import { updateLesson } from './lessons';
import { updateOthers } from './others';
import { chance, random } from './rng';
import { updateSchools } from './schools';
import { getSpecies } from './species';
import { updateTraits } from './traits';
import { maybeFindTreasure } from './treasures';
import { maybePlay } from './plays';
import type { Fish, World } from './types';
import { hatchDueEggs } from './world';

/** 깨어 있을 때 / 잘 때 한 시간에 줄어드는 포만감 */
const FULLNESS_DROP_AWAKE = 7;
const FULLNESS_DROP_ASLEEP = 3;
/** 내 성체는 포만감이 이보다 높을 때만 알을 낳는다 */
const LAY_FULLNESS_MIN = 50;
/** 종별 성장 속도에 곱하는 전체 배율(밸런스 조정용) */
const GROWTH_MULT = 2;
/** 바다에 남은 성체가 한 시간에 알을 낳을 확률 */
const LAY_EGG_CHANCE = 0.025;

/** 순서에 따른 유불리가 없게 섞는다 */
function shuffled(world: World, list: Fish[]): Fish[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(world) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 포만감이 줄고, 배부른 만큼(포만감 %) 자란다(내 물고기·다른 유저 물고기 모두) */
function updateBody(ctx: TickContext, fish: Fish): void {
  const awake = isAwake(ctx, fish);
  changeFullness(fish, -(awake ? FULLNESS_DROP_AWAKE : FULLNESS_DROP_ASLEEP));
  if (fish.fullness <= HUNGRY_FULLNESS) return; // 배고프면 안 자람
  const rate = getSpecies(fish.speciesId).growthRate;
  applyGrowth(ctx.world, fish, rate * GROWTH_MULT * (fish.fullness / FULL) * (awake ? 1 : 0.5) * buddyGrowthMult(fish)); // 단짝과 먹이를 나눠 먹으면 더 잘 자람
}

/** 바다의 내 성체가 가끔 알을 낳는다. 한 번에 한 마리만 키우므로 알은 바로 생기지 않고, 유저가 「알을 키울지 / 바다에 둘지」 고른다(world.ts의 raiseEgg·leaveEgg). 대답 전엔 더 낳지 않는다 */
function maybeLayEgg(ctx: TickContext, fish: Fish): void {
  if (fish.owner !== 'player' || stageOf(fish) !== 'adult' || fish.eggPending || fish.fullness <= LAY_FULLNESS_MIN) return;
  if (!chance(ctx.world, LAY_EGG_CHANCE)) return;
  fish.stats.eggs++;
  fish.eggPending = true;
  logEvent(ctx.world, fish, 'laidEgg');
}

/** 한 시간 진행: 부화 → 예보 시작·끝 → 먹이(사냥) → 몸 상태 → 버릇 → 만남 기록 → 알 낳기 → 무리 이탈 → 단짝 → 갈림길 → 그 뒤 소식 → 다른 유저 물고기 들고 남 */
export function stepWorld(world: World): void {
  world.tick++;
  world.lastHunts = []; // 이번 한 시간의 사냥만 남긴다(바다 화면 연출용)
  hatchDueEggs(world, world.tick); // 꺼 둔 동안 지난 알(시간 안에서는 GameSession이 바로 깨움)

  updateForecasts(world); // 예보된 무리가 먼저 도착해야 이번 시간 사냥에 끼어든다
  const ctx = createContext(world);
  const active = () => world.fish.filter((f) => f.alive && !isEgg(f));

  for (const fish of shuffled(world, active())) {
    if (fish.alive && isAwake(ctx, fish)) FEEDING[getSpecies(fish.speciesId).diet].feed(ctx, fish);
  }
  rebuildZoneIndex(ctx); // 잡아먹힌 물고기를 뺀다

  for (const fish of active()) updateBody(ctx, fish);
  for (const fish of active()) updateTraits(ctx, fish);
  for (const fish of active()) recordEncounters(ctx, fish);
  for (const fish of active()) maybePlay(ctx, fish); // 놀이: 그림일기에만 보이는 사건(게임 수치엔 영향 없음)
  for (const fish of active()) maybeLayEgg(ctx, fish);
  for (const fish of active()) updateLesson(ctx, fish); // 가르치기(기능 2): 배우는 과목 진도
  for (const fish of active()) maybeFindTreasure(ctx, fish); // 보물 서랍(기능 5): 가끔 보물을 주워 옴
  updateSchools(ctx);
  updateBuddies(ctx);
  for (const fish of active()) maybeOfferCrossroad(ctx, fish);
  updateAftermath(world);
  updateOthers(world);
}
