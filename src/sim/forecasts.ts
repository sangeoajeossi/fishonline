// 예보: 미리 "언제·어디에·무슨 일"을 알려 주고, 그 시간에 실제로 일을 벌였다가 거둔다.
// 포식자 무리(위협)와 구경거리(플랑크톤 대번식·고래상어·야광 바다)는 벌어지는 일이 달라서 종류별 구현을 표로 고른다.
import { isEgg, refOf } from './body';
import { logEvent } from './context';
import { spawnOther } from './others';
import { chance, pick, pickWeighted, random } from './rng';
import { getSpecies } from './species';
import type { Fish, Forecast, ForecastKindId, World } from './types';
import { zoneBlockers } from './world';
import { ZONES, fitsZone, getZone, hourOfDay } from './zones';

/** 포식자 예보가 없을 때 한 시간에 새 포식자 예보가 생길 확률 */
const PACK_ANNOUNCE_CHANCE = 0.08;
/** 구경거리 예보가 없을 때 한 시간에 새 구경거리 예보가 생길 확률 */
const SPECTACLE_ANNOUNCE_CHANCE = 0.05;
/** 구경거리가 내 구역이 아닌 다른 구역에 생길 확률(이사할 이유) */
const ELSEWHERE_CHANCE = 0.5;
/** 예보부터 도착까지 최소 시간 */
const LEAD_MIN = 10;
/** 화면에 예보를 보여 주기 시작하는 때: 시작 이만큼(시간) 전부터. 이유: 하루 넘게 미리 알려 주면 긴장감이 없고 잊힘(사용자 지적) */
const NOTICE_HOURS = 6;
/** 포식자 무리가 머무는 시간 */
const PACK_DURATION = 6;
/** 무리로 올 수 있는 큰 포식자 */
const PACK_SPECIES = ['shark', 'tuna', 'moray', 'mackerel', 'lionfish'];
/** 활동 시간 습성별 도착 시각(그 포식자가 깨어 있는 시간에 오게) */
const ARRIVE_HOUR = { day: 9, night: 20 } as const;

/** 진행 중인 예보가 그 구역 먹이에 곱하는 배율 */
export interface FoodBoost {
  plankton: number;
  forage: number;
}

const NO_BOOST: FoodBoost = { plankton: 1, forage: 1 };

interface ForecastKind {
  /** 새 예보를 건다. 걸 수 없으면 아무것도 안 한다 */
  announce(world: World): void;
  /** 시작 시각이 됐다 */
  arrive(world: World, f: Forecast): void;
  /** 끝 시각이 됐다 */
  leave(world: World, f: Forecast): void;
  /** 진행 중일 때 그 구역 먹이 배율 */
  readonly boost: FoodBoost;
}

function myFishIn(world: World, zoneId: number): Fish[] {
  return world.fish.filter((x) => x.owner === 'player' && x.alive && !isEgg(x) && x.zoneId === zoneId);
}

/** 시작 시각에 맞춘 공지 시각: 시작 NOTICE_HOURS시간 전(이미 그보다 늦었으면 지금) */
function noticeTick(world: World, start: number): number {
  return Math.max(world.tick, start - NOTICE_HOURS);
}

/** 화면에 보여 줄 예보: 공지 시각이 지난 것만(시뮬레이션은 공지 전에도 예보대로 일을 벌임) */
export function noticedForecasts(world: Readonly<World>): Forecast[] {
  return world.forecasts.filter((f) => f.announceTick <= world.tick);
}

/** 지금부터 LEAD_MIN시간 뒤, 처음으로 그 시각(시)이 되는 tick */
function nextStart(world: World, hour: number): number {
  let start = world.tick + LEAD_MIN;
  while (hourOfDay(start) !== hour) start++;
  return start;
}

/** 포식자 무리: 내 구역에 다 자란 배고픈 포식자 2~3마리가 왔다가 떠난다 */
class PackKind implements ForecastKind {
  readonly boost = NO_BOOST;

  /** 지금 구역에 살 수 있는 큰 포식자 중 하나를 골라, 그 포식자가 깨어 있는 시각에 도착하게 건다 */
  announce(world: World): void {
    const zone = getZone(world.zoneId);
    const speciesId = pick(world, PACK_SPECIES.filter((id) => fitsZone(getSpecies(id).depth, zone)));
    if (!speciesId) return;
    const start = nextStart(world, ARRIVE_HOUR[getSpecies(speciesId).active]);
    world.forecasts.push({
      id: world.nextId++, kind: 'pack', speciesId, zoneId: zone.id, announceTick: noticeTick(world, start),
      startTick: start, endTick: start + PACK_DURATION, packSize: 2 + Math.floor(random(world) * 2), arrived: false,
    });
  }

