// 유저 물고기가 같은 구역에서 다른 종을 만난 일(처음 본 종, 근처의 포식자)을 기록한다.
import { isEgg, refOf } from './body';
import { logEvent, type TickContext } from './context';
import { canPrey } from './hunting';
import { addRivalry, isRival } from './rivals';
import { chance } from './rng';
import { getSpecies } from './species';
import type { Fish } from './types';

/** 근처 포식자를 로그에 남길 확률(매시간 다 쓰면 로그가 같은 말로 가득 참) */
const DANGER_LOG_CHANCE = 0.1;

/** 유저 물고기 하나가 이번 시간에 같은 구역에서 만난 상대를 기록한다 */
export function recordEncounters(ctx: TickContext, fish: Fish): void {
  if (fish.owner !== 'player' || !fish.alive || isEgg(fish)) return;
  const others = (ctx.fishByZone.get(fish.zoneId) ?? []).filter((f) => f.alive && f.speciesId !== fish.speciesId);

  for (const other of others) {
    const entry = ctx.world.dex[other.speciesId];
    if (entry.met) continue;
    entry.met = true; // 내 물고기 누구든 이 종을 처음 본 순간만 기록(도감과는 무관)
    logEvent(ctx.world, fish, 'firstMeet', { other: refOf(other) });
  }

  const threat = others.find((o) => getSpecies(o.speciesId).diet === 'predator' && canPrey(o, fish, 0.6));
  if (threat && chance(ctx.world, DANGER_LOG_CHANCE)) {
    // 같은 포식자와 자꾸 마주치는 것도 라이벌 횟수로 센다("또 그 꼬마곰치")
    const count = addRivalry(ctx.world, fish, threat);
    logEvent(ctx.world, fish, 'dangerNear', { other: refOf(threat), count, rival: isRival(fish, threat.id) });
  }
}
