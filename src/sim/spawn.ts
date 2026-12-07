// 새 물고기 데이터를 만든다.
import type { Fish, Owner, World } from './types';

/** 빈 물고기 하나. 알·이름·성장도·색 변이·대물림은 부르는 쪽이 정한다 */
export function newFish(world: World, owner: Owner, ownerName: string, speciesId: string, zoneId: number): Fish {
  return {
    id: world.nextId++, owner, ownerName, speciesId, name: '', zoneId, growth: 0, hunger: 20, alive: true,
    hatchAt: -1, goal: 'free', adultDecided: false, visited: [zoneId], bornTick: world.tick, birthZone: zoneId,
    stats: { hunts: 0, escapes: 0, eggs: 0, bolds: 0, schoolHours: 0, hungryHours: 0 }, rivals: {}, pendingChoice: null, safeUntil: 0,
    inSchool: false, friends: [], leaveAt: -1, traits: [], variant: '', parent: null, generation: 1, buddy: null, pastBuddies: [], friend: false,
  };
}
