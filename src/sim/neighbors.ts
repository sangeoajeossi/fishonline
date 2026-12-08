// 이웃 소식(기능 7): 같은 방 다른 유저 물고기에게 생긴 일(새로 들어옴·성체·주인에게 감·잡아먹힘·재주를 배움)을 따로 적어 둔다.
// 내 물고기 로그(world.events)와 섞지 않는 건, 내 이야기 요약·사진·도감이 남의 일로 흐려지지 않게 하려고.
import { isOn } from '../features';
import type { FishRefData, NeighborEvent, NeighborKind, World } from './types';

/** 저장해 두는 이웃 소식 최대 개수 */
const MAX_NEIGHBOR_EVENTS = 300;

/** 이웃 소식을 하나 적는다. 이웃 소식·지켜보기가 둘 다 꺼져 있으면 적지 않는다 */
export function noteNeighbor(world: World, kind: NeighborKind, fish: FishRefData, extra: Partial<NeighborEvent> = {}): void {
  if (!isOn('neighborNews') && !isOn('follow')) return;
  const log = (world.neighborLog ??= []);
  log.push({ tick: world.tick, kind, fish, ...extra });
  if (log.length > MAX_NEIGHBOR_EVENTS) log.splice(0, log.length - MAX_NEIGHBOR_EVENTS);
}

/** fromTick 초과 ~ toTick 이하의 이웃 소식 */
export function neighborEventsBetween(world: Readonly<World>, fromTick: number, toTick: number): NeighborEvent[] {
  return (world.neighborLog ?? []).filter((e) => e.tick > fromTick && e.tick <= toTick);
}
