// 한 시간(tick) 계산 동안 여러 단계가 같이 쓰는 정보(밤낮·구역별 물고기·로그 기록)를 묶는다.
import { isEgg, stageOf } from './body';
import { recordScene } from './scenes';
import { getSpecies } from './species';
import type { ActiveTime, Fish, LogEvent, LogType, World } from './types';
import { isNightAt } from './zones';

/** 저장해 두는 로그 최대 개수 */
const MAX_EVENTS = 3000;

export interface TickContext {
  world: World;
  isNight: boolean;
  /** 구역 id → 그 구역에 있는 살아 있는(알 제외) 물고기 */
  fishByZone: Map<number, Fish[]>;
}

export function createContext(world: World): TickContext {
  const ctx: TickContext = { world, isNight: isNightAt(world.tick), fishByZone: new Map() };
  rebuildZoneIndex(ctx);
  return ctx;
}

/** 이동이 끝난 뒤 구역별 물고기 목록을 다시 만든다 */
export function rebuildZoneIndex(ctx: TickContext): void {
  ctx.fishByZone.clear();
  for (const fish of ctx.world.fish) {
    if (!fish.alive || isEgg(fish)) continue;
    const list = ctx.fishByZone.get(fish.zoneId);
    if (list) list.push(fish);
    else ctx.fishByZone.set(fish.zoneId, [fish]);
  }
}

// 활동 시간 습성별로 지금 깨어 있는지. 낮 물고기는 낮에, 밤 물고기는 밤에 움직인다.
const AWAKE: Record<ActiveTime, (isNight: boolean) => boolean> = {
  day: (isNight) => !isNight,
  night: (isNight) => isNight,
};

export function isAwake(ctx: TickContext, fish: Fish): boolean {
  return AWAKE[getSpecies(fish.speciesId).active](ctx.isNight);
}

/** 유저 물고기의 사건만 로그에 남긴다(NPC 사건은 아무도 읽지 않음). 그 종의 명장면 칸에 해당하면 도감에도 적는다 */
export function logEvent(world: World, fish: Fish, type: LogType, extra: Partial<LogEvent> = {}): void {
  if (fish.owner !== 'player') return;
  const event: LogEvent = { tick: world.tick, type, fishId: fish.id, myStage: stageOf(fish), myVariant: fish.variant, zoneId: fish.zoneId, ...extra };
  world.events.push(event);
  recordScene(world, fish, event);
  if (world.events.length > MAX_EVENTS) world.events.splice(0, world.events.length - MAX_EVENTS);
}