  /** 무리를 그 구역에 풀고, 거기 있는 내 물고기에게 알린다 */
  arrive(world: World, f: Forecast): void {
    let first: Fish | undefined;
    for (let i = 0; i < f.packSize; i++) {
      const fish = spawnOther(world, f.speciesId, 100, 100);
      fish.zoneId = f.zoneId;
      fish.fullness = 0; // 굶주린 채로 온다
      fish.leaveAt = f.endTick;
      first ??= fish;
    }
    if (!first) return;
    for (const mine of myFishIn(world, f.zoneId)) logEvent(world, mine, 'forecastArrive', { other: refOf(first) });
  }

  /** 무리를 거두고, 그 구역에서 버틴 내 물고기에게 알린다 */
  leave(world: World, f: Forecast): void {
    const pack = world.fish.filter((x) => x.leaveAt === f.endTick && x.speciesId === f.speciesId);
    const ref = pack[0] ? refOf(pack[0]) : undefined;
    world.fish = world.fish.filter((x) => !pack.includes(x));
    for (const mine of myFishIn(world, f.zoneId)) logEvent(world, mine, 'forecastPass', { other: ref });
  }
}

/** 구경거리: 정해진 시각에 한 구역에서 벌어지고, 그때 거기 있던 내 물고기에게 사진이 남는다. 종류마다 다른 건 수치뿐 */
class SpectacleKind implements ForecastKind {
  private readonly id: ForecastKindId;
  private readonly arriveHour: number;
  private readonly duration: number;
  readonly boost: FoodBoost;

  constructor(id: ForecastKindId, arriveHour: number, duration: number, boost: FoodBoost) {
    this.id = id;
    this.arriveHour = arriveHour;
    this.duration = duration;
    this.boost = boost;
  }

  /** 절반은 내 구역, 절반은 내 물고기가 모두 살 수 있는 다른 구역에 건다 */
  announce(world: World): void {
    const elsewhere = ZONES.filter((z) => z.id !== world.zoneId && zoneBlockers(world, z.id).length === 0);
    const zone = chance(world, ELSEWHERE_CHANCE) ? pick(world, elsewhere) ?? getZone(world.zoneId) : getZone(world.zoneId);
    const start = nextStart(world, this.arriveHour);
    world.forecasts.push({
      id: world.nextId++, kind: this.id, speciesId: '', zoneId: zone.id, announceTick: noticeTick(world, start),
      startTick: start, endTick: start + this.duration, packSize: 0, arrived: false,
    });
  }

  /** 그때 그 구역에 있던 내 물고기에게 구경한 사건을 남긴다(다른 구역이면 놓친 것) */
  arrive(world: World, f: Forecast): void {
    for (const mine of myFishIn(world, f.zoneId)) logEvent(world, mine, 'spectacle', { kind: f.kind });
  }

  leave(): void {
    // 구경거리는 조용히 끝난다
  }
}

const KINDS: Record<ForecastKindId, ForecastKind> = {
  pack: new PackKind(),
  bloom: new SpectacleKind('bloom', 8, 10, { plankton: 2, forage: 1.4 }),
  whale: new SpectacleKind('whale', 12, 4, NO_BOOST),
  glow: new SpectacleKind('glow', 20, 8, { plankton: 1.4, forage: 1 }),
};

/** 구경거리 종류와 나올 비중(고래상어가 가장 드묾) */
const SPECTACLE_WEIGHT: readonly { id: ForecastKindId; weight: number }[] = [
  { id: 'bloom', weight: 3 }, { id: 'glow', weight: 2 }, { id: 'whale', weight: 1 },
];

/** 포식자 무리 예보인지(아니면 구경거리) */
export function isThreat(f: Forecast): boolean {
  return f.kind === 'pack';
}

/** 한 시간마다: 새 예보(포식자·구경거리 하나씩까지) → 시작 → 끝 */
export function updateForecasts(world: World): void {
  if (!world.forecasts.some(isThreat) && chance(world, PACK_ANNOUNCE_CHANCE)) KINDS.pack.announce(world);
  if (world.forecasts.every(isThreat) && chance(world, SPECTACLE_ANNOUNCE_CHANCE)) {
    KINDS[pickWeighted(world, SPECTACLE_WEIGHT, (k) => k.weight).id].announce(world);
  }
  for (const f of world.forecasts) {
    if (f.arrived || world.tick < f.startTick) continue;
    f.arrived = true;
    KINDS[f.kind].arrive(world, f);
  }
  for (const f of world.forecasts.filter((x) => world.tick >= x.endTick)) KINDS[f.kind].leave(world, f);
  world.forecasts = world.forecasts.filter((f) => world.tick < f.endTick);
}

/** 지금 이 구역에서 진행 중인 예보들이 먹이에 곱하는 배율 */
export function foodBoost(world: World, zoneId: number): FoodBoost {
  let plankton = 1, forage = 1;
  for (const f of world.forecasts) {
    if (!f.arrived || f.zoneId !== zoneId) continue;
    plankton *= KINDS[f.kind].boost.plankton;
    forage *= KINDS[f.kind].boost.forage;
  }
  return { plankton, forage };
}
